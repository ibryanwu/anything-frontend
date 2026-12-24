# 消息已读 / 未读 — 前端对接说明

版本：V1.0  
日期：2026-12-24  
关联：[chat-timeline-frontend-integration.md](./chat-timeline-frontend-integration.md)

---

## 1. 产品边界（V1）

| 项 | 说明 |
|---|---|
| 参与未读/回执的消息 | **仅 LIVE**（`originType: "LIVE"`） |
| IMPORT | 不产生未读、不计入 `unreadCount`、不显示 `peerRead` |
| 已读模型 | 每成员一条**累计水位** `lastReadTimelineSeq`，不按条写库 |
| 双人会话 | 仅当会话**恰好 2 名成员**时，`peerLastReadTimelineSeq` 与 `peerRead` 有效 |
| 加载 | `GET` 消息**不**推进已读；须 `POST .../read` |

---

## 2. 阅读状态字段

### 2.1 会话列表（`GET /api/v1/conversations`）

屏锁 **LOCKED** 时仍可拉列表（用于展示红点与摘要）；进入会话详情仍须先解锁。

每项在原有字段（`title`、`sortOrder`、`conversationType`、`messageCount`、`lastSentAt` 等）之外，增加：

| 字段 | 说明 |
|---|---|
| `unreadCount` | 对方发来的 **LIVE** 未读条数（非 LIVE 不计入） |
| `lastMessage` | 该会话**最新一条未删除消息**摘要；无消息时为 `null` |

`unreadCount` 示例：

```json
{ "unreadCount": 3 }
```

`lastMessage` 示例：

```json
{
  "lastMessage": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "timelineSeq": "42",
    "originType": "LIVE",
    "bodyPreview": "晚上一起吃饭吗",
    "sentAt": "2026-12-24T07:30:00Z",
    "sender": {
      "participantId": "…",
      "displayName": "BB",
      "givenName": "B",
      "isSelf": false
    }
  }
}
```

约定：

- **`bodyPreview`**：由服务端对 `bodyRaw` 折叠空白后截断（约 120 字），列表副标题请直接展示该字段，**不要**再解析 `segments` 或执行 HTML。
- **最新一条**：按 `timeline_seq` 最大且 `deleted_at IS NULL`；含 IMPORT 与 LIVE（列表摘要不限于 LIVE）。
- **`sender.isSelf`**：按当前成员绑定的 `participantId` 与消息发言人比较；未绑定时为 `null`。
- 收到 `message.created`、`conversation.read` 或从会话返回后，应刷新列表以更新 `lastMessage` 与 `unreadCount`。

### 2.2 消息加载 / 同步

`GET .../messages`、`GET .../message-sync`、`GET .../messages/:id/context` 响应增加：

```json
{
  "readState": {
    "myLastReadTimelineSeq": "105",
    "peerLastReadTimelineSeq": "110",
    "firstUnreadMessageId": "uuid-or-null",
    "firstUnreadTimelineSeq": "108-or-null",
    "unreadCount": 3
  }
}
```

每条消息（Timeline 全量结构 / sync 的 `PublicLiveMessagePayload`）在**自己发出的 LIVE** 上可有：

```json
{ "peerRead": true }
```

`false` = 对方尚未读到该 seq；`null` = 不展示（对方消息或 IMPORT）。

### 2.3 围绕第一条未读打开

`GET /api/v1/conversations/:id/messages?around=firstUnread`

- 与 `cursor`、日期/发言人/标注筛选**互斥**
- 有 LIVE 未读：以第一条未读为锚返回上下文（同 `.../context` 形态 + `readState`）
- 无未读：等同默认最新一页

### 2.4 未读分隔线与列表区域（必做 UI）

时间线 `items` **按时间正序**（更早在上、更晚在下），与一般聊天列表一致。

当 `readState.firstUnreadMessageId` **非 null** 时：

1. 在 **`firstUnreadMessageId` 对应气泡的上方**插入一条未读分隔线（不要插在整条列表最顶或最底）。
2. 推荐文案：**「以下是未读消息」**（或产品等价文案）。
3. **分隔线上方**：时间上更早的消息（已读区域 + 更早历史；含 IMPORT 与已读 LIVE）。
4. **分隔线下方**：从第一条未读 LIVE 起，到当前列表中更晚的消息（未读区域）；用户继续向下滚动即进入未读与更新内容。

