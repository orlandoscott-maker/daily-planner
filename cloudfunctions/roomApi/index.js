/**
 * 每日计划 · 房间鉴权云函数
 * 职责：建房 / 加入 / 重置邀请码（RLS 无法表达的"邀请码兑换成员资格"逻辑）
 * 调用方：Web 前端 app.callFunction({ name: 'roomApi', data: { action, ... } })
 * 身份：app.auth().getUserInfo() 由平台注入，可信
 * 数据库：PG REST API + service_role API Key（绕过 RLS，管理员权限）
 */
const tcb = require("@cloudbase/node-sdk");

const app = tcb.init({ env: tcb.SYMBOL_CURRENT_ENV });

const API_KEY = process.env.CLOUDBASE_API_KEY;
const PG_REST = process.env.PG_REST_BASE;

// 不混淆字符集（去掉 0/O/1/I/l）
const CODE_CHARS = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const ROOM_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";

function genCode(len) {
  let s = "";
  for (let i = 0; i < len; i++) {
    s += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return s;
}

function genRoomId() {
  let s = "";
  for (let i = 0; i < 8; i++) {
    s += ROOM_CHARS[Math.floor(Math.random() * ROOM_CHARS.length)];
  }
  return s;
}

async function pg(path, { method = "GET", body } = {}) {
  const res = await fetch(`${PG_REST}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${API_KEY}`,
      "Content-Type": "application/json",
      Accept: "application/json",
      Prefer: "return=representation",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch (e) {
    data = null;
  }
  if (!res.ok) {
    throw new Error(`${res.status} ${res.statusText} ${text || ""}`.trim());
  }
  return data;
}

exports.main = async (event) => {
  try {
    const action = (event && event.action) || "";
    const authInfo = app.auth().getUserInfo();
    const uid = authInfo && authInfo.uid;
    if (!uid) {
      return { code: -1, message: "未登录，无法操作" };
    }

    if (action === "create") {
      // 幂等：当前用户已有房间则直接返回（避免重复建房）
      const mine = await pg(
        `/rooms?select=id,invite_code,owner_uid,state&owner_uid=eq.${encodeURIComponent(uid)}`
      );
      if (mine && mine.length) {
        return { code: 0, data: { room: mine[0], role: "owner", reused: true } };
      }
      let roomId = genRoomId();
      for (let i = 0; i < 5; i++) {
        const dup = await pg(`/rooms?id=eq.${roomId}&select=id`);
        if (!dup || !dup.length) break;
        roomId = genRoomId();
      }
      const inviteCode = genCode(6);
      const state = { tasks: [], tags: [], countdowns: [] };
      await pg(`/rooms`, {
        method: "POST",
        body: { id: roomId, invite_code: inviteCode, owner_uid: uid, state },
      });
      await pg(`/members`, {
        method: "POST",
        body: { room_id: roomId, uid, role: "owner" },
      });
      return {
        code: 0,
        data: { room: { id: roomId, invite_code: inviteCode, owner_uid: uid, state }, role: "owner" },
      };
    }

    if (action === "join") {
      const roomId = event.roomId;
      const inviteCode = String(event.inviteCode || "").trim();
      if (!roomId || !inviteCode) {
        return { code: -1, message: "缺少房间号或邀请码" };
      }
      const rooms = await pg(
        `/rooms?select=id,invite_code&id=eq.${encodeURIComponent(roomId)}`
      );
      if (!rooms || !rooms.length) {
        return { code: -1, message: "房间不存在" };
      }
      if (rooms[0].invite_code.toUpperCase() !== inviteCode.toUpperCase()) {
        return { code: -1, message: "邀请码不正确" };
      }
      // 幂等：已加入则跳过；未加入则插入
      const exist = await pg(
        `/members?room_id=eq.${encodeURIComponent(roomId)}&uid=eq.${encodeURIComponent(uid)}&select=uid`
      );
      if (!exist || !exist.length) {
        await pg(`/members`, {
          method: "POST",
          body: { room_id: roomId, uid, role: "member" },
        }).catch((err) => {
          if (!String(err.message).includes("duplicate") && !String(err.message).includes("23505")) {
            throw err;
          }
        });
      }
      return { code: 0, data: { role: "member" } };
    }

    if (action === "resetCode") {
      const roomId = event.roomId;
      if (!roomId) {
        return { code: -1, message: "缺少房间号" };
      }
      const rooms = await pg(
        `/rooms?select=id,owner_uid,invite_code&id=eq.${encodeURIComponent(roomId)}`
      );
      if (!rooms || !rooms.length) {
        return { code: -1, message: "房间不存在" };
      }
      if (rooms[0].owner_uid !== uid) {
        return { code: -1, message: "只有房主可以重置邀请码" };
      }
      const inviteCode = genCode(6);
      await pg(`/rooms?id=eq.${encodeURIComponent(roomId)}`, {
        method: "PATCH",
        body: { invite_code: inviteCode },
      });
      return { code: 0, data: { invite_code: inviteCode } };
    }

    return { code: -1, message: `未知操作: ${action}` };
  } catch (err) {
    return { code: -1, message: String((err && err.message) || err) };
  }
};
