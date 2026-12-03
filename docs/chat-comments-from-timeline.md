# 聊天评论：时间线已内嵌，直接渲染

## 结论

拉取时间线 / 置顶 / 消息上下文时，**每条消息已带上评论列表**，前端可直接显示，**不必**先进会话再对每条消息调 `GET .../comments`。

| 字段 | 用途 |
|------|------|
| `annotations.commentCount` | 角标数量（`> 0` 表示有评论） |
| `comments` | 评论正文数组（按发表顺序升序），可直接渲染 |

适用接口（响应里每条 `TimelineMessage`）：

- `GET /api/v1/conversations/:id/messages`
- `GET /api/v1/conversations/:id/pinned-messages`
- `GET /api/v1/conversations/:id/messages/:messageId/context`
- （搜索 timeline 同类 hydrate 路径）

**不带**完整 `comments` 的路径：`message-sync` / Socket 实时增量（通常只有 `participantId` 等）。实时补洞后若要看评论，可继续用时间线缓存，或打开面板时再拉/刷新。

---

## 单条评论结构（API）

```json
{
  "id": "<comment-uuid>",
  "messageId": "<message-uuid>",
  "body": "这条需要再确认一下",
  "author": {
    "userId": "<user-uuid>",
    "displayName": "武轩",
    "isMe": true
  },
  "createdAt": "2026-12-02T12:00:00Z"
}
```

本仓库前端会通过 `normalizeMessageComment` 展平为：

- `authorUserId` ← `author.userId`
- `authorDisplayName` ← `author.displayName`

类型见 `src/services/chat/types.ts` → `MessageComment` / `TimelineMessage.comments`。

上限：每条消息最多 `CHAT_MAX_COMMENTS_PER_MESSAGE`（默认 **100**）。若 `commentCount > comments.length`，表示还有更多，打开面板后再用分页接口补。

---

## 推荐 UI 行为

### 1. 气泡上（列表态）

- `commentCount === 0`：不显示评论入口，或灰态。
- `commentCount > 0`：显示「评论 N」（现有 `MessageAnnotationsBar`）。
- **可选内联预览**：直接用 `message.comments` 渲染最近 1～3 条（`authorDisplayName` + `body`），点击再进面板看全部。

无需为预览单独请求。

### 2. 评论面板（详情态）

已实现模式（`MessageCommentsPanel` + `ChatRoomView`）：

```tsx
<MessageCommentsPanel
  conversationId={conversationId}
  messageId={activeMessage.id}
  initialComments={activeMessage.comments}  // 时间线内嵌
  labels={dictionary.chat.comments}
/>
```

`useMessageComments(..., initialComments)`：

1. 用 `initialComments` 作 **initialData**，面板打开即有内容；
2. 仍可后台 `GET .../comments` 刷新（发评/删评后 invalidate）。

### 3. 发评 / 删评之后

- 调用原有 `POST` / `DELETE` comments；
- `invalidate`：`chatKeys.comments(...)` + timeline，使内嵌 `comments` 与 `commentCount` 对齐。

---

## 与「单独拉评论」的关系

| 场景 | 做法 |
|------|------|
| 进房看列表、气泡预览、打开面板首屏 | 用消息上的 `comments` |
| 面板翻页（超过内嵌条数） | `GET .../comments?cursor=` |
| 发评、删评后 | 写接口 + invalidate 缓存 |
| 仅 message-sync 进来的新消息 | 一般无评论；若需完整评论等 timeline 刷新或打开面板再拉 |

---

## 自测清单

1. 对某条消息发 1～2 条评论后，刷新时间线：该条应有 `commentCount` 与同长度的 `comments`。
2. 打开评论面板：应立刻看到列表，不必等 loading（或仅短暂后台刷新）。
3. 网络面板：进房时不应出现「每条有评论的消息各打一次 `.../comments`」。
4. 直接打开某条评论的 `GET .../comments` 仍可用（兼容旧逻辑 / 翻页）。
