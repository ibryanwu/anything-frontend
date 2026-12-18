# 聊天空闲锁屏 — 前端变更对接（V1.1）

版本：V1.1  
日期：2026-12-18  

本文只写 **相对 V1.0 必须改的前端行为**。完整 KeyPad / 设置 PIN / WS 协议仍以：

- [chat-idle-screen-lock-frontend.md](./chat-idle-screen-lock-frontend.md)（全文，已按 V1.1 改期限与列表例外）
- [chat-idle-screen-lock-backend.md](./chat-idle-screen-lock-backend.md)

为准。字段形状没有变：继续读 `GET /auth/session` 的 `data.screenLock`。

---

## 1. 变更摘要

| 项 | V1.0 | V1.1 |
| --- | --- | --- |
| 空闲期限 | 默认 30 秒 | 默认 **180 秒（3 分钟）** |
| 锁定后会话列表 | `GET /conversations` 也 `403 SESSION_LOCKED`，前端应清掉列表并全屏 Pad | **列表可继续拉取、可停留** |
| 从列表进入会话 | 与其它业务 API 一样，锁定即 403 | **必须先验证屏锁**；未解锁时详情/消息/join 仍拒绝 |
| 权威字段 | `screenLock.idleSeconds` / `deadlineAt` | **不变**，只是默认值从 30 变成 180 |

前端 **不要写死 30 或 180**。倒计时一律用服务端下发的 `idleSeconds`、`serverNow`、`deadlineAt`。

---

## 2. 必须改的 UI / 路由

### 2.1 列表页可以在 LOCKED 下打开

锁屏后（idle / 手动 / `session.locked`）：

1. **清掉会话内容缓存**：timeline、消息、相册、表情、搜索、置顶、成员详情、object URL。
2. **不要清掉会话列表**（标题、`conversationType`、时间、近 30 天条数）。列表不含消息正文。
3. **不要对整页盖死全屏 Pad 导致列表不可见。** 锁定后应能回到 / 留在对话列表。
4. 列表上可保留轻量提示（例如顶栏「已锁定，进入会话需输入 PIN」），不要在列表里渲染任何消息预览。当前 `GET /conversations` 本身也不返回 last message 正文。

`GET /api/v1/conversations` 在 LOCKED 时现在返回 **200**，不再 `SESSION_LOCKED`。

### 2.2 从列表进入会话：先验证屏锁

点击某一会话时，按这个顺序：

```text
点击会话
  │
  ├─ screenLock.enabled === false ──► 直接进入（未设 PIN 或功能关闭）
  │
  ├─ status === LOCKED
  │     或本地倒计时已到
  │     ──► 先出 KeyPad，不要请求会话详情 / 消息 / conversation.join
  │           │
  │           └─ POST /auth/screen-unlock 成功
  │                 ──► RESTORING：再拉 GET /conversations/:id、消息、join
  │
  └─ status === ACTIVE ──► 正常进入
```

即使前端漏拦，后端仍会挡住内容接口：

| 调用 | LOCKED 时 |
| --- | --- |
| `GET /conversations` | 200，列表可展示 |
| `GET /conversations/:id` | `403 SESSION_LOCKED` |
| `GET /conversations/:id/messages` 及 timeline / album / search / comments 等 | `403 SESSION_LOCKED` |
| WS `conversation.join` | 失败（`Session locked`） |
| `POST /conversations` 创建会话 | `403 SESSION_LOCKED`（创建属于进入/写操作，需先解锁） |

收到业务接口 `SESSION_LOCKED` 时：停在列表或退出当前会话，弹出 KeyPad；**不要**把 403 当成会话不存在。

### 2.3 会话内到期

人在会话里、3 分钟无有效 activity：

1. 立刻遮挡 / 退出会话内容（与 V1.0 相同：防闪内容）。
2. 可以导航回对话列表。
3. 再次点进同一会话，必须重新走 §2.2 的 PIN。

