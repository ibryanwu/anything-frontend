# 对话内消息搜索（Search Drawer）前端对接文档

## 1. 功能概述与交互流程

在对话页顶部工具栏中，**「过滤」按钮后面新增一个「搜索」图标按钮**，用于按关键词模糊查询当前对话内的历史消息，并支持点击结果快速定位到当时的消息上下文。

### 完整交互路径

1. **打开搜索抽屉**：点击对话顶部工具栏「过滤」按钮右侧的 **搜索图标**，弹出搜索 `Drawer`（建议右侧抽屉，移动端可全屏或底部抽屉），打开时自动聚焦顶部搜索输入框。
2. **输入关键词搜索**：
   - Drawer 顶部放置搜索输入框（带搜索图标、清除按钮）。
   - 输入内容后通过防抖（建议 `300ms`）或按 `Enter` 触发搜索请求；清空输入时清空结果列表。
   - 支持**模糊查询**及**多关键词空格分词**（例如输入 `周末 电影`，可命中 `"这周末一起去看电影吧"`，大小写不敏感、顺序不限）。
3. **下方展示搜索结果**：
   - 列表按消息时间倒序展示（最新命中的在最上方）。
   - 每条结果建议展示：发送者头像与昵称、发送时间（`sentAtLocal`）、命中摘要（`snippet`，前端对关键词做高亮）。
   - 支持列表底部滚动加载更多（`pageInfo.hasMore` + `pageInfo.nextCursor`）。
4. **点击结果定位到当时的消息**：
   - 点击某条搜索结果后，关闭（或收起）搜索 Drawer。
   - 在对话时间线中定位并滚动到该消息，给予短暂高亮提示（例如背景闪动 1.5s～2s）。
   - 定位后支持继续向上/向下滚动加载更早或更新的上下文消息。

---

## 2. 后端接口说明

所有接口均挂载在 `/chat-timeline` 下，需携带聊天模块鉴权头：

```http
Authorization: Bearer <chatAccessToken>
```

### 2.1 搜索对话内消息

```http
GET /chat-timeline/conversations/:id/search
```

#### Query 参数

| 参数 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `q` | string | 是 | 搜索关键词，1～200 字符（纯空格会返回 400）。支持模糊匹配与空格分隔的多关键词（最多 8 个词，AND 关系） |
| `limit` | number | 否 | 每页条数，`1..100`，默认由服务端配置（通常 20） |
| `cursor` | string | 否 | 下一页游标，传上一页返回的 `pageInfo.nextCursor` |
| `snapshotToken` | string | 否 | 快照令牌，首次不传，后续翻页或跳转上下文可透传 |
| `participantId` | UUID | 否 | 可选，按发送者过滤 |
| `fromDate` | string | 否 | 可选，起始日期 `YYYY-MM-DD` |
| `toDate` | string | 否 | 可选，结束日期 `YYYY-MM-DD` |
| `displayTimezone` | string | 否 | 可选，IANA 时区（如 `Asia/Shanghai`） |
| `action` | string | 否 | 可选，动作过滤（CSV，如 `PIN,FAVORITE`） |
| `status` | string | 否 | 可选，状态过滤（CSV，如 `IMPORTANT,TODO`） |

#### 响应示例

```json
{
  "conversationId": "11111111-1111-4111-8111-111111111111",
  "displayTimezone": "Asia/Shanghai",
  "items": [
    {
      "id": "44444444-4444-4444-8444-444444444444",
      "timelineSeq": "128",
      "sender": {
        "participantId": "33333333-3333-4333-8333-333333333333",
        "displayName": "Alice",
        "givenName": "Alice",
        "avatarUrl": "https://...",
        "isSelf": false
      },
      "sentAt": "2026-01-01T10:00:00.000Z",
      "sentAtLocal": "2026-01-01 18:00:00",
      "timePrecision": "SECOND",
      "dateKey": "2026-01-01",
      "bodyRaw": "这周末去看电影吧",
      "snippet": "这周末去看电影吧",
      "segments": [{ "type": "text", "text": "这周末去看电影吧" }],
      "emojiDictionaryVersion": "v1",
      "orderingWarnings": [],
      "sourceCount": 1,
      "annotations": { "actions": [], "statuses": [], "commentCount": 0 },
      "comments": []
    }
  ],
  "pageInfo": {
    "nextCursor": "opaque-cursor-string-or-null",
    "hasMore": false,
    "snapshotToken": "opaque-snapshot-token"
  }
}
```

> 说明：`snippet` 为纯文本摘要（不包含 HTML 标签），最长约 160 字符，前后超出部分带 `…`。

---

### 2.2 获取目标消息上下文（点击定位）

```http
GET /chat-timeline/conversations/:id/messages/:messageId/context
```

#### Query 参数

| 参数 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `before` | number | 否 | 锚点消息之前（更早）的条数，`0..50`，默认 `20` |
| `after` | number | 否 | 锚点消息之后（更新）的条数，`0..50`，默认 `20` |
| `displayTimezone` | string | 否 | 可选，IANA 时区 |
| `snapshotToken` | string | 否 | 可选，透传搜索结果中的 `pageInfo.snapshotToken` |

