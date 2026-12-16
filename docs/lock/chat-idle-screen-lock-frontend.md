# 聊天空闲锁屏 — 前端对接与 UI 设计

版本：V1.0  
日期：2026-12-15  

关联：

- 产品语义：[chat-idle-screen-lock-proposal.md](./chat-idle-screen-lock-proposal.md)
- 后端契约：[chat-idle-screen-lock-backend.md](./chat-idle-screen-lock-backend.md)
- 聊天鉴权 / Socket：[chat-timeline-frontend-integration.md](./chat-timeline-frontend-integration.md) §2、§12.3

---

## 1. 功能概览

| 项 | 说明 |
| --- | --- |
| 目标 | 短暂离席后遮挡聊天内容；**只有后端校验 2 位 PIN 成功**才能恢复 |
| 权威方 | 服务端 `screenLock` 状态 + HTTP 403；前端 Pad 仅展示与收集输入 |
| 未设 PIN | `screenLock.enabled === false`，**不锁屏**、不拦截业务 API |
| 空闲期限 | 默认 30s，以 `GET /auth/session` 的 `screenLock.idleSeconds`、`deadlineAt` 为准 |
| 多标签 | 同浏览器共享 `deviceSessionId`（JWT 内），应 `BroadcastChannel` 同步遮挡（辅助 WS） |

```text
登录 → GET session（含 screenLock）
         │
    enabled=false ──► 正常聊天；设置里引导「设置屏锁 PIN」
         │
    enabled=true & ACTIVE ──► 加载业务 + 本地倒计时 + 交互上报 activity
         │
    到期 / session.locked / SESSION_LOCKED ──► 清缓存 + 全屏 KeyPad
         │
    POST screen-unlock 成功 ──► RESTORING：重拉数据 + 重连 WS join
```

---

## 2. 数据模型（TypeScript 建议）

```ts
export type ScreenLockStatus = 'ACTIVE' | 'LOCKED';

export type ScreenLockDisabledReason =
  | 'PIN_NOT_CONFIGURED'
  | 'FEATURE_DISABLED'
  | null;

export interface ScreenLockState {
  enabled: boolean;
  pinConfigured: boolean;
  disabledReason: ScreenLockDisabledReason;
  status: ScreenLockStatus;
  version: number;
  idleSeconds: number;
  serverNow: string;       // ISO UTC
  deadlineAt: string | null;
  lockedAt: string | null;
  reason: 'idle' | 'manual' | 'state_missing' | 'pin_changed' | null;
  retryAfterSeconds: number;
}

/** GET /auth/session 的 data.screenLock */
```

**前端自有状态（建议）**：

| 状态 | 含义 |
| --- | --- |
| `UNKNOWN` | 启动 / 刷新后尚未拿到 session |
| `ACTIVE` / `LOCKED` | 与后端 `screenLock.status` 对齐 |
| `RESTORING` | 解锁成功，正在重拉列表与会话 |

维护：

- `screenLockVersion`：忽略 `version` 更小的 WS / 迟到 HTTP
- `requestGeneration`：锁定后递增；旧代次 API 响应禁止写入 UI

---

## 3. HTTP API

信封与错误码见 [chat-timeline-frontend-integration.md](./chat-timeline-frontend-integration.md) §1。

Base：`/api/v1`，Header：`Authorization: Bearer <CHAT_ACCESS_TOKEN>`。

| 方法 | 路径 | 续期 | LOCKED 可调 |
| --- | --- | --- | --- |
| GET | `/auth/session` | 否 | 是 |
| POST | `/auth/activity` | 是（仅 ACTIVE） | 否 → `SESSION_LOCKED` |
| POST | `/auth/screen-unlock` | 解锁后重置期限 | 是 |
| POST | `/auth/screen-lock` | 否 | 是 |
| POST | `/auth/screen-pin` | 否 | 是 |
| POST | `/auth/refresh` | 否 | 是 |

### 3.1 `GET /auth/session`

在原有 `userId` / `expiresAt` 等字段上增加 `screenLock`（完整 `ScreenLockState`）。

