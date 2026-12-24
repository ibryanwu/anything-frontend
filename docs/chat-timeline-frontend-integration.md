# 聊天 Timeline 前端对接文档

版本：V1.2  
日期：2026-12-02  
适用：聊天记录批次导入、预览审核、Timeline、标注与评论、**双人实时对聊与 message-sync**  
机器可读契约：`openapi/chat.openapi.json`（可用 `yarn chat:openapi` 重新导出）

**阅读指引**：§3–§11 以导入 + Timeline 为主（V1）；§12 为 **双人实时对聊**（V1.1），与历史浏览 API **并存**，不要混用补洞策略。

**会话顶栏粘贴导入 UI**（发言人自动匹配 User）：见专用文档 [chat-conversation-import-frontend.md](./chat-conversation-import-frontend.md)（V1.2）。

---

## 1. 快速约定

| 项 | 约定 |
|---|---|
| Base path | `/api/v1` |
| 字段风格 | JSON camelCase |
| 鉴权 | `Authorization: Bearer <CHAT_ACCESS_TOKEN>` |
| Content-Type | `application/json`（文件上传除外，见导入流程） |
| CORS 相关头 | 请求可带 `Idempotency-Key`、`X-Request-Id`；响应会回传 `X-Request-Id` |

### 1.1 响应信封（与旧业务接口不同）

成功：

```json
{
  "data": {},
  "requestId": "uuid-or-client-supplied"
}
```

分页成功：

```json
{
  "data": {
    "items": [],
    "pageInfo": {}
  },
  "requestId": "..."
}
```

失败：

```json
{
  "error": {
    "code": "TOKEN_EXPIRED",
    "message": "human readable",
    "details": {}
  },
  "requestId": "..."
}
```

注意：

- **不要**按旧接口 `{ code, data, msg }` 解析 `/api/v1/*`。
- 业务成败看 **HTTP status + `error.code`**。
- 可主动传 `X-Request-Id`；不传时服务端生成。联调问题时请带回这个值。

### 1.2 HTTP 状态码习惯

| HTTP | 场景 |
|---|---|
| 200 | 查询 / 修改成功 |
| 201 | 创建成功 |
| 202 | 异步受理（如 confirm） |
| 400 | 参数校验失败 `VALIDATION_FAILED` |
| 401 | 未登录 / Token 无效或过期 |
| 403 | 无权限 |
| 404 | 资源不存在（或不属于当前用户） |
| 409 | 幂等冲突 / revision 冲突 / 状态冲突 |
| 413 | 体积超限 |
| 422 | 业务待修正（如未映射发言人） |
| 429 | 限流 |
| 503 | 聊天模块暂不可用 `CHAT_UNAVAILABLE` |

---

## 2. 鉴权（严格 1 小时）

聊天接口使用**专用** `CHAT_ACCESS_TOKEN`，与现有业务 `ACCESS_TOKEN` **不能互换**。

### 2.1 登录

`POST /api/v1/auth/login`

```json
{
  "email": "admin@example.com",
  "password": "123456"
}
```

成功 `200`：

```json
{
  "data": {
    "accessToken": "<jwt>",
    "tokenType": "Bearer",
    "issuedAt": "2026-12-02T06:00:00Z",
    "expiresAt": "2026-12-02T07:00:00Z",
    "expiresIn": 3600
  },
  "requestId": "..."
}
```

前端要求：

1. 仅把该 token 用于 `/api/v1/*`。
2. **无 refresh / 无滑动续期**。到期后所有聊天接口立即 `401 TOKEN_EXPIRED`，需重新登录。
3. 建议在 `expiresAt` 前 30–60 秒提示用户重新登录；不要依赖后端静默续期。
4. 不要把 token 放进 URL query；预签名上传/下载 URL 已由后端单独签发。

### 2.2 Session 与续期

`GET /api/v1/auth/session` — 查询当前聊天 JWT 剩余有效期（不延长 `exp`）。**V1.3+** 同时返回空闲锁屏状态 `screenLock`（不续期 idle 期限）。UI（KeyPad、设置 PIN）见 **[chat-idle-screen-lock-frontend.md](./chat-idle-screen-lock-frontend.md)**；V1.1 变更见 **[chat-idle-screen-lock-frontend-changelog-v1.1.md](./chat-idle-screen-lock-frontend-changelog-v1.1.md)**。

`POST /api/v1/auth/refresh` — **续期**：须携带**尚未过期**的聊天 Bearer；响应与登录相同（新 `accessToken` / `expiresAt`）。前端应写入 `chat_access_token` Cookie 并刷新 Socket.IO 连接。

```json
{
  "data": {
    "userId": "<uuid>",
    "issuedAt": "...",
    "expiresAt": "...",
    "remainingSeconds": 1200,
    "serverTime": "...",
    "screenLock": {
      "enabled": true,
      "pinConfigured": true,
      "disabledReason": null,
      "status": "ACTIVE",
      "version": 3,
      "idleSeconds": 90,
      "serverNow": "...",
      "deadlineAt": "...",
      "lockedAt": null,
      "reason": null,
      "retryAfterSeconds": 0
    }
  },
  "requestId": "..."
}
```

### 2.2.1 头像上传（聊天 API）

`POST /api/v1/auth/avatar`，`multipart/form-data`，字段 `file`（图片）。返回 `avatarKey`、`avatarUrl`（CDN 拼好的展示 URL），以及 `user`（`id`、`firstName`、`lastName`、`displayName`、`givenName`、`email`、`avatarKey`、`avatarUrl`）。**无单独的 GET 当前用户资料**；上传成功后应以该 `user` 对象更新本地状态，并 `invalidate` 当前会话 timeline / conversation。

**持久化**：库内存 **S3 对象键**（如 `images/xxxx.jpg`），不是永久 HTTPS 链接：

| 表 / 字段 | 内容 |
|---|---|
| `users.avatar` | 上传后的 S3 key |
| `chat_participants.avatar_url` | 同上（上传后按 `user_id` 同步该用户已绑定的所有 participant 行） |

**API 出参**：时间线 `sender.avatarUrl`、会话 `participants[].avatarUrl`、上传头像响应中的 `avatarUrl` 均为 **可直接用于 `<img>` / Avatar 的绝对 URL**（优先 `ASSETS_CDN_URL` + key；未配 CDN 时对该 key 发短时 **S3 预签名 URL**）。前端 **不必** 再拼 CDN。