#### 响应示例

```json
{
  "conversationId": "11111111-1111-4111-8111-111111111111",
  "anchorMessageId": "44444444-4444-4444-8444-444444444444",
  "displayTimezone": "Asia/Shanghai",
  "segmentSchemaVersion": 1,
  "items": [
    /* 按时间升序排列：[...before 条更早消息, 锚点消息, ...after 条更新消息] */
  ],
  "pageInfo": {
    "olderCursor": "opaque-timeline-cursor-or-null",
    "newerCursor": "opaque-timeline-cursor-or-null",
    "hasOlder": true,
    "hasNewer": true,
    "snapshotToken": "opaque-snapshot-token"
  }
}
```

---

### 2.3 定位后继续双向滚动加载

`/context` 返回的 `olderCursor` / `newerCursor` 与时间线接口完全兼容，直接传给：

```http
GET /chat-timeline/conversations/:id/messages?direction=older&cursor=<olderCursor>
GET /chat-timeline/conversations/:id/messages?direction=newer&cursor=<newerCursor>
```

---

## 3. 前端实现要点

### 3.1 工具栏入口与 Drawer 结构

- **位置**：对话顶部栏「过滤」按钮紧邻右侧，增加搜索图标按钮（如 `SearchOutlined` / 放大镜图标，带 `title="搜索聊天记录"`）。
- **Drawer 布局**：
  - **Header / 顶部固定区**：搜索输入框（`placeholder="搜索聊天记录，多个关键词用空格分隔"`），支持一键清空和回车触发。
  - **Body / 滚动结果区**：
    - 未输入时：显示提示文案（如“输入关键词搜索当前对话消息”）。
    - 加载中：显示骨架屏或 Loading。
    - 无结果时：显示空态（如“未找到相关消息”）。
    - 有结果时：渲染结果列表，底部若 `hasMore === true` 显示「加载更多」或触底自动加载下一页。

### 3.2 防抖与请求竞态处理

- 输入变化时做 `300ms` 防抖；关键词变化时重置 `items`、`nextCursor`、`hasMore`。
- 使用 `AbortController` 取消上一次未完成的搜索请求（或维护递增 `requestId` 丢弃过期响应），防止慢请求覆盖新关键词的结果。

### 3.3 关键词安全高亮

后端 `snippet` 返回纯文本，前端按空格拆词并做正则转义后拆分为文本片段渲染（不要直接 `dangerouslySetInnerHTML` 拼接原始字符串，避免 XSS）：

```ts
function splitHighlightParts(text: string, query: string): Array<{ text: string; hit: boolean }> {
  const terms = [...new Set(query.trim().split(/\s+/).filter(Boolean))].slice(0, 8);
  if (terms.length === 0) return [{ text, hit: false }];

  const escaped = terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const regex = new RegExp(`(${escaped.join('|')})`, 'gi');

  return text
    .split(regex)
    .filter(Boolean)
    .map((part) => ({
      text: part,
      hit: terms.some((t) => t.toLowerCase() === part.toLowerCase()),
    }));
}
```

### 3.4 点击结果定位逻辑

```ts
async function handleSelectSearchResult(
  conversationId: string,
  messageId: string,
  snapshotToken?: string,
) {
  // 1. 关闭搜索 Drawer
  closeSearchDrawer();

  // 2. 若目标消息已在当前时间线列表中，直接滚动并高亮，无需请求接口
  if (hasMessageInCurrentTimeline(messageId)) {
    scrollToMessageAndHighlight(messageId);
    return;
  }

  // 3. 否则请求 /context 加载该消息前后上下文
  const res = await fetchMessageContext(conversationId, messageId, {
    before: 20,
    after: 20,
    snapshotToken,
  });

  // 4. 用上下文窗口替换当前时间线数据，并更新双向分页游标
  replaceTimelineState({
    items: res.items,
    olderCursor: res.pageInfo.olderCursor,
    newerCursor: res.pageInfo.newerCursor,
    hasOlder: res.pageInfo.hasOlder,
    hasNewer: res.pageInfo.hasNewer,
    snapshotToken: res.pageInfo.snapshotToken,
  });

  // 5. 等待列表渲染完成后滚动到锚点消息并高亮
  requestAnimationFrame(() => {
    scrollToMessageAndHighlight(res.anchorMessageId);
  });
}
```

> 提示：如果当前对话处于“过滤模式”（例如按标记或日期筛选），点击搜索结果跳转 `/context` 时建议先清除或提示退出当前过滤条件，因为 `/context` 返回的是完整时间线上下文。

### 3.5 异常与边界处理

| 场景 | 后端状态码 | 前端处理建议 |
| --- | --- | --- |
| 输入纯空格 | `400 VALIDATION_FAILED` | 前端提前拦截，不发请求 |
| 点击的消息已被软删除 | `404 NOT_FOUND` | Toast 提示“该消息已被删除” |
| 游标过期或筛选条件变更 | `400 VALIDATION_FAILED` | 清空 `cursor` 重新从第一页搜索 |
| 切换对话 | — | 自动关闭搜索 Drawer 并重置搜索词与结果 |