**不续期**；启动、重连、`visibilitychange` 恢复时都应调用（恢复时**先遮挡**再请求，避免闪内容）。

### 3.2 `POST /auth/activity`

无 body。服务端从 JWT 识别设备会话。

- 成功：`{ data: { screenLock: { ... } } }`（或 envelope 顶层 `screenLock`，与业务响应一致时读取顶层）
- LOCKED：`403 SESSION_LOCKED`

**节流**：用户有真实交互时上报，建议 **最多每 5 秒 1 次**；**不要**定时心跳。默认**不计**纯 `mousemove`。页面 `hidden` 时不报。

**不算 activity**：轮询 timeline、album 列表、WS ping、收到他人消息。

### 3.3 `POST /auth/screen-unlock`

```json
{ "pin": "07" }
```

- `pin` 必须为 **两位字符串**（含前导零 `"07"`，不是数字 `7`）
- 成功：`data.screenLock`，`status: "ACTIVE"`
- 错误：`INVALID_PIN_FORMAT` / `UNLOCK_PIN_INVALID` / `UNLOCK_RATE_LIMITED`（看 `details.retryAfterSeconds` 或 `screenLock.retryAfterSeconds`）

### 3.4 `POST /auth/screen-lock`

手动锁屏（设置页或顶栏入口）。未配置 PIN → `SCREEN_PIN_NOT_CONFIGURED`。

### 3.5 `POST /auth/screen-pin`（设置 / 修改 PIN）

```json
{
  "password": "<账号登录密码>",
  "pin": "07"
}
```

| 场景 | 后端行为 | 前端提示 |
| --- | --- | --- |
| 首次设置 | 全设备进入 ACTIVE，开始 idle | 「屏锁已开启」 |
| 修改 PIN | 全设备强制 LOCKED + `session.locked` | 当前设备立即 Pad；需新 PIN 解锁 |

密码错误 → `401 INVALID_CREDENTIALS`。

### 3.6 业务 API

- LOCKED / 到期：`403 SESSION_LOCKED` → 进入 Pad（与 WS 互补）
- 部分写接口成功响应带 envelope `screenLock`（如发消息），用于同步 `deadlineAt`

---

## 4. WebSocket

监听现有 `chat.event`，新增：

| type | conversationId | 处理 |
| --- | --- | --- |
| `session.locked` | `null` | 立即 LOCKED + Pad + 清缓存 |
| `session.unlocked` | `null` | 若 `version` 更新 → RESTORING |

`session` 载荷示例：

```json
{
  "eventId": "...",
  "type": "session.locked",
  "conversationId": null,
  "session": {
    "deviceSessionId": "...",
    "status": "LOCKED",
    "version": 22,
    "reason": "idle",
    "serverNow": "...",
    "lockedAt": "...",
    "deadlineAt": "...",
    "idleSeconds": 30
  }
}
```

锁定后：暂停处理 `message.*` / `timeline.updated` 等业务载荷（即便迟到也要丢弃）；解锁后重新 `conversation.join`。

---

## 5. 全局 `ScreenLockProvider`（建议）

职责：

1. 启动 / 可见性 / WS 驱动刷新 `screenLock`
2. 根据 `serverNow` + `deadlineAt` 用 **单调时钟**算本地剩余时间（到期可先遮挡，再以 session 为准）
3. 暴露 `lockReason`、`enterPad()`、`isOverlayVisible`
4. 锁定：清 React Query / 列表状态、取消 in-flight、清 object URL、改 `document.title`
5. 同浏览器：`BroadcastChannel('chat-screen-lock')` 广播 `locked` / `unlocked`

HTTP 客户端：对聊天 API 统一拦截 `SESSION_LOCKED` → `enterPad()`；`SCREEN_LOCK_UNAVAILABLE` → 全屏「暂时不可用」+ 重试 session。

---

## 6. KeyPad 组件设计（锁屏专用）

### 6.1 使用场景

- 仅 **全屏锁屏层** 使用（`enabled && status === LOCKED` 或本地倒计时已到且 session 未否认）
- **设置页**复用同一套按键布局，但标题 / 确认流程不同（见 §7）