**库内**仍为对象键；无头像时 UI 用 `givenName` / `displayName` 首字占位。

### 2.2.2 消息图片与有序 segments

1. `POST /api/v1/conversations/:id/message-images` — 支持单张或多张上传（`multipart/form-data`，字段名 `files` 或兼容 `file`，单次最多 9 张，单张最大 **10MB**），返回 `items: [{ objectKey, assetUrl, mimeType }]`（单张上传时顶层同时兼容返回 `objectKey`、`assetUrl`、`mimeType`）。  
2. `POST .../messages` — 两种**互斥**写法（不可与 `giftCode` 混用）：

**旧版（兼容）**：可选 `body` + 可选 `imageKeys: string[]`（最多 9 张）；至少一项非空。服务端组段顺序为：**先全部文字/表情 segment，再按 `imageKeys` 顺序追加图片**。

**新版（图文交错）**：仅传 `segments`，按数组顺序渲染。每项为：

```json
{ "type": "text", "text": "这几张照片你看看" }
```

或

```json
{ "type": "image", "assetKey": "<message-images 返回的 objectKey>" }
```

- **勿**同时提交 `segments` 与非空 `body` / 非空 `imageKeys`（`400 VALIDATION_FAILED`）。
- 图片须先上传且 `assetKey` 属于当前会话媒体前缀；发送时校验对象存在。
- 响应与 `message-sync`、Timeline、`message.created` WebSocket 均返回同一套 **已签名** `segments`（图片为 `assetUrl`，不是 `assetKey`）；顺序与请求 `segments` 一致（文字段仍可能拆出 `type:"emoji"`）。
- 无 `width`/`height` 字段；气泡与多图布局由前端实现。

交错示例：

```json
{
  "segments": [
    { "type": "text", "text": "这几张照片你看看" },
    { "type": "image", "assetKey": "assets/chat/…/media/uuid.jpg" },
    { "type": "text", "text": "这张效果更好" }
  ],
  "clientMessageId": "client-uuid"
}
```

### 2.3 登录历史

`GET /api/v1/auth/login-history?limit=20&cursor=...`

### 2.4 常见鉴权错误

| code | 含义 | 前端建议 |
|---|---|---|
| `TOKEN_MISSING` | 未带 Bearer | 跳转登录 |
| `TOKEN_EXPIRED` | 已到期 | 无法续期；清理本地 token，重新登录 |
| `TOKEN_INVALID` | 签名/类型/声明非法 | 同过期处理 |
| `USER_DISABLED` | 账号停用 | 提示并退出 |
| `FORBIDDEN` | 无 `api.chat.use`（SUPER 除外） | 提示无权限 |
| `INVALID_CREDENTIALS` | 账号或密码错误 | 表单错误提示 |
| `LOGIN_RATE_LIMITED` | 登录失败过多 | 稍后重试 |
| `CHAT_UNAVAILABLE` | 聊天服务未就绪 / DB 异常 | 展示“聊天功能暂不可用”，勿拖垮其它页面 |

---

## 3. 推荐产品流程

### 3.1 单人导入（V1）

```text
登录
  → 创建/选择会话（必须先定 sourceTimezone）
  → 配置参与者 + selfParticipantId（单人场景气泡左右）
  → 配置发言人别名（AA/BB → participant）
  → 创建导入批次（FILE 或 TEXT/PASTE）
  →（FILE）拿 upload-url → PUT 直传 S3 → upload-complete
  → 轮询 batch 状态直到 READY_FOR_REVIEW / FAILED
  → 拉 preview，做 review（映射、修正、排重决策）
  → confirm（202）→ 轮询直到 COMMITTED
  → Timeline / Search / 标注 / 评论
```

### 3.2 双人实时 + 历史（V1.1）

```text
登录（双方各持独立 CHAT token）
  → OWNER 创建会话、参与者、别名（可与导入共用）
  → OWNER 邀请 MEMBER（POST /members）
  → 双方 PATCH /members/me 绑定各自 participantId（发 LIVE 前必填）
  →（可选）会话成员走导入流程写入 IMPORT 消息
  → 双方：Socket.IO 连接 → conversation.join
  → message-sync 按 afterSeq 对齐 → 监听 chat.event
  → POST /messages 发 LIVE；离线/丢包用 message-sync 补洞
  → 历史区仍用 GET /messages + cursor；实时窗用 sync + WS
```

---

## 4. 会话与参与者

### 4.1 创建会话

`POST /api/v1/conversations`

```json
{
  "title": "AA 与 BB",
  "sourceTimezone": "Asia/Shanghai",
  "sourcePlatform": "wechat",
  "conversationType": "chat",
  "bootstrapAllUsers": true
}
```

`conversationType` 可选，取值 `chat`（默认）或 `post`，供前端区分展示；创建后不可修改。列表与详情响应都会带上该字段。

`sortOrder` 可选，非负整数，默认 `0`，决定会话列表顺序（小的在前）。

`bootstrapAllUsers` 默认为 `true`：创建时为每个 **isActive** 的 app 用户插入 `chat_participants`（显示名取姓名或邮箱），写入 `chat_conversation_members`（创建者为 `OWNER`，其余为 `MEMBER`），并 **自动绑定** `participant_id`，无需再 `PATCH /members/me`。设为 `false` 时仅创建者以 OWNER 加入（导入/双人会话等场景）。

`sourceTimezone` 必填，使用合法 IANA 时区。会话一旦有正式消息后，时区会被锁定，不能直接改。

