/* =============== 每日计划 · 多人协作（云端版：CloudBase PG + 房主邀请制） =============== */
(function () {
  'use strict';

  /* ---------- 工具 ---------- */
  const $ = (sel) => document.querySelector(sel);
  const genId = () => Math.random().toString(36).slice(2, 10);
  const pad = (n) => String(n).padStart(2, '0');
  const WEEK = ['日', '一', '二', '三', '四', '五', '六'];
  const TAG_COLORS = ['#f26d6d', '#f0a64f', '#f5c04f', '#5dc9a8', '#4fb3d9', '#7c8cf8', '#b48cf8', '#e87bb0'];

  function esc(s) {
    return String(s).replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  function fmtDate(d) {
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function todayStr() { return fmtDate(new Date()); }
  function parseDate(str) {
    const [y, m, d] = str.split('-').map(Number);
    return new Date(y, m - 1, d);
  }
  function addDays(dateStr, n) {
    const d = parseDate(dateStr);
    d.setDate(d.getDate() + n);
    return fmtDate(d);
  }
  function fmtDateZh(dateStr) {
    const d = parseDate(dateStr);
    return d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日';
  }
  function fmtTime(targetISO) {
    const d = new Date(targetISO);
    if (isNaN(d)) return '';
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function weekStart(dateStr) {
    const d = parseDate(dateStr);
    const diff = (d.getDay() + 6) % 7; // 距周一
    d.setDate(d.getDate() - diff);
    return fmtDate(d);
  }

  /* ---------- 房间（云端版：?room=房间号，可选 &code=邀请码自动加入） ---------- */
  const params = new URLSearchParams(location.search);
  let room = (params.get('room') || '').trim().toUpperCase();
  const autoCode = (params.get('code') || '').trim();
  if (room && !/^[A-Z0-9]{3,12}$/.test(room)) room = '';

  /* ---------- 全局状态 ---------- */
  let state = { tasks: {}, countdowns: [], tags: {} };
  let myNick = localStorage.getItem('dp-nick') || ('我-' + Math.random().toString(36).slice(2, 5));
  let members = [];
  let currentDate = todayStr();
  let filter = 'all';        // all | todo | done
  let activeTag = null;      // 按标签筛选（叠加）
  let priority = 2;          // 默认 2 星
  let selectedTags = [];     // 添加任务时选中的标签
  let currentTab = 'plan';   // plan | schedule | stats | countdown
  let schedView = 'day';     // day | week | year
  let weekOffset = 0;        // 周视图偏移（0=当前周）
  let yearOffset = 0;        // 年视图偏移（0=当前年）
  let tagNewColor = TAG_COLORS[0];

  /* ---------- 云端连接 ---------- */
  const CLOUD_ENV = 'scott-01a-d7gm9aalq85ea0981';
  const ACCESS_KEY = 'eyJhbGciOiJSUzI1NiIsImtpZCI6IjRmM2Q1NzU3LWE5MjQtNGYzNy1iMjk4LTQzY2RkMzlhYmRmOSJ9.eyJpc3MiOiJodHRwczovL3Njb3R0LTAxYS1kN2dtOWFhbHE4NWVhMDk4MS5hcC1zaGFuZ2hhaS50Y2ItYXBpLnRlbmNlbnRjbG91ZGFwaS5jb20iLCJzdWIiOiJhbm9uIiwiYXVkIjoic2NvdHQtMDFhLWQ3Z205YWFscTg1ZWEwOTgxIiwiZXhwIjo0MDkwMzc0MjUyLCJpYXQiOjE3ODY2OTEwNTIsIm5vbmNlIjoib3JJd1BFTTJTLTZiRmJNYzRFbFZFUSIsImF0X2hhc2giOiJvckl3UEVNMlMtNmJGYk1jNEVsVkVRIiwibmFtZSI6IkFub255bW91cyIsInNjb3BlIjoiYW5vbnltb3VzIiwicHJvamVjdF9pZCI6InNjb3R0LTAxYS1kN2dtOWFhbHE4NWVhMDk4MSIsIm1ldGEiOnsicGxhdGZvcm0iOiJQdWJsaXNoYWJsZUtleSJ9LCJyb2xlIjoiYW5vbiIsImlzX2Fub255bW91cyI6dHJ1ZSwiYXBwX21ldGFkYXRhIjp7InByb3ZpZGVyIjoiYW5vbnltb3VzIiwicHJvdmlkZXJzIjpbImFub255bW91cyJdfSwidXNlcl9tZXRhZGF0YSI6eyJuYW1lIjoiQW5vbnltb3VzIn0sInVzZXJfdHlwZSI6IiIsImNsaWVudF90eXBlIjoiY2xpZW50X3VzZXIiLCJpc19zeXN0ZW1fYWRtaW4iOmZhbHNlfQ.b-kyTmlqGjC0Yl1wmM3sSYkO-kHIftufETDL4OyuqZMBAtkHEcCB_pgkajnpSdyZkY0OcC1dqTv2z8_8v-zbNQ8wYCmmBbhrS933Uw9jYg7EOSMqCrm5HktKDkS0JKRsCKmKWmIDNcnV5TWzglnuB2mMU2Lp4enoV2Ld56w4S727o0hnqH1WkUENz09PvRduoufvcdVFU3oTO0pdy75-ETpql3gykCcSxOO0xYiyzDdBWFwsINn4D2nLAXzGaTO1y9hApEXopTdaX9BvuzDSI5IgE_YNKHm4IY9Eb2xOGmvWNxnYMgXxFtBSFrKHWwCc94yVvbFxX6NUMrpTUgeejQ';
  let cloudApp = null;       // CloudBase 实例
  let uid = null;            // 当前用户 uid
  let isOwner = false;       // 当前用户是否为房主
  let inviteCode = null;     // 邀请码（房主可见）
  let entered = false;       // 是否已进入房间
  let joinBusy = false;      // 正在提交邀请码
  let pollTimer = null;      // 轮询定时器
  let saveTimer = null;      // 保存防抖
  let pollBusy = false;
  let lastSavedJson = '';    // 最近一次成功保存的状态
  let lastPolledJson = '';   // 最近一次轮询到的状态

  /* ---------- 本地缓存 ---------- */
  const cacheKey = 'dp-state-' + room;
  try {
    const cached = localStorage.getItem(cacheKey);
    if (cached) state = JSON.parse(cached);
  } catch (e) { /* 忽略损坏缓存 */ }
  state = normalize(state);

  function normalize(s) {
    return {
      tasks: (s && s.tasks) || {},
      countdowns: (s && s.countdowns) || [],
      tags: (s && s.tags) || {}
    };
  }

  /* ---------- 云端：初始化 + 登录 + 建/入房（房主邀请制） ---------- */
  function initCloud() {
    if (typeof window.cloudbase === 'undefined') {
      toast('云服务 SDK 加载失败，请刷新重试');
      return;
    }
    cloudApp = window.cloudbase.init({
      env: CLOUD_ENV,
      accessKey: ACCESS_KEY,
      auth: { detectSessionInUrl: true }
    });
    signInAndEnter();
  }

  async function signInAndEnter() {
    try {
      const { data: sess } = await cloudApp.auth.getSession();
      if (!sess || !sess.session) {
        const { error: signErr } = await cloudApp.auth.signInAnonymously();
        if (signErr) throw new Error('登录失败：' + signErr.message);
      }
      const { data: sess2 } = await cloudApp.auth.getSession();
      uid = sess2 && sess2.session && sess2.session.user ? sess2.session.user.id : null;
      if (!uid) throw new Error('登录失败：无法获取用户身份');

      if (!room) {
        await createRoomAndEnter();
        return;
      }
      const ok = await tryEnterRoom();
      if (ok) return;
      if (autoCode) {
        const r = await callApi({ action: 'join', roomId: room, inviteCode: autoCode });
        if (r.code === 0) {
          if (await tryEnterRoom()) {
            toast('欢迎加入房间 🎉');
            return;
          }
        } else {
          toast('邀请码无效：' + esc(r.message || ''));
        }
      }
      showInviteMask();
    } catch (e) {
      toast('连接云服务失败：' + esc(e.message || e));
      showInviteMask();
    }
  }

  async function createRoomAndEnter() {
    const r = await callApi({ action: 'create' });
    if (r.code !== 0) { toast('创建房间失败：' + esc(r.message || '')); return; }
    room = r.data.room.id;
    history.replaceState(null, '', '?room=' + encodeURIComponent(room));
    enterRoom(r.data.room.state, r.data.room.invite_code, r.data.room.owner_uid === uid);
  }

  async function tryEnterRoom() {
    try {
      const { data, error } = await cloudApp.rdb().from('rooms')
        .select('id,invite_code,owner_uid,state').eq('id', room).limit(1);
      if (error || !data || !data.length) return false;
      const row = data[0];
      enterRoom(row.state, row.invite_code, row.owner_uid === uid);
      return true;
    } catch (e) {
      return false;
    }
  }

  function enterRoom(roomState, invCode, ownerFlag) {
    entered = true;
    isOwner = !!ownerFlag;
    inviteCode = invCode || null;
    state = normalize(roomState);
    persistCache();
    lastSavedJson = JSON.stringify(state);
    lastPolledJson = JSON.stringify(state);
    $('#inviteMask').classList.add('hidden');
    $('#ownerBadge').classList.toggle('hidden', !isOwner);
    $('#roomCode').textContent = room;
    $('#roomCode').style.color = '';
    renderAll();
    fetchMembers();
    startPolling();
    if (isOwner) {
      toast('你是本房间房主 👑<br><span style="color:var(--text3)">点「邀请成员」把链接发给伙伴</span>');
    }
  }

  function showInviteMask() {
    if (entered) return;
    $('#inviteMask').classList.remove('hidden');
  }

  async function callApi(data) {
    const res = await cloudApp.callFunction({ name: 'roomApi', data });
    const r = res && res.result;
    if (!r || typeof r.code !== 'number') return { code: -1, message: '云函数返回异常' };
    return r;
  }

  /* ---------- 云端：保存 + 轮询（多人实时同步） ---------- */
  function pushState() {
    persistCache();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      try {
        await cloudApp.rdb().from('rooms').update({ state }).eq('id', room);
        lastSavedJson = JSON.stringify(state);
      } catch (e) {
        toast('保存失败：' + esc(e.message || e));
      }
    }, 250);
  }

  function startPolling() {
    clearInterval(pollTimer);
    pollTimer = setInterval(pollAll, 3000);
  }

  async function pollAll() {
    if (pollBusy || !entered) return;
    pollBusy = true;
    try {
      const { data, error } = await cloudApp.rdb().from('rooms')
        .select('state').eq('id', room).limit(1);
      if (!error && data && data.length) {
        const s = JSON.stringify(normalize(data[0].state));
        if (s !== lastPolledJson) {
          lastPolledJson = s;
          if (s !== lastSavedJson) {
            state = normalize(data[0].state);
            persistCache();
            renderAll();
            toast('有新更新 🔄<br><span style="color:var(--text3)">其他成员修改了计划</span>');
          }
        }
      }
      const m = await cloudApp.rdb().from('members')
        .select('uid,nick,role').eq('room_id', room).order('created_at');
      if (m && m.data) {
        const mJson = JSON.stringify(m.data);
        if (mJson !== JSON.stringify(members)) { members = m.data; renderMembers(); }
      }
    } catch (e) { /* 忽略轮询错误 */ }
    finally { pollBusy = false; }
  }

  async function fetchMembers() {
    try {
      const { data } = await cloudApp.rdb().from('members')
        .select('uid,nick,role').eq('room_id', room).order('created_at');
      if (data) { members = data; renderMembers(); }
    } catch (e) { /* 忽略 */ }
  }
  function persistCache() {
    try { localStorage.setItem(cacheKey, JSON.stringify(state)); } catch (e) { /* 忽略 */ }
  }

  /* ---------- 任务 CRUD ---------- */
  function tasksOf(date) {
    if (!state.tasks[date]) state.tasks[date] = [];
    return state.tasks[date];
  }
  function allTaskDates() { return Object.keys(state.tasks).sort(); }

  function visibleTasks() {
    let list = tasksOf(currentDate);
    if (filter === 'todo') list = list.filter(t => !t.done);
    if (filter === 'done') list = list.filter(t => t.done);
    if (activeTag) list = list.filter(t => (t.tags || []).includes(activeTag));
    return list.slice().sort((a, b) => {
      const at = a.time || '99:99', bt = b.time || '99:99';
      return at.localeCompare(bt);
    });
  }

  function addTask(text, pri, time, tagIds) {
    if (!text.trim()) return;
    tasksOf(currentDate).unshift({
      id: genId(), text: text.trim(), done: false,
      priority: pri, time: time || '', tags: tagIds || []
    });
    pushState();
    renderTasks();
  }
  function toggleTask(id) {
    const t = tasksOf(currentDate).find(x => x.id === id);
    if (t) { t.done = !t.done; pushState(); renderTasks(); }
  }
  function deleteTask(id) {
    const list = tasksOf(currentDate);
    const idx = list.findIndex(x => x.id === id);
    if (idx > -1) { list.splice(idx, 1); pushState(); renderTasks(); }
  }
  function editTask(id, text) {
    const t = tasksOf(currentDate).find(x => x.id === id);
    if (t && text.trim()) { t.text = text.trim(); pushState(); renderTasks(); }
  }
  function setTaskStars(id, n) {
    const t = tasksOf(currentDate).find(x => x.id === id);
    if (t && n >= 1 && n <= 3) { t.priority = n; pushState(); renderTasks(); }
  }
  function removeTaskTag(taskId, tagId) {
    const t = tasksOf(currentDate).find(x => x.id === taskId);
    if (t && t.tags) {
      t.tags = t.tags.filter(x => x !== tagId);
      pushState(); renderTasks();
    }
  }

  /* ---------- 标签 CRUD ---------- */
  function addTag(name, color) {
    const n = String(name).trim();
    if (!n) { toast('请输入标签名称'); return; }
    const exists = Object.keys(state.tags).some(id => state.tags[id].name === n);
    if (exists) { toast('标签「' + esc(n) + '」已存在'); return; }
    const id = genId();
    state.tags[id] = { id: id, name: n, color: color };
    pushState();
    renderAll();
    renderTagList();
    renderColorPick(tagNewColor);
  }
  function deleteTag(id) {
    const tg = state.tags[id];
    if (!tg) return;
    if (!confirm('删除标签「' + tg.name + '」？任务上的该标签也会被移除。')) return;
    delete state.tags[id];
    allTaskDates().forEach(d => {
      (state.tasks[d] || []).forEach(t => {
        if (t.tags) t.tags = t.tags.filter(x => x !== id);
      });
    });
    if (activeTag === id) activeTag = null;
    selectedTags = selectedTags.filter(x => x !== id);
    pushState();
    renderAll();
    renderTagList();
  }

  /* ---------- 倒计时 CRUD ---------- */
  function addCountdown(name, time) {
    const target = new Date(time);
    if (!name.trim() || isNaN(target)) return;
    state.countdowns.push({ id: genId(), name: name.trim(), target: target.toISOString() });
    pushState();
    renderCountdowns();
  }
  function deleteCountdown(id) {
    state.countdowns = state.countdowns.filter(c => c.id !== id);
    pushState();
    renderCountdowns();
  }

  /* ---------- 渲染：任务 ---------- */
  function starsHtml(t) {
    const n = Math.max(1, Math.min(3, t.priority || 1));
    let html = '';
    for (let i = 1; i <= 3; i++) {
      html += '<span class="star' + (i <= n ? ' on' : '') + '" data-s="' + i + '">★</span>';
    }
    return html;
  }

  function renderTasks() {
    const list = visibleTasks();
    const ul = $('#taskList');
    ul.innerHTML = '';

    list.forEach(t => {
      const li = document.createElement('li');
      li.className = 'task-item' + (t.done ? ' done' : '');

      const cb = document.createElement('span');
      cb.className = 'cb';
      cb.textContent = '✓';
      cb.onclick = () => toggleTask(t.id);

      const stars = document.createElement('span');
      stars.className = 'task-stars';
      stars.title = '点击设置星级';
      stars.innerHTML = starsHtml(t);
      stars.onclick = (e) => {
        const s = e.target.getAttribute && e.target.getAttribute('data-s');
        if (s) setTaskStars(t.id, Number(s));
      };

      const text = document.createElement('span');
      text.className = 'task-text';
      text.textContent = t.text;

      const editInput = document.createElement('input');
      editInput.className = 'edit-input';
      editInput.maxLength = 100;
      editInput.value = t.text;

      const actions = document.createElement('span');
      actions.className = 'task-actions';

      const editBtn = document.createElement('button');
      editBtn.className = 'icon-btn-sm';
      editBtn.textContent = '✎';
      editBtn.title = '编辑';
      editBtn.onclick = () => {
        li.classList.add('editing');
        editInput.focus();
        editInput.setSelectionRange(editInput.value.length, editInput.value.length);
      };

      const delBtn = document.createElement('button');
      delBtn.className = 'icon-btn-sm del';
      delBtn.textContent = '✕';
      delBtn.title = '删除';
      delBtn.onclick = () => deleteTask(t.id);

      actions.appendChild(editBtn);
      actions.appendChild(delBtn);

      editInput.onkeydown = (e) => {
        if (e.key === 'Enter') { editTask(t.id, editInput.value); }
        if (e.key === 'Escape') { renderTasks(); }
      };
      editInput.onblur = () => editTask(t.id, editInput.value);

      li.appendChild(cb);
      li.appendChild(stars);
      if (t.time) {
        const tm = document.createElement('span');
        tm.className = 'task-time';
        tm.textContent = t.time;
        li.appendChild(tm);
      }
      li.appendChild(text);
      li.appendChild(editInput);

      if ((t.tags || []).length) {
        const tagsWrap = document.createElement('span');
        tagsWrap.className = 'task-tags';
        (t.tags || []).forEach(tid => {
          const tg = state.tags[tid];
          if (!tg) return;
          const chip = document.createElement('span');
          chip.className = 'tag-chip';
          chip.style.background = tg.color;
          chip.textContent = tg.name;
          chip.title = '点击移除标签';
          chip.onclick = (e) => { e.stopPropagation(); removeTaskTag(t.id, tid); };
          tagsWrap.appendChild(chip);
        });
        li.appendChild(tagsWrap);
      }

      li.appendChild(actions);
      ul.appendChild(li);
    });

    // 进度（基于当日全部任务）
    const all = tasksOf(currentDate);
    const doneCount = all.filter(t => t.done).length;
    const pct = all.length ? Math.round(doneCount / all.length * 100) : 0;
    $('#progressFill').style.width = pct + '%';
    $('#progressText').textContent = doneCount + '/' + all.length;

    $('#taskEmpty').classList.toggle('show', all.length === 0);
    $('#taskCount').textContent = '共 ' + all.length + ' 条 · 完成 ' + pct + '%';
  }

  /* ---------- 渲染：标签选择器 & 筛选 ---------- */
  function renderTagPicker() {
    const wrap = $('#tagPicker');
    const ids = Object.keys(state.tags);
    wrap.innerHTML = '';
    if (ids.length === 0) {
      wrap.innerHTML = '<span class="tag-picker-empty">还没有标签，点击「⚙ 标签管理」创建</span>';
      wrap.classList.remove('show');
      return;
    }
    ids.forEach(id => {
      const tg = state.tags[id];
      const el = document.createElement('span');
      el.className = 'tag-opt' + (selectedTags.includes(id) ? ' on' : '');
      el.innerHTML = '<span class="t-dot" style="background:' + tg.color + '"></span>' + esc(tg.name);
      el.onclick = () => {
        const i = selectedTags.indexOf(id);
        if (i > -1) selectedTags.splice(i, 1); else selectedTags.push(id);
        renderTagPicker();
      };
      wrap.appendChild(el);
    });
  }

  function renderTagFilters() {
    const wrap = $('#tagFilterWrap');
    wrap.innerHTML = '';
    Object.keys(state.tags).forEach(id => {
      const tg = state.tags[id];
      const el = document.createElement('span');
      el.className = 'tag-filter-chip' + (activeTag === id ? ' on' : '');
      el.innerHTML = '<span class="t-dot" style="background:' + tg.color + '"></span>' + esc(tg.name);
      el.title = '按标签筛选（再次点击取消）';
      el.onclick = () => {
        activeTag = activeTag === id ? null : id;
        renderTagFilters();
        renderTasks();
      };
      wrap.appendChild(el);
    });
  }

  /* ---------- 渲染：倒计时 ---------- */
  function renderCountdowns() {
    const wrap = $('#cdList');
    wrap.innerHTML = '';

    if (state.countdowns.length === 0) {
      $('#cdEmpty').classList.add('show');
      return;
    }
    $('#cdEmpty').classList.remove('show');

    state.countdowns.forEach(c => {
      const card = document.createElement('div');
      card.className = 'cd-card';

      const top = document.createElement('div');
      top.className = 'cd-top';
      const name = document.createElement('span');
      name.className = 'cd-name';
      name.textContent = c.name;
      const target = document.createElement('span');
      target.className = 'cd-target';
      target.textContent = '目标 ' + fmtTime(c.target);
      top.appendChild(name);
      top.appendChild(target);

      const body = document.createElement('div');
      body.className = 'cd-numbers';
      body.id = 'cdnum-' + c.id;

      const del = document.createElement('button');
      del.className = 'icon-btn-sm del cd-del';
      del.textContent = '✕';
      del.title = '删除倒计时';
      del.onclick = () => deleteCountdown(c.id);

      card.appendChild(top);
      card.appendChild(body);
      card.appendChild(del);
      wrap.appendChild(card);
    });

    updateCountdowns();
  }

  function updateCountdowns() {
    const now = Date.now();
    state.countdowns.forEach(c => {
      const el = document.getElementById('cdnum-' + c.id);
      if (!el) return;
      const card = el.closest('.cd-card');
      const diff = new Date(c.target).getTime() - now;
      let html;

      if (diff <= 0) {
        card.classList.add('expired');
        html = '<div class="cd-expired-text">已到期</div>';
      } else {
        card.classList.remove('expired');
        const totalSec = Math.floor(diff / 1000);
        const days = Math.floor(totalSec / 86400);
        const hours = Math.floor((totalSec % 86400) / 3600);
        const mins = Math.floor((totalSec % 3600) / 60);
        const secs = totalSec % 60;
        card.classList.toggle('urgent', days < 1 && diff < 24 * 3600 * 1000 && diff > 0);

        const cells = [
          { v: days, u: '天', cls: days > 0 ? '' : 'dim' },
          { v: hours, u: '时', cls: hours < 10 ? 'warn' : '' },
          { v: mins, u: '分', cls: mins < 10 ? 'warn' : '' },
          { v: secs, u: '秒', cls: secs < 10 ? 'danger' : '' }
        ];
        html = cells.map(cell =>
          '<div class="cd-num-box ' + cell.cls + '"><span class="num">' + pad(cell.v) + '</span><span class="unit">' + cell.u + '</span></div>'
        ).join('');
      }
      el.innerHTML = html;
    });
  }

  /* ---------- 渲染：成员 & 头部 ---------- */
  function renderMembers() {
    const wrap = $('#members');
    wrap.innerHTML = '';
    const list = members.length ? members : [{ uid: uid, nick: myNick }];
    list.forEach(m => {
      const chip = document.createElement('span');
      chip.className = 'member-chip';
      const isSelf = m.uid === uid;
      const dot = document.createElement('span');
      dot.className = 'dot';
      dot.style.background = isSelf ? 'var(--accent)' : 'var(--accent2)';
      const nm = document.createElement('span');
      nm.className = 'm-name';
      nm.textContent = m.nick + (isSelf ? '（我）' : '');
      nm.title = m.nick;
      chip.appendChild(dot);
      chip.appendChild(nm);
      wrap.appendChild(chip);
    });
  }

  function renderDateHead() {
    $('#dateMain').textContent = fmtDateZh(currentDate);
    const d = parseDate(currentDate);
    $('#dateSub').textContent = '星期' + WEEK[d.getDay()] + (currentDate === todayStr() ? ' · 今天' : '');
  }

  /* ---------- 渲染：日程（日/周/年） ---------- */
  function renderSchedule() {
    if (schedView === 'day') renderDayView();
    else if (schedView === 'week') renderWeekView();
    else renderYearView();
  }

  function schedDateHead() {
    $('#sDateMain').textContent = fmtDateZh(currentDate);
    const d = parseDate(currentDate);
    $('#sDateSub').textContent = '星期' + WEEK[d.getDay()] + (currentDate === todayStr() ? ' · 今天' : '');
  }

  function taskChipsFor(t) {
    let html = '';
    (t.tags || []).forEach(tid => {
      const tg = state.tags[tid];
      if (tg) html += '<span class="tag-chip" style="background:' + tg.color + '">' + esc(tg.name) + '</span>';
    });
    return html;
  }

  function renderDayView() {
    schedDateHead();
    const wrap = $('#dayTimeline');
    const tasks = tasksOf(currentDate);
    const timed = tasks.filter(t => t.time).sort((a, b) => a.time.localeCompare(b.time));
    const untimed = tasks.filter(t => !t.time);

    wrap.innerHTML = '';

    if (tasks.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty show';
      empty.textContent = '这一天还没有计划';
      wrap.appendChild(empty);
      return;
    }

    timed.forEach(t => {
      const row = document.createElement('div');
      row.className = 'tl-row';
      const time = document.createElement('div');
      time.className = 'tl-time';
      time.textContent = t.time;
      const line = document.createElement('div');
      line.className = 'tl-line' + (t.done ? ' done' : '');
      const card = document.createElement('div');
      card.className = 'tl-card' + (t.done ? ' done' : '');
      card.dataset.id = t.id;
      card.title = '点击切换完成状态';
      const txt = document.createElement('span');
      txt.className = 'tl-text';
      txt.textContent = t.text;
      card.appendChild(txt);
      if (t.priority && t.priority > 0) {
        const st = document.createElement('span');
        st.className = 'tl-stars';
        st.textContent = '★'.repeat(Math.max(1, Math.min(3, t.priority)));
        card.appendChild(st);
      }
      const chips = taskChipsFor(t);
      if (chips) {
        const span = document.createElement('span');
        span.className = 'task-tags';
        span.innerHTML = chips;
        card.appendChild(span);
      }
      row.appendChild(time);
      row.appendChild(line);
      row.appendChild(card);
      wrap.appendChild(row);
    });

    if (untimed.length) {
      const head = document.createElement('div');
      head.className = 'tl-untimed-head';
      head.textContent = '未定时（' + untimed.length + '）';
      wrap.appendChild(head);
      untimed.forEach(t => {
        const row = document.createElement('div');
        row.className = 'tl-row';
        const time = document.createElement('div');
        time.className = 'tl-time';
        time.textContent = '';
        const line = document.createElement('div');
        line.className = 'tl-line' + (t.done ? ' done' : '');
        const card = document.createElement('div');
        card.className = 'tl-card' + (t.done ? ' done' : '');
        card.dataset.id = t.id;
        card.title = '点击切换完成状态';
        const txt = document.createElement('span');
        txt.className = 'tl-text';
        txt.textContent = t.text;
        card.appendChild(txt);
        if (t.priority) {
          const st = document.createElement('span');
          st.className = 'tl-stars';
          st.textContent = '★'.repeat(Math.max(1, Math.min(3, t.priority)));
          card.appendChild(st);
        }
        const chips = taskChipsFor(t);
        if (chips) {
          const span = document.createElement('span');
          span.className = 'task-tags';
          span.innerHTML = chips;
          card.appendChild(span);
        }
        row.appendChild(time);
        row.appendChild(line);
        row.appendChild(card);
        wrap.appendChild(row);
      });
    }
  }

  function renderWeekView() {
    const wrap = $('#schedWeek');
    const monday = addDays(weekStart(todayStr()), weekOffset * 7);
    const days = [];
    for (let i = 0; i < 7; i++) days.push(addDays(monday, i));

    let head = '<div class="date-nav sched-nav">' +
      '<button class="btn ghost icon-btn" id="wPrev">‹</button>' +
      '<div class="date-label"><div class="date-main">' + fmtDateZh(days[0]).slice(0, -3) + ' - ' + fmtDateZh(days[6]).slice(5) + '</div>' +
      '<div class="date-sub">' + (weekOffset === 0 ? '本周' : '第 ' + (weekOffset > 0 ? '+' : '') + weekOffset + ' 周') + '</div></div>' +
      '<button class="btn ghost icon-btn" id="wNext">›</button>' +
      '<button class="btn ghost small" id="wToday">本周</button></div>';

    let grid = '<div class="week-grid">';
    days.forEach((d, i) => {
      const list = tasksOf(d);
      const done = list.filter(t => t.done).length;
      const pct = list.length ? Math.round(done / list.length * 100) : 0;
      const isToday = d === todayStr();
      grid += '<div class="week-col' + (isToday ? ' today' : '') + (list.length === 0 ? ' empty-day' : '') + '" data-date="' + d + '">' +
        '<div class="week-head"><div class="week-day">周' + WEEK[parseDate(d).getDay()] + '</div>' +
        '<div class="week-num">' + parseDate(d).getDate() + '</div></div>' +
        '<div class="week-count">' + (list.length ? done + '/' + list.length + ' · ' + pct + '%' : '无任务') + '</div>' +
        (list.length ? '<div class="week-bar"><div class="week-bar-fill" style="width:' + pct + '%"></div></div>' : '') +
        '<div class="week-dots">' + list.slice(0, 14).map(t => '<span class="week-dot' + (t.done ? ' done' : '') + '" title="' + esc(t.text) + '"></span>').join('') +
        (list.length > 14 ? '<span class="week-count">+' + (list.length - 14) + '</span>' : '') + '</div>' +
        '</div>';
    });
    grid += '</div>';

    wrap.innerHTML = head + grid;

    $('#wPrev').onclick = () => { weekOffset--; renderWeekView(); };
    $('#wNext').onclick = () => { weekOffset++; renderWeekView(); };
    $('#wToday').onclick = () => { weekOffset = 0; renderWeekView(); };
    wrap.querySelectorAll('.week-col').forEach(col => {
      col.onclick = () => {
        currentDate = col.dataset.date;
        weekOffset = 0;
        schedView = 'day';
        renderSchedule();
      };
    });
  }

  function renderYearView() {
    const wrap = $('#schedYear');
    const now = new Date();
    const baseYear = now.getFullYear() + yearOffset;
    const today = new Date();

    let head = '<div class="date-nav sched-nav">' +
      '<button class="btn ghost icon-btn" id="yPrev">‹</button>' +
      '<div class="date-label"><div class="date-main">' + baseYear + ' 年</div>' +
      '<div class="date-sub">' + (yearOffset === 0 ? '今年' : '第 ' + (yearOffset > 0 ? '+' : '') + yearOffset + ' 年') + '</div></div>' +
      '<button class="btn ghost icon-btn" id="yNext">›</button>' +
      '<button class="btn ghost small" id="yToday">今年</button></div>';

    let grid = '<div class="year-grid">';
    for (let m = 0; m < 12; m++) {
      const monthPrefix = baseYear + '-' + pad(m + 1);
      let total = 0, done = 0;
      Object.keys(state.tasks).forEach(d => {
        if (d.startsWith(monthPrefix)) {
          const list = state.tasks[d] || [];
          total += list.length;
          done += list.filter(t => t.done).length;
        }
      });
      const pct = total ? Math.round(done / total * 100) : 0;
      const isCurMonth = (baseYear === today.getFullYear() && m === today.getMonth());
      grid += '<div class="year-card' + (total === 0 ? ' empty-month' : '') + '" data-month="' + monthPrefix + '">' +
        '<div class="year-mon">' + (m + 1) + ' 月' + (isCurMonth ? ' · 今' : '') + '</div>' +
        '<div class="year-stat">' + (total ? '任务 ' + total + ' 个<br>完成 ' + done + ' · ' + pct + '%' : '暂无任务') + '</div>' +
        (total ? '<div class="mini-bar"><div class="mini-bar-fill" style="width:' + pct + '%"></div></div>' : '') +
        '</div>';
    }
    grid += '</div>';

    wrap.innerHTML = head + grid;

    $('#yPrev').onclick = () => { yearOffset--; renderYearView(); };
    $('#yNext').onclick = () => { yearOffset++; renderYearView(); };
    $('#yToday').onclick = () => { yearOffset = 0; renderYearView(); };
    wrap.querySelectorAll('.year-card').forEach(card => {
      card.onclick = () => {
        currentDate = card.dataset.month + '-01';
        yearOffset = 0;
        schedView = 'day';
        renderSchedule();
      };
    });
  }

  /* ---------- 渲染：统计 ---------- */
  function renderStats() {
    const dates = allTaskDates();
    const withTasks = dates.length;
    $('#statsRange').textContent = withTasks ? '统计区间：全部 ' + withTasks + ' 个有任务的日期' : '统计区间：暂无数据';

    // 1. 完成率趋势：近7天 + 近4周
    const last7 = [];
    for (let i = 6; i >= 0; i--) {
      const d = addDays(todayStr(), -i);
      const list = tasksOf(d);
      const done = list.filter(t => t.done).length;
      last7.push({
        label: (parseDate(d).getMonth() + 1) + '/' + parseDate(d).getDate(),
        val: list.length ? Math.round(done / list.length * 100) : 0,
        dim: list.length === 0,
        valLabel: list.length ? Math.round(done / list.length * 100) + '%' : '—'
      });
    }
    const thisMonday = weekStart(todayStr());
    const last4 = [];
    for (let i = 3; i >= 0; i--) {
      const monday = addDays(thisMonday, -7 * i);
      let total = 0, done = 0;
      for (let j = 0; j < 7; j++) {
        const list = state.tasks[addDays(monday, j)] || [];
        total += list.length;
        done += list.filter(t => t.done).length;
      }
      const md = parseDate(monday);
      last4.push({
        label: (md.getMonth() + 1) + '/' + md.getDate() + '周',
        val: total ? Math.round(done / total * 100) : 0,
        dim: total === 0,
        valLabel: total ? Math.round(done / total * 100) + '%' : '—',
        hi: i === 0
      });
    }
    $('#statTrend').innerHTML =
      '<div class="sub-title">近 7 天完成率</div>' + barChart(last7) +
      '<div class="sub-title">近 4 周完成率</div>' + barChart(last4);

    // 2. 星级分布
    const starStats = [1, 2, 3].map(n => {
      let total = 0, done = 0;
      dates.forEach(d => {
        (state.tasks[d] || []).forEach(t => {
          if ((t.priority || 1) === n) { total++; if (t.done) done++; }
        });
      });
      return { star: n, total: total, done: done, pct: total ? Math.round(done / total * 100) : 0 };
    });
    const starColor = { 1: 'var(--text3)', 2: 'var(--warn)', 3: 'var(--danger)' };
    $('#statStars').innerHTML = starStats.some(s => s.total) ?
      starStats.map(s =>
        '<div class="hbar-row">' +
        '<div class="hbar-label"><span class="t-dot" style="background:' + starColor[s.star] + '"></span>' + '★'.repeat(s.star) + '</div>' +
        '<div class="hbar-track"><div class="hbar-fill" style="width:' + (s.total ? s.pct : 0) + '%;background:' + starColor[s.star] + '"></div></div>' +
        '<div class="hbar-num">' + (s.total ? s.done + '/' + s.total + ' · ' + s.pct + '%' : '无任务') + '</div>' +
        '</div>'
      ).join('') : '<div class="stat-empty">还没有任务数据</div>';

    // 3. 标签分布
    const tagIds = Object.keys(state.tags);
    let untaggedTotal = 0, untaggedDone = 0;
    const tagStats = tagIds.map(id => {
      let total = 0, done = 0;
      dates.forEach(d => {
        (state.tasks[d] || []).forEach(t => {
          if ((t.tags || []).includes(id)) { total++; if (t.done) done++; }
          else if (!(t.tags || []).length) { /* 计数放到下方统一 */ }
        });
      });
      return { id: id, tag: state.tags[id], total: total, done: done, pct: total ? Math.round(done / total * 100) : 0 };
    });
    dates.forEach(d => {
      (state.tasks[d] || []).forEach(t => {
        if (!(t.tags || []).length) { untaggedTotal++; if (t.done) untaggedDone++; }
      });
    });
    let tagRows = tagStats.filter(s => s.total > 0).map(s =>
      '<div class="hbar-row">' +
      '<div class="hbar-label"><span class="t-dot" style="background:' + s.tag.color + '"></span>' + esc(s.tag.name) + '</div>' +
      '<div class="hbar-track"><div class="hbar-fill" style="width:' + s.pct + '%;background:' + s.tag.color + '"></div></div>' +
      '<div class="hbar-num">' + s.done + '/' + s.total + ' · ' + s.pct + '%</div>' +
      '</div>'
    ).join('');
    if (untaggedTotal > 0) {
      const pct = Math.round(untaggedDone / untaggedTotal * 100);
      tagRows += '<div class="hbar-row">' +
        '<div class="hbar-label"><span class="t-dot" style="background:var(--text3)"></span>未分类</div>' +
        '<div class="hbar-track"><div class="hbar-fill" style="width:' + pct + '%;background:var(--text3)"></div></div>' +
        '<div class="hbar-num">' + untaggedDone + '/' + untaggedTotal + ' · ' + pct + '%</div>' +
        '</div>';
    }
    $('#statTags').innerHTML = tagRows || '<div class="stat-empty">还没有标签数据</div>';

    // 4. 打卡
    let streak = 0;
    let cursor = countDoneOn(todayStr()) > 0 ? todayStr() : addDays(todayStr(), -1);
    let guard = 0;
    while (countDoneOn(cursor) > 0 && guard++ < 730) { streak++; cursor = addDays(cursor, -1); }
    let checkinTotal = 0;
    dates.forEach(d => { if (countDoneOn(d) > 0) checkinTotal++; });
    const last14 = [];
    for (let i = 13; i >= 0; i--) last14.push(addDays(todayStr(), -i));
    $('#statCheckin').innerHTML =
      '<div class="checkin-row">' +
      '<div class="checkin-num"><div class="num">' + streak + '</div><div class="lbl">连续打卡天数</div></div>' +
      '<div class="checkin-num"><div class="num">' + checkinTotal + '</div><div class="lbl">累计打卡天数</div></div>' +
      '</div>' +
      '<div class="sub-title">近 14 天</div>' +
      '<div class="checkin-days">' + last14.map(d =>
        '<div class="checkin-day' + (countDoneOn(d) > 0 ? ' hit' : '') + (d === todayStr() ? ' today' : '') + '" title="' + fmtDateZh(d) + '">' + parseDate(d).getDate() + '</div>'
      ).join('') + '</div>';
  }

  function countDoneOn(dateStr) {
    return (state.tasks[dateStr] || []).filter(t => t.done).length;
  }

  function barChart(items) {
    return '<div class="bar-chart">' + items.map(it =>
      '<div class="bar-col' + (it.dim ? ' dim' : '') + (it.hi ? ' hi' : '') + '">' +
      '<div class="bar" style="height:' + it.val + '%"></div>' +
      '<div class="bar-val">' + it.valLabel + '</div>' +
      '<div class="bar-label">' + it.label + '</div>' +
      '</div>'
    ).join('') + '</div>';
  }

  /* ---------- 渲染：标签管理弹窗 ---------- */
  function openTagModal() {
    renderColorPick(tagNewColor);
    renderTagList();
    $('#tagName').value = '';
    $('#tagModal').classList.add('show');
    setTimeout(() => $('#tagName').focus(), 80);
  }
  function closeTagModal() {
    $('#tagModal').classList.remove('show');
  }

  function renderColorPick(selected) {
    const wrap = $('#tagColorPick');
    wrap.innerHTML = '';
    TAG_COLORS.forEach(c => {
      const s = document.createElement('span');
      s.className = 'color-swatch' + (c === selected ? ' on' : '');
      s.style.background = c;
      s.onclick = () => { tagNewColor = c; renderColorPick(c); };
      wrap.appendChild(s);
    });
  }

  function renderTagList() {
    const wrap = $('#tagList');
    wrap.innerHTML = '';
    const ids = Object.keys(state.tags);
    if (ids.length === 0) {
      wrap.innerHTML = '<div class="tag-empty">还没有标签，先在上面创建一个吧</div>';
      return;
    }
    ids.forEach(id => {
      const tg = state.tags[id];
      let count = 0;
      allTaskDates().forEach(d => {
        (state.tasks[d] || []).forEach(t => { if ((t.tags || []).includes(id)) count++; });
      });
      const row = document.createElement('div');
      row.className = 'tag-row';
      const dot = document.createElement('span');
      dot.className = 't-dot';
      dot.style.background = tg.color;
      const name = document.createElement('span');
      name.className = 't-name';
      name.textContent = tg.name;
      const cnt = document.createElement('span');
      cnt.className = 't-count';
      cnt.textContent = count + ' 个任务';
      const del = document.createElement('button');
      del.className = 'icon-btn-sm del';
      del.textContent = '✕';
      del.title = '删除标签';
      del.onclick = () => deleteTag(id);
      row.appendChild(dot);
      row.appendChild(name);
      row.appendChild(cnt);
      row.appendChild(del);
      wrap.appendChild(row);
    });
  }

  /* ---------- 渲染：总入口 & Tab ---------- */
  function switchTab(name) {
    currentTab = name;
    document.querySelectorAll('.tab').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.toggle('active', p.id === 'tab-' + name));
    if (name === 'plan') { renderDateHead(); renderTasks(); renderTagPicker(); renderTagFilters(); }
    if (name === 'schedule') renderSchedule();
    if (name === 'stats') renderStats();
  }

  function renderAll() {
    renderDateHead();
    renderTasks();
    renderTagPicker();
    renderTagFilters();
    renderSchedule();
    renderStats();
    renderCountdowns();
  }

  /* ---------- Toast ---------- */
  function toast(html) {
    const wrap = $('#toastWrap');
    const el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = html;
    wrap.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity .3s';
      setTimeout(() => el.remove(), 320);
    }, 3200);
  }

  /* ---------- 事件绑定 ---------- */
  function bindEvents() {
    // Tab 切换
    document.querySelectorAll('.tab').forEach(b => {
      b.onclick = () => switchTab(b.dataset.tab);
    });

    // 日程视图切换
    $('#viewSwitch').querySelectorAll('.vs-btn').forEach(b => {
      b.onclick = () => {
        schedView = b.dataset.v;
        $('#viewSwitch').querySelectorAll('.vs-btn').forEach(x => x.classList.remove('active'));
        b.classList.add('active');
        renderSchedule();
      };
    });

    // 计划日期导航
    $('#prevDay').onclick = () => { currentDate = addDays(currentDate, -1); renderDateHead(); renderTasks(); };
    $('#nextDay').onclick = () => { currentDate = addDays(currentDate, 1); renderDateHead(); renderTasks(); };
    $('#todayBtn').onclick = () => { currentDate = todayStr(); renderDateHead(); renderTasks(); };

    // 日程日视图日期导航（共用 currentDate）
    $('#sPrevDay').onclick = () => { currentDate = addDays(currentDate, -1); renderSchedule(); renderDateHead(); };
    $('#sNextDay').onclick = () => { currentDate = addDays(currentDate, 1); renderSchedule(); renderDateHead(); };
    $('#sTodayBtn').onclick = () => { currentDate = todayStr(); renderSchedule(); renderDateHead(); };
    $('#dayTimeline').onclick = (e) => {
      const card = e.target.closest('.tl-card');
      if (card) toggleTask(card.dataset.id);
    };

    // 添加任务
    const addBtn = $('#addTask');
    const doAdd = () => {
      const val = $('#taskInput').value.trim();
      if (!val) { $('#taskInput').focus(); return; }
      const time = $('#taskTime').value;
      addTask(val, priority, time, selectedTags.slice());
      $('#taskInput').value = '';
      $('#taskTime').value = '';
      selectedTags = [];
      renderTagPicker();
      $('#taskInput').focus();
    };
    addBtn.onclick = doAdd;
    $('#taskInput').onkeydown = (e) => { if (e.key === 'Enter') doAdd(); };

    // 星级选择
    $('#priorityPick').querySelectorAll('.pri-btn').forEach(b => {
      b.onclick = () => {
        priority = Number(b.dataset.p);
        $('#priorityPick').querySelectorAll('.pri-btn').forEach(x => x.classList.remove('active'));
        b.classList.add('active');
      };
    });

    // 标签选择器开关
    $('#tagPickBtn').onclick = () => {
      if (Object.keys(state.tags).length === 0) {
        openTagModal();
        return;
      }
      renderTagPicker();
      $('#tagPicker').classList.toggle('show');
    };

    // 状态过滤器
    document.querySelectorAll('.filter-chip').forEach(chip => {
      chip.onclick = () => {
        filter = chip.dataset.f;
        document.querySelectorAll('.filter-chip').forEach(x => x.classList.remove('active'));
        chip.classList.add('active');
        renderTasks();
      };
    });

    // 标签管理
    $('#tagManageBtn').onclick = openTagModal;
    $('#tagClose').onclick = closeTagModal;
    $('#tagModal').onclick = (e) => { if (e.target === $('#tagModal')) closeTagModal(); };
    $('#tagAddBtn').onclick = () => {
      const name = $('#tagName').value.trim();
      if (name) { addTag(name, tagNewColor); $('#tagName').value = ''; $('#tagName').focus(); }
    };
    $('#tagName').onkeydown = (e) => {
      if (e.key === 'Enter') {
        const name = $('#tagName').value.trim();
        if (name) { addTag(name, tagNewColor); $('#tagName').value = ''; }
      }
    };

    // 添加倒计时
    $('#addCd').onclick = () => {
      const name = $('#cdName').value;
      const time = $('#cdTime').value;
      addCountdown(name, time);
      if (name.trim() && time) { $('#cdName').value = ''; $('#cdTime').value = ''; }
    };

    // 邀请成员
    $('#inviteBtn').onclick = openInviteModal;
    $('#inviteClose').onclick = closeInviteModal;
    $('#inviteModal').onclick = (e) => { if (e.target === $('#inviteModal')) closeInviteModal(); };
    $('#copyInvite').onclick = async () => {
      if (!inviteCode) return;
      const ok = await copyText(inviteLink());
      if (ok) toast('邀请链接已复制 ✔<br><span style="color:var(--text3)">私发给想邀请的人</span>');
    };
    $('#resetCodeBtn').onclick = async () => {
      if (!isOwner) { toast('只有房主可以重置邀请码'); return; }
      const r = await callApi({ action: 'resetCode', roomId: room });
      if (r.code === 0) {
        inviteCode = r.data.invite_code;
        updateInviteModal();
        toast('邀请码已重置 ✅<br><span style="color:var(--text3)">旧邀请链接已失效</span>');
      } else {
        toast('重置失败：' + esc(r.message || ''));
      }
    };

    // 邀请锁屏：进入
    $('#inviteEnter').onclick = handleInviteEnter;
    $('#inviteCodeInput').onkeydown = (e) => { if (e.key === 'Enter') handleInviteEnter(); };

    // 昵称
    $('#editNick').onclick = async () => {
      const nick = prompt('给自己起个名字（伙伴们会看到）：', myNick);
      if (nick && nick.trim()) {
        myNick = nick.trim().slice(0, 20);
        localStorage.setItem('dp-nick', myNick);
        try {
          await cloudApp.rdb().from('members')
            .update({ nick: myNick }).match({ room_id: room, uid: uid });
        } catch (e) { /* 忽略保存失败 */ }
        fetchMembers();
      }
    };
  }

  /* ---------- 邀请制（云端版） ---------- */
  function inviteLink() {
    return location.origin + location.pathname + '?room=' + encodeURIComponent(room) + '&code=' + encodeURIComponent(inviteCode);
  }
  function openInviteModal() {
    if (!isOwner) {
      toast('只有房主可以邀请成员 👑');
      return;
    }
    updateInviteModal();
    $('#inviteModal').classList.remove('hidden');
  }
  function closeInviteModal() {
    $('#inviteModal').classList.add('hidden');
  }
  function updateInviteModal() {
    $('#inviteLink').textContent = inviteCode ? inviteLink() : '（正在获取邀请码…）';
  }
  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (e) {
      const r = prompt('复制：', text);
      return r !== null;
    }
  }
  async function handleInviteEnter() {
    const v = $('#inviteCodeInput').value.trim();
    if (!v) { toast('请输入邀请码或粘贴邀请链接'); return; }
    let code = null, r = room;
    try {
      const u = new URL(v);
      code = u.searchParams.get('code');
      const rr = u.searchParams.get('room');
      if (rr) r = rr.trim().toUpperCase();
    } catch (e) {
      code = v; // 纯邀请码输入
    }
    if (!code) { toast('请输入有效的邀请码或邀请链接'); return; }
    if (joinBusy) return;
    joinBusy = true;
    try {
      const res = await callApi({ action: 'join', roomId: r, inviteCode: code });
      if (res.code !== 0) {
        toast('进入失败：' + esc(res.message || ''));
        return;
      }
      if (r && r !== room) {
        location.href = location.pathname + '?room=' + encodeURIComponent(r);
        return;
      }
      if (await tryEnterRoom()) {
        toast('欢迎加入房间 🎉');
        $('#inviteCodeInput').value = '';
      }
    } finally {
      joinBusy = false;
    }
  }

  /* ---------- 启动 ---------- */
  function init() {
    $('#roomCode').textContent = room || '----';
    $('#roomCode').style.color = '';
    $('#roomCode').title = '房间 ' + (room || '待创建') + '：分享链接或输入房间号加入';
    bindEvents();
    renderAll();
    initCloud();

    // 倒计时每秒刷新
    setInterval(updateCountdowns, 1000);

    // 手动输入房间号加入
    $('#roomCode').onclick = () => {
      const r = prompt('输入房间号加入（或留空保持当前房间）：', room);
      if (r && r.trim().toUpperCase() !== room) {
        location.href = location.pathname + '?room=' + r.trim().toUpperCase();
      }
    };
  }

  document.addEventListener('DOMContentLoaded', init);
})();