```
  … 更早历史 / 已读 …
  ─── 以下是未读消息 ───
  … 第一条未读 LIVE …
  … 更晚消息（含新到的 LIVE）…
```

若首次加载未包含 `firstUnreadMessageId`（例如在最新一页里够不着），应使用 `?around=firstUnread` 或 `.../context` 把锚点滚进视口，再按上面规则插线；可同时展示 `unreadCount` 提示（如「还有 N 条未读」）。

当 `firstUnreadMessageId` 与 `firstUnreadTimelineSeq` 均为 **null** 且 `unreadCount === 0` 时：**不要**展示未读分隔线（表示当前无 LIVE 未读）。

**全部读完**的展示约定：

| 场景 | UI |
|---|---|
| 用户连续读至当前可见最新 LIVE，并成功 `POST /read` 追上 | 会话列表 `unreadCount` 刷新为 **0**；侧栏/列表红点消失 |
| 同上，但用户仍停留在本次打开的会话页 | 分隔线**可以保留**（见 §4 规则 3），也可将文案改为 **「未读消息已全部看完」** 等弱提示；**不要**在未重进会话时反复改分隔线位置 |
| 用户离开会话后再次进入 | 以新的 `readState` 为准；无未读则**不插**分隔线，等同普通历史浏览 |

后端**没有**「全部标为已读」按钮接口（V1）；「全部读完」= 连续阅读 + `POST /read` 推进水位，使 `readState` 不再返回未读起点。

---

## 3. 标记已读

```http
POST /api/v1/conversations/:conversationId/read
Authorization: Bearer <CHAT_ACCESS_TOKEN>
Content-Type: application/json

{ "lastReadTimelineSeq": "120" }
```

- 须会话可见且未锁屏（与发消息相同的活动拦截）
- `lastReadTimelineSeq` 为**非负整数字符串**（bigint 精度）
- 只能推进到 **LIVE** 消息的 seq（`0` 或存在的 LIVE 行，含已软删的 LIVE 空洞）
- **禁止**用 IMPORT 的 seq 推进（`400 VALIDATION_FAILED`）

成功：

```json
{
  "data": {
    "conversationId": "...",
    "myLastReadTimelineSeq": "120",
    "advanced": true
  }
}
```

`advanced: false` 表示水位未前进（重复或更小的 seq），此时无 `conversation.read` 事件。

---

## 4. 前端硬规则

1. **连续阅读**：正常浏览只上报连续读到的最大 LIVE seq；搜索、日期跳转、上下文跳转、跳到最新**不得**自动越过此前未读 LIVE。
2. **有未读进入**：从 `firstUnreadMessageId` 起展示；可用 `around=firstUnread` 一次定位。
3. **分隔线**：本次打开会话期间**固定**分隔线所依据的 `firstUnreadMessageId`（及「上旧下新」分区，见 §2.4）；`POST /read` 成功后**不要**把分隔线整体上移到最新位置。读完后可更新列表 `unreadCount`，分隔线文案可改为「已全部看完」，重进会话后再按 `readState` 决定是否去掉分隔线。
4. **可见性**：页面不可见、后台标签、消息未进入阅读区不上报；500ms～1s 合并上报。
5. **V1 无「全部标为已读」**接口。

---

## 5. WebSocket

事件类型：`conversation.read`（外层仍为 `chat.event`）

```json
{
  "type": "conversation.read",
  "conversationId": "...",
  "read": {
    "userId": "reader-uuid",
    "lastReadTimelineSeq": "120"
  }
}
```

- 收到**自己**的：更新本地 `myLastReadTimelineSeq`，并使会话列表 `unreadCount` 失效后刷新 `GET /conversations`（不要用 seq 差值推算未读数）。
- 收到**对方**的：只更新 `peerLastReadTimelineSeq` 与自己 LIVE 消息的 `peerRead`。
- 按 `eventId` 去重；乱序时取较大 seq，不后退。

新 LIVE、`message.created` 到达后也应刷新列表未读数。

---

## 6. 与发送 LIVE

`POST .../messages` 成功响应体同样带 `peerRead`（新发消息通常为 `false`）。发送**不会**自动推进自己的已读水位。