### 4.2 其它会话接口

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/conversations` | **我加入的**会话列表（membership，非仅创建者）；按 `sortOrder` 升序返回；每项含 `sortOrder`、`conversationType`、`recentMonthMessageCount`、`unreadCount`、`lastMessage`（最新一条消息摘要，见 [chat-message-read-frontend.md](./chat-message-read-frontend.md) §2.1）。**屏锁 LOCKED 时仍可调用**；进入会话须先解锁，见 [chat-idle-screen-lock-frontend-changelog-v1.1.md](./chat-idle-screen-lock-frontend-changelog-v1.1.md) |
| GET | `/conversations/:id` | 详情（参与者等；含 `conversationType`；`selfParticipantId` 为 OWNER 个人偏好，共享模式勿用于 `isSelf`）。LOCKED 时 `403 SESSION_LOCKED` |
| PATCH | `/conversations/:id` | 改标题 / selfParticipantId / `sortOrder`（非负整数）/ 未锁定时改时区（OWNER；不可改 `conversationType`） |
| DELETE | `/conversations/:id` | 删除整个会话（OWNER；**message_count=0** 才可删；否则 `422 INVALID_STATE`） |
| POST | `/conversations/:id/participants` | 创建参与者 `{ displayName, avatarUrl? }`（OWNER） |
| PATCH | `/conversations/:id/participants/:participantId` | 改显示名/头像（OWNER） |
| GET/POST | `/conversations/:id/participant-aliases` | 别名列表 / 创建（OWNER） |
| PATCH | `/conversations/:id/participant-aliases/:aliasId` | 改别名或停用（OWNER） |

### 4.3 成员（V1.1 共享会话）

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/conversations/:id/members` | OWNER 邀请：`{ "userId": "..." }` 或 `{ "email": "..." }` |
| GET | `/conversations/:id/members` | 成员列表（任意成员可读） |
| PATCH | `/conversations/:id/members/me` | 绑定本人扮演的参与者：`{ "participantId": "..." }` |
| DELETE | `/conversations/:id/members/:userId` | OWNER 移除 MEMBER（不能移除 OWNER） |

成员条目示例：

```json
{
  "id": "<member-row-uuid>",
  "conversationId": "<conversation-uuid>",
  "userId": "<user-uuid>",
  "role": "OWNER",
  "participantId": "<participant-uuid-or-null>",
  "displayName": "Alice Wang",
  "email": "alice@example.com",
  "chatImportName": "AA",
  "joinedAt": "2026-12-02T06:00:00Z",
  "updatedAt": "2026-12-02T06:00:00Z"
}
```

权限摘要：

| 能力 | OWNER | MEMBER |
|---|---|---|
| 读 Timeline / 搜索 / 标注 / 评论 / sync | ✓ | ✓ |
| 发 LIVE 消息 | ✓（需先 `/members/me` 绑定） | ✓（同上） |
| 导入 / review / confirm | ✓ | ✓ |
| 邀请 / 移除成员、改参与者与别名 | ✓ | ✗ |

同一 `participantId` 同时只能绑定一名成员；冲突 → `409 ALIAS_CONFLICT`。

别名用于把原文里的 `AA`、` BB` 映射到参与者。预览前建议先建好别名，否则会出现未映射问题，需在 review 里 `MAP_SENDER`。

---

## 5. 导入批次

### 5.0 发言人 ↔ User（`chatImportName`，V1.2）

粘贴导入解析时，后端按**当前会话 `conversationId`**，在 **会话成员** 中匹配业务用户字段 **`chatImportName`**（`users.chat_import_name`），与正文发言人行（`senderAliasKey`，与 `sender_time_body_v1` 相同 trim 规则）对应；自动写入 `participant-aliases` 并映射 `participantId`。

| 项 | 说明 |
|---|---|
| 配置 | 业务 `POST /users/update` 等接口维护 `chatImportName`；**单段**如 `AA`，或多段 **英文/中文逗号** 分隔如 `张三,小张,张三老师`（同一用户各段均映射到其人；**不同用户**规范化后不得重复同一名，否则 `SENDER_USER_AMBIGUOUS`） |
| 成员 | 用户须为本会话成员且 `participantId` 非空；`GET /conversations/:id/members` 返回 `chatImportName`、`displayName`、`email` |
| 失败 | 无法匹配时 preview `canConfirm=false`，issue 含 `UNMAPPED_PARTICIPANT` / `SENDER_USER_AMBIGUOUS` / `PARTICIPANT_USER_NOT_BOUND`；修正后 `reparse` |
| UI | 顶栏「导入」按钮与弹窗流程见 [chat-conversation-import-frontend.md](./chat-conversation-import-frontend.md) |

`GET /conversations/:id` 的 `participants[]` 增加 `userId`（成员绑定的业务用户 ID，可空）。

### 5.1 必须带 Idempotency-Key 的写操作

以下请求头必填，值为客户端生成的 UUID（每次“用户意图一次”生成一次；网络重试复用同一值）：

```http
Idempotency-Key: 8f3c2b1a-....
```

| 接口 | 说明 |
|---|---|
| `POST .../import-batches` | 创建批次 |
| `POST .../confirm` | 确认入库 |
| `POST .../conversations/:id/messages` | 发送 LIVE 消息 |
| `POST .../messages/:messageId/comments` | 发评论 |

同 key + 同规范化 body → 返回同一结果；同 key + 不同 body → `409 IDEMPOTENCY_KEY_REUSED`。

### 5.2 创建批次

`POST /api/v1/conversations/:id/import-batches`

**粘贴模式：**

```json
{
  "name": "11月第一批",
  "inputType": "TEXT",
  "parserProfile": "sender_time_body_v1",
  "sourceTimezone": "Asia/Shanghai",
  "text": " AA\n2026年11月28日 11:27\n你到底几点睡的\n BB\n2026年11月28日 11:36\n我也是[抓狂]"
}
```

**文件模式：**

```json
{
  "name": "11月第一批",
  "inputType": "FILE",
  "fileName": "chat.txt",
  "declaredSizeBytes": 10240,
  "sourceTimezone": "Asia/Shanghai"
}
```

说明：

- `sourceTimezone` 省略时继承会话；若显式传入且与会话不同 → 业务冲突。
- 较长文本建议前端生成 UTF-8 TXT，走 FILE + 直传，不要塞超大 JSON body。
- V1 仅接受合法 UTF-8；非法编码会失败，不会静默替换字符。

### 5.3 文件直传（FILE）

1. `POST /api/v1/import-batches/:id/upload-url`  
   拿到短时预签名 `PUT` URL（有效期 ≤ Token 剩余寿命）。
2. 浏览器/客户端 **直接 PUT 文件字节到该 URL**（不要让后端代下任意 URL）。
3. `POST /api/v1/import-batches/:id/upload-complete`  
   服务端下载暂存对象、校验大小/UTF-8/SHA-256，并冻结原文后入队解析。

### 5.4 轮询批次状态

`GET /api/v1/import-batches/:id`

前端变更说明（**2026-12-02**）：见 [chat-import-frontend-changelog-2026-12-02.md](./chat-import-frontend-changelog-2026-12-02.md)。