### 6.2 布局（推荐）

```text
┌─────────────────────────────────────┐
│  屏锁已开启                          │  ← 标题，无敏感文案
│  请输入 2 位数字                     │
│                                     │
│         ●  ●                        │  ← 两位占位圆点（不显示明文数字）
│         _  _                        │
│                                     │
│    ┌───┐ ┌───┐ ┌───┐               │
│    │ 1 │ │ 2 │ │ 3 │               │
│    └───┘ └───┘ └───┘               │
│    ┌───┐ ┌───┐ ┌───┐               │
│    │ 4 │ │ 5 │ │ 6 │               │
│    └───┘ └───┘ └───┘               │
│    ┌───┐ ┌───┐ ┌───┐               │
│    │ 7 │ │ 8 │ │ 9 │               │
│    └───┘ └───┘ └───┘               │
│    ┌───┐ ┌───┐ ┌───┐               │
│    │   │ │ 0 │ │ ⌫ │               │  ← 左格可留空或「取消」
│    └───┘ └───┘ └───┘               │
│                                     │
│  [ 退出登录 ]                        │  ← 必须提供，不可困在 Pad
└─────────────────────────────────────┘
```

- 数字键：**最小 44×44px** 触达区域（移动端）
- 3×4 网格，右下角 **退格**（⌫），左下角留空或禁用
- 支持键盘：`0-9`、退格；**禁止** Esc 关闭层

### 6.3 交互

| 规则 | 说明 |
| --- | --- |
| 输入长度 | 最多 2 位；满 2 位 **自动** `POST screen-unlock` |
| 显示 | **圆点掩码**，永不展示明文 PIN |
| 提交中 | 全 Pad `disabled` + loading，防重复提交 |
| 错误 | 清空缓冲、短提示「PIN 错误」、可选 `navigator.vibrate(50)` |
| 冷却 | 显示 `retryAfterSeconds` 倒计时，禁用数字键 |
| 成功 | 父级切 `RESTORING`，Pad 保持直到数据就绪 |

**禁止**：本地比对 PIN、把 PIN 写入 env / localStorage / 日志。

### 6.4 无障碍

- 每个键：`aria-label="数字 7"` / `aria-label="删除"`
- 错误：`role="alert"` 播报
- 焦点陷阱在 Pad 内；解锁前不聚焦下层聊天

### 6.5 组件 API（建议）

```ts
type KeyPadMode = 'unlock' | 'setup' | 'confirm';

interface ScreenLockKeyPadProps {
  mode: KeyPadMode;
  title: string;
  subtitle?: string;
  disabled?: boolean;
  cooldownSeconds?: number;
  errorMessage?: string | null;
  onDigitsComplete: (pin: string) => void | Promise<void>;
  onBackspace?: () => void;
  footer?: React.ReactNode; // 如「退出登录」
}
```

- `unlock`：满 2 位 → 调 `screen-unlock`
- `setup` / `confirm`：设置流程由父组件收集两步（见 §7）

---

## 7. 设置页 — 屏锁 PIN

**入口建议**：聊天 **设置 / 账号与安全** → 「屏锁 PIN」分组。

### 7.1 状态展示

| `session.screenLock` | UI |
| --- | --- |
| `!pinConfigured` / `disabledReason: PIN_NOT_CONFIGURED` | 说明 + 按钮「设置屏锁 PIN」 |
| `pinConfigured && enabled` | 「已开启 · 空闲 N 秒后锁定」+「修改 PIN」+「立即锁屏」 |
| `FEATURE_DISABLED`（仅 `CHAT_SCREEN_LOCK_ENABLED=false` 或聊天未启用） | 隐藏整块或灰显「功能未开放」 |

### 7.2 首次设置（两步确认）

```mermaid
flowchart LR
  A[设置屏锁PIN] --> B[验证账号密码]
  B --> C[KeyPad 输入新PIN]
  C --> D[KeyPad 再次确认]
  D --> E[POST screen-pin]
  E --> F[toast 已开启]
```

