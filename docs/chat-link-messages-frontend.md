# 会话链接消息 — 前端对接说明

版本：V1.0  
日期：2026-12-18  

关联：

- [chat-timeline-frontend-integration.md](./chat-timeline-frontend-integration.md)（鉴权、信封、`segments`、时间线分页）
- [chat-conversation-album-frontend.md](./chat-conversation-album-frontend.md)（筛选入口与相册/表情顺序）
- [chat-message-search-frontend.md](./chat-message-search-frontend.md)（搜索与 `messages/.../context` 定位）

---

## 1. 产品语义

| 项 | 说明 |
|---|---|
| 名称 | **链接**（会话内含 `http://` 或 `https://` 的消息） |
| 命中规则 | `body_raw` 含 `http://` 或 `https://`（大小写不敏感）；**不含**仅 `www.`、无协议域名 |
| 不含 | 已软删除消息；正文无上述协议串的消息 |
| 列表接口 | `GET .../links` |
| 权限 | 会话 OWNER / MEMBER |
| 展示 | 与时间线 / 标记列表相同：用 `segments` 渲染，未知类型回退 `bodyRaw`；**不**另抽 URL 字段 |

与标记筛选、相册、表情共用顶栏 **「筛选」** 入口；数据接口独立。

---

## 2. 入口与信息架构

在 **会话详情顶栏**「筛选」中，标记项之后顺序为 **相册 → 表情 → 链接**（链接为末项）：

```text
┌─ 筛选 ─────────────────────┐
│  ○ 重要 … ○ 许愿           │
│  ─────────────────────────  │
│  ○ 相册                    │
│  ○ 表情                    │
│  ○ 链接          ← 末项    │
└────────────────────────────┘
```

| 用户操作 | 前端行为 |
|---|---|
| 点「**链接**」 | 关闭筛选面板，进入**链接消息列表页**，首屏 `GET .../links` |
| 点列表某条 | 关闭列表，`GET .../messages/:messageId/context` 定位到时间线并高亮 |
| 从链接列表返回 | 回到会话时间线，不改变原时间线游标 |

**单选**：同一时刻仅一种筛选视图（标记 **或** 相册 **或** 表情 **或** 链接）。页标题建议 `链接`。

列表 UI 可复用**标记消息列表**组件（非相册网格）。

---

## 3. API

### 3.1 列表

```http
GET /api/v1/conversations/{conversationId}/links
Authorization: Bearer <CHAT_ACCESS_TOKEN>
```

| Query | 类型 | 说明 |
|---|---|---|
| `limit` | number | 可选，默认由服务端配置（通常 50），最大 100 |
| `direction` | string | 可选，`older` / `newer` |
| `cursor` | string | 可选，上一页 `pageInfo.olderCursor` 或 `newerCursor` |
| `snapshotToken` | string | 可选，与时间线相同语义 |
| `participantId` | UUID | 可选，按发送者过滤 |
| `fromDate` / `toDate` | string | 可选，`YYYY-MM-DD`，按 `displayTimezone` |
| `displayTimezone` | string | 可选，IANA 时区 |

成功 `200`：`data` 形状与 `GET .../messages` / `marked-messages` **完全相同**：

```json
{
  "data": {
    "conversationId": "11111111-1111-4111-8111-111111111111",
    "displayTimezone": "Asia/Shanghai",
    "segmentSchemaVersion": 1,
    "items": [
      {
        "id": "44444444-4444-4444-8444-444444444444",
        "timelineSeq": "128",
        "sender": { "participantId": "...", "displayName": "Alice", "isSelf": false },
        "sentAt": "2026-01-01T10:00:00.000Z",
        "sentAtLocal": "2026-01-01 18:00:00",
        "bodyRaw": "看这个 https://example.com/a",
        "segments": [{ "type": "text", "raw": "...", "text": "..." }],
        "annotations": { "actions": [], "statuses": [] },
        "comments": []
      }
    ],
    "pageInfo": {
      "olderCursor": null,
      "newerCursor": null,
      "hasOlder": false,
      "hasNewer": false,
      "snapshotToken": "..."
    }
  },
  "requestId": "..."
}
```

约定（与 §6.1 时间线一致）：

1. **首次不带 `cursor`**：取最新一页；`items` **时间正序**。
2. `pageInfo`：`olderCursor` / `newerCursor` / `hasOlder` / `hasNewer` / `snapshotToken`。
3. **换筛选条件必须清空 `cursor`**；链接列表的 `cursor` **不可**用于 `GET .../messages`、标记列表或相册。
4. `timelineSeq` 为**字符串**。

### 3.2 点击定位

与搜索一致：

```http
GET /api/v1/conversations/{conversationId}/messages/{messageId}/context
```

可选透传列表返回的 `pageInfo.snapshotToken` 与 `displayTimezone`。

---

## 4. 易错点

| 场景 | 处理 |
|---|---|
| 混入图片消息 | 若 `body_raw` 无 `http://`/`https://` 不会入选；图文消息只有正文带链接才出现 |
| 仅 `www.example.com` | **不会**命中 |
| 锁屏 | 与其它会话内容缓存一并清除（见屏锁文档） |
| 实时新消息带链接 | 若用户正在链接页，可 Toast 提示刷新或下拉重载 |

---

## 5. 联调检查清单

- [ ] 筛选顺序：许愿后 **相册 → 表情 → 链接**
- [ ] 点「链接」仅请求 `GET .../links`，不带 `action`/`status`
- [ ] 列表渲染与时间线气泡一致（`segments`）
- [ ] 点击项能 `context` 定位并高亮
- [ ] `cursor` 不与时间线 / 标记列表混用
- [ ] 空状态「暂无链接」

---

## 6. 首屏示例

```http
GET /api/v1/conversations/11111111-1111-4111-8111-111111111111/links?limit=50&displayTimezone=Asia%2FShanghai
Authorization: Bearer eyJ...
```