`session.locked` 到达后：leave 当前 `conversation.join`，不要继续处理迟到的 `message.*` / `timeline.updated`。

### 2.4 列表上的 activity

- **ACTIVE**：列表点击、滚动结束仍可节流 `POST /auth/activity`，续的是新的 180 秒期限。
- **LOCKED**：不要发 activity；该接口会 `403 SESSION_LOCKED`。浏览列表 **不能** 解锁，也不能延长已锁定状态。
- `GET /conversations`、轮询 session、WS ping **都不** 算 activity。

---

## 3. 倒计时：按 180 秒重算

V1.0 文案、设置页、本地兜底若写了「30 秒」，全部改掉：

```text
空闲 3 分钟无操作后将锁定聊天界面
（以服务端 idleSeconds 为准）
```

```ts
// 错误：本地 +30s / +180s
// 正确：用服务端 deadlineAt
const deadlineMs = screenLock.deadlineAt
  ? Date.parse(screenLock.deadlineAt)
  : null;
```

WS `session.locked` / `session.unlocked` 载荷里的 `idleSeconds` 也会变成 `180`（若未改环境变量）。前端应用事件或下一次 `GET /auth/session` 覆盖本地配置。

部署后若环境里仍显式配置了 `CHAT_IDLE_LOCK_SECONDS=30`，session 会继续返回 30。以接口值为准。

---

## 4. 未改的部分（不要误改）

- PIN 仍是两位字符串，例如 `"07"`。
- 解锁 / 设 PIN / 手动锁屏 / refresh / session 路径不变。
- 未设 PIN：`enabled === false`，列表和会话都不拦截。
- 错误 PIN、冷却、改 PIN 全设备锁定：逻辑不变。
- 解锁成功后仍要 RESTORING：重拉当前会话、重连 `conversation.join`。
- Pad 上保留「退出登录」。

---

## 5. HTTP 放行（LOCKED 仍可调）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/auth/session` | 查状态，不续期 |
| POST | `/auth/refresh` | 续 JWT，不解锁 |
| POST | `/auth/screen-unlock` | PIN 解锁 |
| POST | `/auth/screen-lock` | 手动锁屏 |
| POST | `/auth/screen-pin` | 设置 / 修改 PIN |
| GET | `/conversations` | **V1.1 新增**：会话列表 |

其余聊天业务 API 在 LOCKED 时继续 `403 SESSION_LOCKED`。

---

## 6. 联调检查清单

- [ ] session / WS 的 `idleSeconds` 为 **180**（未覆盖环境变量时）
- [ ] 设置页文案不再写「30 秒」
- [ ] 3 分钟无操作后锁定；仅轮询 timeline 仍会锁
- [ ] 锁定后仍能打开对话列表，能看到标题，看不到消息正文
- [ ] 锁定后点进会话先出 KeyPad，Network 里此时 **没有** `GET /conversations/:id` 或 messages
- [ ] 未解锁时若强行请求 `GET /conversations/:id`，得到 `SESSION_LOCKED` 并弹出 Pad
- [ ] PIN 正确后才进入会话并 `conversation.join`
- [ ] 锁定期间浏览列表不会解锁
- [ ] 未设 PIN：点进会话不弹 Pad
- [ ] 删除前端遮罩：会话详情 / 消息 API 仍 403；列表仍 200

---

## 7. 建议改动的前端模块

| 模块 | 改动 |
| --- | --- |
| `ScreenLockProvider` | LOCKED 时允许列表路由；拦截「进入会话」 |
| 对话列表页 | 锁定可渲染；点击先检查 `screenLock.status` |
| 会话页 | 进入前确认 ACTIVE；锁定后清内容并退回列表或盖 Pad |
| HTTP 拦截器 | `GET /conversations` 的 200 不要当解锁；其它 `SESSION_LOCKED` 仍进 Pad |
| 倒计时 / 文案 | 使用 `idleSeconds`，默认按 180 展示 |
| 本地缓存 | 锁定只清会话内容，保留列表元数据 |
