/* daily-planner server
 * 静态文件服务 + WebSocket 多人实时同步
 * 房间机制：/?room=XXXX 同房间共享数据，状态持久化到 data/room-<id>.json
 * 房主邀请制：首个进入者成为房主，生成「邀请码」与「房主管理码」；
 *   受邀成员需携带有效邀请码(?code=)进入；房主凭管理码(?owner=)重进；
 *   未受邀连接仅收到 need-invite 提示，无法查看/写入任何数据。
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 8787;
const PUBLIC = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

/* ---------------- 房间状态 ---------------- */
// rooms: Map<roomId, { state, owner:{id,nick}, inviteCode, ownerCode, clients:Map<ws,{nick,id}> }>
const rooms = new Map();

function roomFile(roomId) {
  return path.join(DATA_DIR, 'room-' + roomId + '.json');
}

// 生成 6 位随机码（去掉易混淆的 0/O/1/I）
function genCode(len = 6) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < len; i++) s += chars[crypto.randomInt(chars.length)];
  return s;
}

function loadRoom(roomId) {
  try {
    const raw = fs.readFileSync(roomFile(roomId), 'utf8');
    const data = JSON.parse(raw);
    if (data && typeof data === 'object') {
      return {
        state: {
          tasks: data.tasks || {},
          countdowns: data.countdowns || [],
          tags: data.tags || {}
        },
        owner: data.owner || null,
        inviteCode: data.inviteCode || null,
        ownerCode: data.ownerCode || null
      };
    }
  } catch (e) { /* 首次创建或无数据 */ }
  return { state: { tasks: {}, countdowns: [], tags: {} }, owner: null, inviteCode: null, ownerCode: null };
}

function saveRoom(roomId, room) {
  try {
    fs.writeFileSync(roomFile(roomId), JSON.stringify({
      tasks: room.state.tasks,
      countdowns: room.state.countdowns,
      tags: room.state.tags,
      owner: room.owner,
      inviteCode: room.inviteCode,
      ownerCode: room.ownerCode
    }, null, 2));
  } catch (e) {
    console.error('保存房间 ' + roomId + ' 失败:', e.message);
  }
}

function getRoom(roomId) {
  if (!rooms.has(roomId)) {
    rooms.set(roomId, Object.assign(loadRoom(roomId), { clients: new Map() }));
  }
  return rooms.get(roomId);
}

function broadcast(room, message, exceptWs) {
  for (const [ws] of room.clients) {
    if (ws === exceptWs) continue;
    if (ws.readyState === ws.OPEN) {
      ws.send(JSON.stringify(message));
    }
  }
}

function membersList(room) {
  const list = [];
  for (const [ws, info] of room.clients) {
    list.push({ id: info.id, nick: info.nick });
  }
  return list;
}

function admit(ws, room, roomId, info, isOwner) {
  room.clients.set(ws, info);
  const welcome = {
    type: 'welcome',
    room: roomId,
    selfId: info.id,
    isOwner: !!isOwner,
    state: room.state,
    members: membersList(room)
  };
  if (isOwner) {
    welcome.inviteCode = room.inviteCode;
    welcome.ownerCode = room.ownerCode;
  }
  ws.send(JSON.stringify(welcome));
  broadcast(room, { type: 'members', members: membersList(room) }, ws);
}

/* ---------------- HTTP 静态服务 ---------------- */
const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent(req.url.split('?')[0]);
  let filePath = path.join(PUBLIC, urlPath === '/' ? 'index.html' : urlPath);
  if (!filePath.startsWith(PUBLIC)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end('Not Found');
      return;
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath)] || 'application/octet-stream' });
    res.end(data);
  });
});

/* ---------------- WebSocket ---------------- */
const wss = new WebSocketServer({ server });

wss.on('connection', (ws, req) => {
  const params = new URL(req.url, 'http://localhost').searchParams;
  const roomId = params.get('room') || 'MAIN';
  const code = (params.get('code') || '').toUpperCase().trim();
  const ownerCode = (params.get('owner') || '').toUpperCase().trim();
  const room = getRoom(roomId);
  const clientId = Math.random().toString(36).slice(2, 8);
  const info = { id: clientId, nick: '访客-' + clientId.slice(0, 4) };

  // 身份判定
  let role = null; // 'owner' | 'member'
  if (!room.owner) {
    // 首个进入者：成为房主
    room.owner = { id: info.id, nick: info.nick };
    if (!room.inviteCode) room.inviteCode = genCode();
    if (!room.ownerCode) room.ownerCode = genCode();
    saveRoom(roomId, room);
    role = 'owner';
  } else if (ownerCode && ownerCode === room.ownerCode) {
    role = 'owner';
  } else if (code && code === room.inviteCode) {
    role = 'member';
  }

  if (!role) {
    // 未受邀：仅提示，不加入房间、不接收数据
    ws.send(JSON.stringify({ type: 'need-invite', room: roomId }));
    ws.close();
    return;
  }

  admit(ws, room, roomId, info, role === 'owner');

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch (e) { return; }

    if (msg.type === 'state') {
      // 成员提交全量状态（场景数据量小，全量最简单可靠）
      if (msg.state && typeof msg.state === 'object') {
        room.state = {
          tasks: msg.state.tasks || {},
          countdowns: msg.state.countdowns || [],
          tags: msg.state.tags || {}
        };
        saveRoom(roomId, room);
        broadcast(room, { type: 'state', state: room.state, author: info.nick, authorId: info.id }, ws);
      }
    } else if (msg.type === 'nick') {
      const nick = String(msg.nick || '').trim().slice(0, 20);
      if (nick) {
        info.nick = nick;
        if (role === 'owner' && room.owner) {
          room.owner.nick = nick;
          saveRoom(roomId, room);
        }
        broadcast(room, { type: 'members', members: membersList(room) });
      }
    } else if (msg.type === 'reset-code') {
      // 仅房主可重置邀请码（首进者 或 持管理码进入者）
      if (role === 'owner') {
        room.inviteCode = genCode();
        saveRoom(roomId, room);
        broadcast(room, { type: 'invite-updated' }); // 成员提示：邀请码已更新
        ws.send(JSON.stringify({ type: 'code-updated', inviteCode: room.inviteCode })); // 房主：新码
      }
    }
  });

  ws.on('close', () => {
    room.clients.delete(ws);
    broadcast(room, { type: 'members', members: membersList(room) });
  });

  ws.on('error', () => {});
});

server.listen(PORT, () => {
  console.log('daily-planner 已启动: http://localhost:' + PORT);
});