创建响应字段：始终使用 `data.id`（同字段 `data.batchId`）。若粘贴正文 SHA 与同会话已 `COMMITTED` 批次相同且未传 `forceReimport`，创建返回 **`202` 异步跳过**：

- `reusedExistingBatch: true`，`status: "COMMITTING"`，`pollUrl`
- 后台任务 `REUSE_SKIP` 完成后变为 `COMMITTED`，并写入 `chat_import_logs`
- 轮询详情取 `result.successCount` / `result.failureCount` / `result.skippedDuplicateCount`
- `result.skippedDuplicates[]`：`candidateId`、`sourceSeq`、`senderNameRaw`、`bodyRaw`、`existingMessageId`、`matchType`
- `result.logStatus`：`PENDING` → `SUCCEEDED` / `FAILED`

精确指纹重复在正式 confirm 时自动 link（计入 `skippedDuplicate*`，不新建消息），同样落库导入日志。

关键状态：

| status | 前端动作 |
|---|---|
| `CREATED` | FILE 继续上传；TEXT 一般会很快进入解析 |
| `UPLOADED` / `PARSING` | 继续轮询（建议 1–2s，带退避） |
| `READY_FOR_REVIEW` | 拉 preview，进入审核 |
| `COMMITTING` | confirm 后继续轮询 |
| `COMMITTED` | 可刷新 Timeline |
| `FAILED` | 展示 `publicErrorCode`；若 `retryable` 可调 retry |
| `CANCELLED` | 结束 |

其它：

- `GET /conversations/:id/import-batches`：批次列表
- `GET /import-batches/:id/source`：原文下载短时 URL
- `POST /import-batches/:id/retry`
- `POST /import-batches/:id/cancel`（尚未进入提交的批次）

### 5.5 Preview

`GET /api/v1/import-batches/:id/preview?limit=50&cursor=...`

关注字段：

- `revision`：后续 review / reparse / confirm 都要带 `expectedRevision`
- `canConfirm`
- `summary`：候选数、未解决 error/warning、疑似重复数
- `items[]`：候选消息、issues、duplicate 建议、原始行号
- `pageInfo.nextCursor / hasMore`

### 5.6 Review（原子操作批）

`PATCH /api/v1/import-batches/:id/review`

```json
{
  "expectedRevision": 2,
  "operations": [
    {
      "type": "MAP_SENDER",
      "senderAlias": "AA",
      "participantId": "<uuid>",
      "persist": true
    },
    {
      "type": "SET_DUPLICATE_DECISION",
      "candidateId": "<uuid>",
      "decision": "KEEP_NEW"
    }
  ]
}
```

支持的 `operations.type`：

| type | 用途 |
|---|---|
| `MAP_SENDER` | 发言人别名 → 参与者 |
| `SET_MESSAGE_FIELDS` | 改参与者 / 本地时间 / 正文 |
| `MERGE_CANDIDATES` | 合并相邻误拆候选 |
| `SPLIT_CANDIDATE` | 在指定行拆分误合并候选 |
| `EXCLUDE_SPAN` | 排除无法解析区段 |
| `SET_DUPLICATE_DECISION` | 排重：保留新消息或关联已有消息 |

revision 冲突 → `409 REVISION_CONFLICT`，刷新 preview 后重试。

### 5.7 Reparse / Confirm

- `POST /import-batches/:id/reparse`：改解析配置或时区后重建候选；旧审核决策会失效。
- `POST /import-batches/:id/confirm`：

```json
{ "expectedRevision": 2 }
```

返回 `202`，body 含 `batchId`、`status=COMMITTING`、`pollUrl`。最终以批次详情 `COMMITTED` 为准。

---

## 6. Timeline / 搜索 / 上下文

### 6.1 消息列表

`GET /api/v1/conversations/:id/messages`

| 参数 | 说明 |
|---|---|
| `limit` | 默认 50，最大 100 |
| `direction` | `older` / `newer` |
| `cursor` | 不透明游标；换筛选条件必须清空 |
| `snapshotToken` | 固定导入中的快照边界 |
| `fromDate` / `toDate` | `YYYY-MM-DD`，按 displayTimezone 解释，两端包含 |
| `displayTimezone` | 默认会话 `sourceTimezone` |
| `participantId` | 过滤发言人 |
| `action` / `status` | 按标注过滤（如 PIN / IMPORTANT） |

约定：

1. **首次不带 cursor：取最新一页**；响应 `items` **始终按时间正序**，可直接渲染。
2. `pageInfo`：`olderCursor`、`newerCursor`、`hasOlder`、`hasNewer`、`snapshotToken`。
3. 翻页期间新导入消息不会插入旧快照；刷新/丢掉 snapshot 后可见。
4. `timelineSeq` 是**字符串**，避免 JS bigint 精度问题。
5. 若响应条数少于 `limit`，可能是触达了服务端字节预算，仍以 `hasOlder/hasNewer` 为准继续翻页。
6. **实时补洞不要用** `direction=newer`：IMPORT 消息可能 `sentAt` 更早但 `timeline_seq` 更大；见 §12.4 `message-sync`。
7. 共享会话下 `sender.isSelf` 由服务端按**当前用户** `members/me` 绑定计算，与会话级 `selfParticipantId` 无关。

### 6.2 消息条目结构（渲染）

```json
{
  "id": "<message-id>",
  "timelineSeq": "2",
  "sender": {
    "participantId": "...",
    "displayName": "BB",
    "avatarUrl": "https://cdn.example.com/images/abc.jpg",
    "isSelf": false
  },
  "sentAt": "2026-11-28T03:36:00Z",
  "sentAtLocal": "2026-11-28T11:36",
  "timePrecision": "MINUTE",
  "dateKey": "2026-11-28",
  "bodyRaw": "我也是[抓狂]",
  "segments": [
    { "type": "text", "raw": "我也是", "text": "我也是" },
    {
      "type": "emoji",
      "raw": "[抓狂]",
      "emojiKey": "source-zhuakuang",
      "label": "抓狂",
      "assetUrl": null
    }
  ],
  "emojiDictionaryVersion": "v1",
  "orderingWarnings": [],
  "sourceCount": 1,
  "originType": "IMPORT",
  "annotations": {
    "pinned": false,
    "pinnedAt": null,
    "liked": false,
    "favorited": false,
    "statuses": [],
    "commentCount": 0
  },
  "comments": [],
  "quote": null
}
```

前端渲染规则：