1. **步骤 0**：密码框（`type=password`）— 提交时与 PIN 一并送 `POST /auth/screen-pin`；若希望先只验密码，仍可在一步表单完成。
2. **步骤 1**：`KeyPad mode=setup`，标题「请输入 2 位屏锁 PIN」
3. **步骤 2**：`KeyPad mode=confirm`，标题「请再次输入以确认」— 两次不一致则本地提示重来，**不请求 API**
4. **提交**：`{ password, pin }` — 仅此一次 HTTP
5. 成功后更新本地 `screenLock`（可再 `GET session`）

文案提示：PIN 仅用于短暂离席遮挡，**不是**登录密码；请勿与银行卡密码相同。

### 7.3 修改 PIN

1. 密码 + 新 PIN 两步确认（同首次）
2. 调用同一 `POST /auth/screen-pin`
3. **预期**：其他设备 / 标签会 WS 锁屏；**当前页**应立刻进入 Pad，用 **新 PIN** 解锁

### 7.4 立即锁屏

- 按钮「立即锁屏」→ 可选本地先遮挡 → `POST /auth/screen-lock` → 失败也保持遮挡，session 轮询校准

### 7.5 设置页表单草图

```text
屏锁 PIN
────────────────────────────────
空闲 30 秒无操作后将锁定聊天界面
（以服务端 idleSeconds 为准）

状态：未设置 | 已开启

[ 设置屏锁 PIN ]     // pinConfigured=false

// 已开启时：
[ 修改 PIN ]
[ 立即锁屏 ]

说明：解锁需输入 2 位数字，连续错误 5 次将等待 60 秒。
```

---

## 8. 本地倒计时与 activity

```ts
// 收到 screenLock 后
const skewMs = Date.parse(screenLock.serverNow) - Date.now();
const deadlineMs = screenLock.deadlineAt
  ? Date.parse(screenLock.deadlineAt)
  : null;

// 单调钟：performance.now() 锚点 + deadline
```

- 用户点击、键盘输入、滚动结束等 → 节流调用 `POST /auth/activity`
- 收到响应或 envelope 中的 `screenLock` 后 **重置**本地 deadline，不要本地盲目 +30s

---

## 9. 错误码与 UI

| code | HTTP | UI |
| --- | --- | --- |
| `SESSION_LOCKED` | 403 | Pad |
| `UNLOCK_PIN_INVALID` | 403 | Pad 内错误 |
| `UNLOCK_RATE_LIMITED` | 429 | Pad 内倒计时 |
| `INVALID_PIN_FORMAT` | 400 | 设置页表单提示 |
| `SCREEN_PIN_NOT_CONFIGURED` | 400 | 引导去设置 |
| `SCREEN_LOCK_UNAVAILABLE` | 503 | 遮挡 + 重试 |
| `INVALID_CREDENTIALS` | 401 | 设置页密码错误 |

---

## 10. 联调检查清单

- [ ] 未设 PIN：不弹 Pad，业务正常；设置完成后 `enabled=true`
- [ ] 30s 无 activity / 无发消息：Pad 出现，列表内容不可见
- [ ] 仅轮询 timeline：仍会锁
- [ ] 解锁 `07` 与 `7`：必须传 `"07"`
- [ ] 改 PIN 后旧 PIN 失败、全标签 Pad
- [ ] 删除 DOM 遮罩：API 仍 `SESSION_LOCKED`
- [ ] 解锁后 RESTORING 重拉会话与 `conversation.join`
- [ ] Pad 上「退出登录」可跳出

---

## 11. 与现有页面关系

| 页面 | 改动要点 |
| --- | --- |
| 聊天壳层 | 挂载 `ScreenLockProvider` + 全屏 Pad |
| 设置 | §7 屏锁 PIN 分组 |
| HTTP/SDK | 解析 `screenLock`、拦截 `SESSION_LOCKED` |
| Socket | 处理 `session.locked` / `session.unlocked` |

实现完成后可在 [chat-timeline-frontend-integration.md](./chat-timeline-frontend-integration.md) §2.2 的 session 示例中补上 `screenLock` 字段说明（可选）。