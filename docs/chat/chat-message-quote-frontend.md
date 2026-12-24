# 消息引用（Quote）— 前端对接说明

版本：V1.0  
日期：2026-12-23  
关联：[chat-timeline-frontend-integration.md](./chat-timeline-frontend-integration.md)（鉴权、信封、§6.2 消息结构、§12 LIVE 发送）

---

## 1. 产品语义

| 项 | 说明 |
|---|---|
| 与评论的区别 | **评论**挂在某条消息下方（`POST .../comments`）。**引用**是新消息自身字段：回复时关联另一条消息的 `id` |
| 引用目标 | 同会话内**当前仍可见**的消息（`IMPORT` / `LIVE` 均可） |
| 预览内容 | 服务端读时组装：被引用消息的 `sender`、`bodyRaw`、已签名 `segments`（不含对方评论、不含嵌套引用） |
| 原消息被隐藏 | 引用气泡仍在；`quote.available === false`，**不**返回正文（OWNER 软删除后全员不可见） |
| 发送校验 | 发送时目标必须可见，否则 `404 NOT_FOUND` |

---

## 2. 发送

在现有 `POST /api/v1/conversations/{id}/messages` 请求体中增加可选字段：

```json
{
  "body": "同意这个方案",
  "quotedMessageId": "550e8400-e29b-41d4-a716-446655440000",
  "clientMessageId": "client-uuid"
}
```

可与 `body` / `imageKeys` / `segments` / `giftCode` 任意合法组合使用（仍遵守各形态互斥规则）。

| 项 | 说明 |
|---|---|
| `quotedMessageId` | UUID；省略或 `null` 表示无引用 |
| 幂等 | 同一 `Idempotency-Key` 的 canonical 含 `quotedMessageId`；换引用目标请换 key |
| 失败 | 目标不存在或已隐藏 → `404`，`error.message` 多为 `Quoted message not found` |

成功 `201` 的 `data` 为完整时间线消息（§6.2），并包含 `quote` 字段（见下）。

---

## 3. 响应字段 `quote`

每条消息（时间线、`pinned` / `marked` / `links` / `context`、发送 `201`、`message-sync`、WS `message.created`）均带：

| `quote` 值 | 含义 |
|---|---|
| `null` | 本条未引用任何消息 |
| `{ messageId, available: true, sender, bodyRaw, segments }` | 引用可用，按引用条渲染 |
| `{ messageId, available: false }` | 原消息已隐藏或不存在；**仅**展示「原消息不可用」类文案，勿猜测正文 |

可用示例：

```json
"quote": {
  "messageId": "550e8400-e29b-41d4-a716-446655440000",
  "available": true,
  "sender": {
    "participantId": "...",
    "displayName": "BB",
    "givenName": "B",
    "avatarUrl": "https://cdn.example.com/...",
    "isSelf": false
  },
  "bodyRaw": "当时那条",
  "segments": [
    { "type": "text", "raw": "当时那条", "text": "当时那条" }
  ]
}
```

不可用示例：

```json
"quote": {
  "messageId": "550e8400-e29b-41d4-a716-446655440000",
  "available": false
}
```

渲染规则：

1. 引用条用 `segments`（与正文相同规则），未知类型回退 `raw`。
2. `available === false` 时禁用跳转或点击后提示不可用；**不要**调 context 期待看到正文。
3. `available === true` 时可用 `quote.messageId` 调 `GET .../messages/:messageId/context` 定位原消息。

---

## 4. UI 建议

```text
[ 长按消息 ] → 「引用」
  ↓
输入框上方引用条（发送者 + 摘要 + 关闭）
  ↓
POST .../messages { body, quotedMessageId }
  ↓
气泡顶部渲染 data.quote
```

- 进入引用模式只记 `quotedMessageId`；发送成功或取消后清空。
- WS / `message-sync` 与 HTTP 201 均可能带 `quote`；与时间线缓存按 `message.id` 去重合并。

---

## 5. 错误与边界

| 场景 | 行为 |
|---|---|
| 引用已隐藏消息后发送 | 不可能（发送时已 404） |
| 先发引用再隐藏原消息 | 引用消息仍显示；刷新后 `quote.available === false` |
| 引用礼物 / 多图消息 | `segments` 含 `gift` / `image` 等，与正文渲染一致 |