1. **不要二次解析正文**；用 `segments` 渲染，未知类型或表情失败时回退 `raw`。
2. `segments` 按序拼接 `raw` 必须等于 `bodyRaw`。
3. 用 `sender.isSelf` 决定气泡左右；用 `dateKey` 插日期分隔。LIVE 消息 `originType` 为 `LIVE`，`timePrecision` 一般为 `SECOND`。
4. 正文按**纯文本**安全渲染，保留空白与换行；禁止把内容当 HTML/Markdown 执行。
5. `timePrecision=MINUTE` 时不要伪造秒。
6. `annotations` 始终存在；它是读取时的最新值，**不属于 snapshot**（改标注不改排序/timelineSeq）。
7. `quote` 为消息引用预览：`null` 表示未引用；非 `null` 时见 [chat-message-quote-frontend.md](./chat-message-quote-frontend.md)。
8. LIVE 未读与已读回执见 [chat-message-read-frontend.md](./chat-message-read-frontend.md)（`readState`、`peerRead`、`POST .../read`）。

### 6.3 其它查询

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/conversations/:id/timeline-days` | 日期聚合（默认最多约 366 天） |
| GET | `/conversations/:id/search?q=...` | 关键词搜索；结果无 HTML 高亮 |
| GET | `/conversations/:id/messages/:messageId/context?before=20&after=20` | 搜索跳转上下文 |
| GET | `/emoji-dictionaries/:version` | 表情字典（含短时 assetUrl） |

搜索参数：`q`、`participantId`、`fromDate`、`toDate`、`displayTimezone`、`cursor`、`limit`、`snapshotToken`、可选 `action`/`status`。

---

## 7. 标注（动作 / 状态）

标注是用户附加信息，不改变原文、指纹、排序。

| 方法 | 路径 | 说明 |
|---|---|---|
| PUT | `/conversations/:id/messages/:messageId/actions/:action` | 设置动作 |
| DELETE | 同上 | 取消动作 |
| PUT | `/conversations/:id/messages/:messageId/statuses/:statusCode` | 添加状态 |
| DELETE | 同上 | 移除状态 |
| GET | `/conversations/:id/pinned-messages` | 置顶列表（完整消息，不分页） |
| GET | `/conversations/:id/marked-messages` | 按标记过滤（重要/待办/收藏/点赞/许愿等，OR） |
| GET | `/conversations/:id/links` | 正文含 `http://` 或 `https://` 的消息列表（见链接专项文档） |
| GET | `/message-status-definitions` | 状态字典 |

`action` 取值：`PIN` | `LIKE` | `FAVORITE`  
内置 `statusCode`：`IMPORTANT` | `WARNING` | `QUESTION` | `TODO` | `WISH`（许愿）

注意：

- 单会话 PIN 上限 20；超出 → `422 PIN_LIMIT_EXCEEDED`。
- 重复 PUT 同一动作应视为幂等成功。
- 状态可多选；以字典接口的 `tone` / `sortOrder` 渲染标签样式。
- **许愿**：`PUT/DELETE .../statuses/WISH`；成功后 `annotations.statuses` 含 `"WISH"`。

### 7.1 标记消息过滤

`GET /conversations/:id/marked-messages`

把带「重要 / 待办 / 收藏 / 点赞 / 许愿」等标记的消息筛出来（**任意命中即可**，OR）。

| 参数 | 说明 |
|---|---|
| `mark` | 逗号分隔；可混用动作与状态。默认 `IMPORTANT,TODO,FAVORITE,LIKE,WISH` |
| `limit` / `direction` / `cursor` / `snapshotToken` | 与 §6.1 时间线分页相同 |
| `fromDate` / `toDate` / `displayTimezone` / `participantId` | 可选附加过滤 |

与时间线 `?action=&status=` 的区别：时间线是 **action 组 AND status 组**；本接口是 **所有 mark 之间 OR**。

示例：

- 默认：`GET .../marked-messages` → 重要 ∪ 待办 ∪ 收藏 ∪ 点赞 ∪ 许愿
- 只要许愿与收藏：`GET .../marked-messages?mark=WISH,FAVORITE`
- 只要点赞：`GET .../marked-messages?mark=LIKE`

响应形状与 `GET .../messages` 相同（含 `items`、`pageInfo`）。

**会话相册 / 表情**（筛选入口放在「许愿」之后；列表含消息图与会话库；入库上传 `POST .../library-images` 不发气泡）：见 [chat-conversation-album-frontend.md](./chat-conversation-album-frontend.md)（`GET .../album`、`GET .../emoticons`）。

**链接消息**（筛选在相册/表情之后；列表形状同时间线）：见 [chat-link-messages-frontend.md](./chat-link-messages-frontend.md)（`GET .../links`）。

`annotations` 示例：

```json
{
  "pinned": true,
  "pinnedAt": "2026-12-01T00:00:00Z",
  "liked": true,
  "favorited": false,
  "statuses": ["IMPORTANT", "TODO"],
  "commentCount": 2
}
```

---

