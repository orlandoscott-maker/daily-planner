# 每日计划 Daily Planner

每日计划清单 + 倒计时 + 多人实时协作 Web 应用。原生 HTML/CSS/JS，零框架。

## 功能

- **📋 计划**：按日期组织任务，‹昨天/今天/明天› 快速导航；任务支持 ★/★★/★★★ 星级、可选时间点、自定义标签；完成进度条、状态/标签筛选、行内编辑
- **🗓 日程**：日（时间轴）/ 周（7 天网格）/ 年（12 月热力格）三视图
- **📊 统计**：近 7 天 / 近 4 周完成率柱状图、星级分布、标签分布、连续打卡天数
- **⏳ 倒计时**：多个事件，天/时/分/秒每秒实时刷新，临期变红提示
- **👥 多人协作**：房间机制（`?room=XXXX`），同房间 WebSocket 实时同步；成员在线列表、昵称、操作提示；房主邀请制（邀请码/邀请链接）

## 两种运行形态

### 1. 本地版（纯 Node，`server.js`）

```bash
npm install        # 依赖 ws
npm start          # 或 node server.js，默认端口 8787
```

打开 http://localhost:8787 即可使用。房间状态持久化在 `data/room-<id>.json`。

### 2. 云端版（CloudBase + PostgreSQL）

`public/app.js` 走 CloudBase Web SDK + 云函数 `cloudfunctions/roomApi`（建房 / 加入 / 重置邀请码），数据存 PG 的 `rooms` / `members` 表。云函数需要的环境变量：

| 变量 | 说明 |
| --- | --- |
| `CLOUDBASE_API_KEY` | PG REST API Key（service_role，绕过 RLS 的管理员权限） |
| `PG_REST_BASE` | PG REST API 基础地址 |

前端使用 CloudBase **匿名可发布密钥**（scope=anonymous，仅匿名登录，无管理权限），配合 RLS 控制数据访问。

## 目录结构

```
每日计划/
├── server.js                  # 本地版：静态服务 + WebSocket 房间同步
├── package.json
├── public/                    # 前端（index.html / style.css / app.js 源码 / bundle.js 构建产物）
├── cloudfunctions/roomApi/    # CloudBase 云函数（鉴权 + 建房/加入/重置码）
└── data/                      # 本地版房间持久化（示例：room-DEMO.json）
```

## 技术栈

原生 HTML/CSS/JS · Node.js `http` 静态服务 · `ws` WebSocket · CloudBase（Web SDK + 云函数 + PostgreSQL）