## 8. 评论

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/conversations/:id/messages/:messageId/comments` | 发表评论（**必填 Idempotency-Key**） |
| GET | `/conversations/:id/messages/:messageId/comments` | 按发表顺序游标分页（翻页 / 刷新用） |
| DELETE | `/conversations/:id/messages/:messageId/comments/:commentId` | 仅作者可软删除 |

发表：

```json
{ "body": "这条需要再确认一下" }
```

### 8.1 时间线已内嵌评论（前端优先用这个）

`GET .../messages`、`pinned-messages`、`.../context`（及同类 hydrate）返回的每条消息带：

| 字段 | 说明 |
|------|------|
| `annotations.commentCount` | 角标数量 |
| `comments` | 评论数组（`seq` 升序；每条最多 `CHAT_MAX_COMMENTS_PER_MESSAGE`，默认 100） |

单条 `comments[]` 元素：

```json
{
  "id": "...",
  "messageId": "...",
  "body": "这条需要再确认一下",
  "author": { "userId": "...", "displayName": "武轩", "isMe": true },
  "createdAt": "2026-12-02T12:00:00Z"
}
```

**前端约定**：

1. 列表 / 气泡：`commentCount > 0` 显示入口；可选用 `comments` 做 1～3 条内联预览。
2. 打开评论面板：优先用当前消息的 `comments` 作为初始数据，**不要**进房后对每条有评论的消息预拉 `GET .../comments`。
3. `GET .../comments` 仅用于：面板后台刷新、翻页（`commentCount > comments.length`）、发评删评后同步。
4. `message-sync` / Socket 增量通常**不带**完整 `comments`；依赖时间线缓存或打开面板再拉。

更细的前端说明见仓库前端文档：`anything-frontend/docs/chat-comments-from-timeline.md`。

其它：

- V1 评论为纯文本，不可编辑，只能软删除。
- 列表默认 `limit=50`，最大 100。
- 非作者删除 → `403 FORBIDDEN`。

---

## 9. 错误码速查（前端常处理）

| code | 建议交互 |
|---|---|
| `VALIDATION_FAILED` | 表单字段级提示；`details` 仅含 field/constraint，不回显隐私原文 |
| `REVISION_CONFLICT` | 刷新 preview，用最新 revision 重提 |
| `IDEMPOTENCY_KEY_REUSED` | 不要静默重放；换新 key 或提示内容冲突 |
| `IDEMPOTENCY_IN_PROGRESS` | 稍后用同一 key 重试 |
| `INVALID_STATE` | 当前批次状态不允许该操作 |
| `UNMAPPED_PARTICIPANT` | 引导完成发言人映射 |
| `POSSIBLE_DUPLICATE` | 预览提示，默认可保留为新消息 |
| `ALIAS_CONFLICT` | 别名冲突，改映射 |
| `CONVERSATION_TIMEZONE_LOCKED` | 已有正式消息，禁止改时区 |
| `PIN_LIMIT_EXCEEDED` | 提示先取消其它置顶 |
| `IMPORT_LIMIT_EXCEEDED` / `COMMENT_LIMIT_EXCEEDED` | 展示上限说明 |
| `INVALID_ENCODING` | 提示文件不是合法 UTF-8 |
| `PROCESSING_FAILED` | 展示失败并可 retry（若允许） |
| `CHAT_UNAVAILABLE` | 全局降级提示 |
| `EMPTY_BODY` | LIVE 正文为空 |
| `UNMAPPED_PARTICIPANT` | 未 `PATCH /members/me` 绑定参与者即发消息 |
| `ALIAS_CONFLICT` | 参与者已被另一成员绑定 |

---

## 9.1 REST 与 WebSocket 数据分工（V1.1）

| 来源 | 含 `sender` / `isSelf` | 含个人 `annotations` | 适用场景 |
|---|---|---|---|
| `GET /messages`、发消息 `201` | ✓ | ✓（读者本人） | 气泡 UI、标注 |
| `GET /message-sync` | ✗（仅 `participantId`） | ✗ | 按序号补洞 |
| `chat.event`（WS） | ✗ | ✗ | 近实时通知（含 `presence.updated` 正在此会话） |

WS 收到消息后：用会话详情里的 `participants` 解析 `displayName` / `avatarUrl`；`isSelf = message.participantId === ack.memberParticipantId`。

---

## 10. 前端实现清单（建议）

1. **独立 Token 存储**：聊天 token 与业务 token 分开；过期统一拦截跳登录。
2. **统一 Chat API Client**：自动附加 Bearer、`X-Request-Id`；对写接口封装 `Idempotency-Key`（按操作缓存）。
3. **导入状态机 UI**：按 batch.status 切换上传/解析中/审核/提交中/完成/失败。
4. **Review 乐观锁**：始终携带最新 `expectedRevision`；409 后整页刷新候选。
5. **Timeline 双游标**：向上加载用 `olderCursor`，向下用 `newerCursor`；保留 `snapshotToken`。
6. **安全渲染**：纯文本 + 白名单 emoji segment；禁止 `dangerouslySetInnerHTML` 直接吃正文。
7. **预签名 URL**：到期后重新向后端申请，不要缓存过久；其寿命受聊天 token 剩余时间限制。
8. **联调日志**：失败时记录 `requestId`、`error.code`、HTTP status，不要记录聊天正文或 token。
9. **实时连接**：token 过期后 WS 会断连；重新 `auth/login` 后用新 token 建连并 **重新走 §12.5 同步顺序**（不要假定内存里的 `afterSeq` 仍可靠）。
10. **双通道 Timeline**：历史浏览用 cursor API；当前会话“追赶线”用 `afterSeq` + `syncHorizonSeq`，两套状态分开存。

---

## 11. 本地联调提示

1. 后端需 `CHAT_ENABLED=true` 且聊天库/配置就绪，否则 `/api/v1/*` 可能 404（未启用）或 503。
2. 开发跑迁移：**默认与主库共用 `DB_*`**（同一 database，表在 `chatlog` schema）；配置 `CHAT_ENABLED=true` 与 `CHAT_CURSOR_SIGNING_SECRET` 即可。`yarn migration:run` 第二步写 `chat_migrations` + `chatlog`。若需独立账号或库，再设置 `CHAT_DB_*` / `CHAT_MIGRATION_*`；无 CA 时与 TypeORM 一致可用 `CHAT_DB_SSL=relaxed`，或 `NODE_ENV=development` 且 `CHAT_DB_SSL=false`。
3. 机器契约：打开或导入 `openapi/chat.openapi.json`。
4. 更细的业务规则与验收标准见：
   - `docs/chat-timeline-backend-requirements.md`
   - `docs/chat-timeline-backend-implementation-plan.md`
5. 样例 TXT：`src/modules/chat/test/fixtures/sample-aa-bb.txt`

---

## 12. 实时对聊与消息同步（V1.1）

成员与权限细节见 §4.3；与 REST Timeline 的分工见 §9.1。

### 12.1 发送 LIVE 消息

**发送框左侧微信方括号表情选择器**（数据拉取、插入 `body`、与 `segments` 对齐）：见 [chat-composer-emoji-picker-frontend.md](./chat-composer-emoji-picker-frontend.md)。

**聊天礼物**（目录、`giftCode` 发送、gift segment 卡片与特效播放）：见 [gift/gift-frontend-integration.md](./gift/gift-frontend-integration.md)。

```http
POST /api/v1/conversations/{id}/messages
Authorization: Bearer <CHAT_ACCESS_TOKEN>
Idempotency-Key: <uuid>
Content-Type: application/json

{ "body": "你好", "clientMessageId": "<optional-uuid>", "quotedMessageId": "<optional-message-uuid>" }
```

| 项 | 说明 |
|---|---|
| 前置条件 | 当前用户已 `PATCH /members/me` 绑定 `participantId` |
| `Idempotency-Key` | **必填**；重试复用同一 key |
| `clientMessageId` | 可选；同用户同会话重复 → `409`（与幂等表独立） |
| `quotedMessageId` | 可选；引用同会话可见消息，详见 [chat-message-quote-frontend.md](./chat-message-quote-frontend.md) |
| 成功 | `201`，`data` 为 §6.2 完整消息（含 `sender.isSelf`、空 `annotations`、`quote`） |
| 自身发送 | HTTP `201` 已含完整 DTO；若 WS 也收到同 `message.id`，按去重规则保留一份即可 |

### 12.1.1 隐藏消息（软删除）

仅会话 **OWNER** 可隐藏单条消息（含 IMPORT 与 LIVE）。隐藏后**全员**时间线、搜索、置顶、`message-sync` 均不再返回该条；关联评论一并软删，PIN/LIKE/FAVORITE 与状态标签清除。`timeline_seq` 不回收（序号仍单调）。

```http
DELETE /api/v1/conversations/{id}/messages/{messageId}
Authorization: Bearer <CHAT_ACCESS_TOKEN>
```

| 项 | 说明 |
|---|---|
| 权限 | `OWNER`；`MEMBER` → `403 FORBIDDEN` |
| 成功 | `200`，`{ "id": "…", "deleted": true }` |
| 重复删除 | 仍为 `200`（幂等） |
| 不存在 / 已隐藏 | 对外视为 `404 NOT_FOUND`（读路径）；再次 DELETE 已隐藏消息仍 `200` |
| 会话计数 | `messageCount` 减 1；全部隐藏后会话 `message_count=0`，可再 `DELETE /conversations/:id` |

前端收到 `chat.event` 类型 `message.deleted` 时，应从本地时间线移除 `deletedMessage.id`（或拉取刷新），勿再依赖该 `timelineSeq` 展示正文。

### 12.2 补洞：`message-sync`

```http
GET /api/v1/conversations/{id}/message-sync?afterSeq=0&limit=100
```

| 参数 | 说明 |
|---|---|
| `afterSeq` | 已确认的最大 `timelineSeq`（首次可用 `0`） |
| `limit` | 默认 100，最大 100 |

响应示例：

```json
{
  "data": {
    "conversationId": "<uuid>",
    "items": [
      {
        "id": "<uuid>",
        "timelineSeq": "3",
        "participantId": "<uuid>",
        "originType": "LIVE",
        "bodyRaw": "你好",
        "segments": [],
        "sentAt": "2026-12-02T07:00:00Z",
        "sentAtLocal": "2026-12-02T15:00:00",
        "timePrecision": "SECOND",
        "dateKey": "2026-12-02",
        "quote": null
      }
    ],
    "pageInfo": {
      "nextAfterSeq": "3",
      "hasMore": false,
      "syncHorizonSeq": "42"
    }
  },
  "requestId": "..."
}
```

分页：若 `hasMore=true`，用 `nextAfterSeq` 作为下一页 `afterSeq` 继续请求，直到 `hasMore=false`。**本地已确认位置**仅在整轮追上 `syncHorizonSeq` 后再更新（见 §12.5）。

### 12.3 WebSocket（Socket.IO）

| 项 | 值 |
|---|---|
| 路径 | 与 API **同源**（同 host/port），命名空间 `/chat` |
| 传输 | 仅 `websocket`（与服务端一致） |
| 鉴权 | `auth: { token: chatAccessToken }`，**禁止** query 带 token |

```ts
import { io } from 'socket.io-client';

const socket = io(`${apiOrigin}/chat`, {
  transports: ['websocket'],
  auth: { token: chatAccessToken },
});
```

**客户端 → 服务端**

| 事件 | Body | ACK / 说明 |
|---|---|---|
| `conversation.join` | `{ conversationId }` | 见下方 **join ACK** |
| `conversation.leave` | `{ conversationId }` | `{ left: boolean }` |

非成员 join 会失败（连接可能被断开）；token 无效/过期时 **握手阶段** 即断开。

**join ACK**（V1.2+ presence）：

```json
{
  "conversationId": "…",
  "memberParticipantId": "…",
  "serverTime": "2026-12-02T07:00:00Z",
  "presenceAvailable": true,
  "presenceVersion": 3,
  "onlineMembers": [
    { "userId": "…", "participantId": "…" }
  ]
}
```

| 字段 | 说明 |
|---|---|
| `presenceAvailable` | `false` 时服务端不提供可靠 presence（多实例 Redis / WS adapter 未就绪）；UI **勿展示绿点**，显示未知 |
| `presenceVersion` | 会话级单调版本；与 `presence.updated` 内版本合并（见下） |
| `onlineMembers` | 当前**正在此会话**的成员快照（`conversation.join` 且仍连接）；非“账号全局在线” |

**Presence 语义**：在线 = 对方已进入当前会话房间（`conversation.join`）。离开页面应 `conversation.leave` 或断连；文案建议 **「正在此会话」**，不要写成“账号在线”。

**顶栏在线人数 +「XXX 加入了聊天」飞字动效**：见专用文档 [chat-presence-frontend.md](./chat-presence-frontend.md)。

**版本合并**：维护每会话 `localPresenceVersion`。忽略 `presenceVersion < localPresenceVersion` 的快照与 `presence.updated`；收到更大版本时更新 `localPresenceVersion` 并刷新对应 `userId` 状态。ACK 与缓冲事件交错时同样按版本比较，避免旧 ACK 覆盖新事件。

**离线时效**（产品/联调预期）：

| 场景 | 预期 |
|---|---|
| 主动 `conversation.leave` | 近乎实时 offline 广播（ms 级本机 + Redis Pub/Sub 跨节点） |
| 客户端断网 / 关闭标签 | 随 Socket.IO `disconnect`，通常 **≤ 约 20–45s**（与引擎 `pingInterval`/`pingTimeout` 有关） |
| 服务端实例崩溃 | 实例心跳 TTL（15s）+ 清理周期（5s），最坏约 **≤ 20s** 清除假在线并广播 offline |

多实例部署需 **Redis presence store + Socket.IO Redis adapter** 同时可用。若配置了 `CHAT_WS_REDIS` 但进程回退到 **in-process** Socket.IO adapter，则仍用进程内 presence store，`presenceAvailable` 为 `true`（仅当前节点准确）。仅「已启用 Redis adapter 且 presence Redis 不可用」时 `presenceAvailable` 为 `false`。

**服务端 → 客户端**

- 事件名固定：`chat.event`
- 信封字段：`eventId`（去重用）、`type`、`conversationId` 及载荷

`message.created`：

```json
{
  "eventId": "550e8400-e29b-41d4-a716-446655440000",
  "type": "message.created",
  "conversationId": "…",
  "message": {
    "id": "…",
    "timelineSeq": "43",
    "participantId": "…",
    "originType": "LIVE",
    "bodyRaw": "你好",
    "segments": [{ "type": "text", "raw": "你好", "text": "你好" }],
    "sentAt": "2026-12-02T07:00:01Z",
    "sentAtLocal": "2026-12-02T15:00:01",
    "timePrecision": "SECOND",
    "dateKey": "2026-12-02",
    "quote": null
  }
}
```

`message.deleted`（OWNER 隐藏单条消息后）：

```json
{
  "eventId": "…",
  "type": "message.deleted",
  "conversationId": "…",
  "deletedMessage": {
    "id": "…",
    "timelineSeq": "43"
  }
}
```

`message-sync` 不会返回已隐藏消息；客户端应以 `message.deleted` 或 Timeline 刷新剔除本地缓存。

`timeline.updated`（IMPORT 批次 `COMMITTED` 后一次，不逐条推送 IMPORT）：

```json
{
  "eventId": "…",
  "type": "timeline.updated",
  "conversationId": "…",
  "timeline": {
    "upToSeq": "120",
    "insertedCount": 80,
    "linkedCount": 5
  }
}
```

收到后应对 `afterSeq < upToSeq` 的区域做 `message-sync`（或提示用户刷新历史区）。

`member.updated`：

```json
{
  "eventId": "…",
  "type": "member.updated",
  "conversationId": "…",
  "member": {
    "userId": "…",
    "role": "MEMBER",
    "participantId": null,
    "action": "joined"
  }
}
```

`action`：`joined` | `bound` | `removed`（移除时 `participantId` 可能仍有值）。

`presence.updated`（成员 **正在此会话** / 离开会话；对方已在房间内可立即收到，用于绿点或 toast）：

```json
{
  "eventId": "…",
  "type": "presence.updated",
  "conversationId": "…",
  "presence": {
    "userId": "…",
    "participantId": "…",
    "state": "online",
    "presenceVersion": 4,
    "serverTime": "2026-12-02T07:00:01Z"
  }
}
```

`state`：`online` | `offline`。顶层 **必须** 读 `conversationId`。同一用户多标签仅第一次 `online`、最后一次 `offline` 各广播一次。

### 12.4 推荐连接与合并顺序（必读）

```mermaid
sequenceDiagram
  participant C as Client
  participant WS as Socket.IO_/chat
  participant API as REST

  C->>WS: connect(auth.token)
  C->>WS: on chat.event → buffer
  C->>WS: conversation.join
  WS-->>C: ACK memberParticipantId
  loop until caught up
    C->>API: message-sync?afterSeq=
    API-->>C: items + syncHorizonSeq
  end
  C->>C: merge buffer + sync, dedupe by eventId/message.id
  C->>C: insert by sentAt + timelineSeq
  C->>C: commit local afterSeq only if >= syncHorizonSeq
```

步骤说明：

1. 建立连接并 **先** 注册 `chat.event`，事件写入缓冲队列。
2. `conversation.join` 成功，保存 `memberParticipantId`；若 `presenceAvailable`，用 ACK 的 `onlineMembers` / `presenceVersion` 初始化顶栏绿点（**正在此会话**）。
3. 从本地持久化的 `confirmedAfterSeq`（无则 `0`）循环 `message-sync`，直到 `hasMore=false`。
4. 将缓冲事件与 sync 结果合并，按 `eventId` 与 `message.id` 去重。
5. 插入 UI 时比较 `(sentAt, timelineSeq)`，避免仅 append 导致 IMPORT 乱序。
6. 仅当 `confirmedAfterSeq >= syncHorizonSeq` 时认为“已对齐”；**禁止**用“见过最大 timelineSeq”代替第 6 步。
7. IMPORT 高峰时依赖 `timeline.updated` 触发新一轮 sync，而不是等待逐条 WS。

切换会话：先 `conversation.leave` 旧 id，再 join 新 id，并重置该会话的缓冲与 sync 状态。

---

## 13. 最小调用顺序示例

### 13.1 导入 + 浏览

```http
POST /api/v1/auth/login
POST /api/v1/conversations
POST /api/v1/conversations/{id}/participants          # AA
POST /api/v1/conversations/{id}/participants          # BB
PATCH /api/v1/conversations/{id}                      # 可选 selfParticipantId（单人）
POST /api/v1/conversations/{id}/participant-aliases   # AA / BB
POST /api/v1/conversations/{id}/import-batches        # Idempotency-Key + TEXT
GET  /api/v1/import-batches/{batchId}                 # poll → READY_FOR_REVIEW
GET  /api/v1/import-batches/{batchId}/preview
PATCH /api/v1/import-batches/{batchId}/review         # expectedRevision
POST /api/v1/import-batches/{batchId}/confirm         # Idempotency-Key → 202
GET  /api/v1/import-batches/{batchId}                 # poll → COMMITTED
GET  /api/v1/conversations/{id}/messages
PUT  /api/v1/conversations/{id}/messages/{mid}/actions/PIN
POST /api/v1/conversations/{id}/messages/{mid}/comments  # Idempotency-Key
```

### 13.2 双人实时（可与 13.1 并行或之后）

```http
# —— OWNER ——
POST /api/v1/conversations/{id}/members
  { "email": "user2@example.com" }

# —— 双方 ——
PATCH /api/v1/conversations/{id}/members/me
  { "participantId": "<各自扮演的 participant uuid>" }

# —— 双方：Socket.IO ——
# io(origin + '/chat', { transports: ['websocket'], auth: { token } })
# emit('conversation.join', { conversationId })
# on('chat.event', …)

GET  /api/v1/conversations/{id}/message-sync?afterSeq=0&limit=100

POST /api/v1/conversations/{id}/messages            # Idempotency-Key
  { "body": "你好", "clientMessageId": "<optional>" }

# —— OWNER ——
DELETE /api/v1/conversations/{id}/messages/{mid}    # 隐藏消息（软删）
```
