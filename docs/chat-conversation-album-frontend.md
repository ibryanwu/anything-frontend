# 会话相册 / 表情 — 前端对接说明

版本：V1.3  
日期：2026-12-14  
关联：[chat-timeline-frontend-integration.md](./chat-timeline-frontend-integration.md)（鉴权、信封、消息 `segments`、图片上传）

**媒体库（`library-images` 入库、直发、与 `message-images` 区分）**：见专项 [chat-album-library-frontend.md](./chat-album-library-frontend.md)。

---

## 1. 产品语义

| 项 | 相册 | 表情 |
|---|---|---|
| 名称 | **相册**（会话内**静态图片**库） | **表情**（会话内 **GIF 动图**库） |
| 范围 | **已发送消息** / 库内且 `imageKind=photo`（含历史非 GIF） | **已发送消息** / 库内且 `imageKind=emoticon`（含历史 GIF 与表情 Tab 上传的静态图） |
| 不含 | GIF；对话框 `message-images` 草稿（未入库）；已隐藏项 | 静态图；`message-images` 草稿；已隐藏项 |
| 列表 | `GET .../album` | `GET .../emoticons` |
| 入库上传 | `POST .../library-images`（**不发**时间线气泡） | 同左（GIF 自动进表情） |
| 权限 | 会话 OWNER / MEMBER | 同左 |
| 排序 / 分组 | 新 → 旧；按 `YYYY-MM` 分组 | 同左（响应形状与相册一致） |

二者与「许愿 / 重要 / 待办」等 **标记筛选**共用会话顶栏 **「筛选」** 入口，但数据接口不同：标记走 `marked-messages`，相册 / 表情走本文接口。

---

## 2. 入口与信息架构（必做）

在 **会话详情顶栏** 点开 **「筛选」**。面板/抽屉中，标记项之后按固定顺序追加 **「相册」**，再紧跟 **「表情」**（表情在相册后面，二者为末两项）：

```text
┌─ 筛选 ─────────────────────┐
│  ○ 重要                    │
│  ○ 待办                    │
│  ○ 收藏                    │
│  ○ 点赞                    │
│  ○ 许愿                    │
│  ─────────────────────────  │
│  ○ 相册                    │
│  ○ 表情          ← 紧跟相册 │
└────────────────────────────┘
```

交互约定：

| 用户操作 | 前端行为 |
|---|---|
| 点「重要 / 待办 / … / 许愿」 | 保持现有逻辑（如 `GET .../marked-messages?mark=...`），进入**标记消息列表** |
| 点「**相册**」 | 关闭筛选面板，进入**相册页**，首屏请求 `GET .../album` |
| 点「**表情**」 | 关闭筛选面板，进入**表情页**，首屏请求 `GET .../emoticons` |
| 从相册 / 表情返回 | 回到会话时间线，不改变原时间线游标 |

**单选**：同一时刻只允许一种筛选视图（标记列表 **或** 相册 **或** 表情）。再次打开筛选可切换。

页标题：相册页用 `相册`；表情页用 `表情`。副标题可展示会话名。

实现提示：相册与表情可复用同一套网格 / 分页 / 大图组件，仅切换 API base path 与空状态文案（「暂无图片」vs「暂无表情」）。**不要**混用两边的 `cursor`。

---

## 3. API

### 3.1 列表（按月分组 + 游标分页）

```http
GET /api/v1/conversations/{conversationId}/album
Authorization: Bearer <CHAT_ACCESS_TOKEN>
```

| Query | 类型 | 说明 |
|---|---|---|
| `limit` | number | 可选，默认 **30**，范围 1～100；表示**图片条数**（非月份数） |
| `cursor` | string | 可选，上一页响应的 `nextCursor`；**换会话 / 换 `displayTimezone` 必须清空** |
| `displayTimezone` | string | 可选，IANA 时区；不传则用会话 `sourceTimezone`，无效时后端回退 `Asia/Shanghai` |

成功 `200`（外层信封见主文档 §1.1，`data` 如下）：

```json
{
  "data": {
    "displayTimezone": "Asia/Shanghai",
    "hasMore": true,
    "nextCursor": "<opaque>",
    "months": [
      {
        "month": "2026-02",
        "items": [
          {
            "id": "550e8400-e29b-41d4-a716-446655440000:0",
            "messageId": "550e8400-e29b-41d4-a716-446655440000",
            "segmentIndex": 0,
            "assetKey": "assets/chat/{owner}/{conversationId}/media/{uuid}.jpg",
            "assetUrl": "https://...",
            "sentAtUtc": "2026-02-10T04:00:00Z",
            "sentAtLocal": "2026-02-10T12:00:00",
            "month": "2026-02",
            "participantId": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
          }
        ]
      },
      {
        "month": "2026-01",
        "items": []
      }
    ]
  },
  "requestId": "..."
}
```

字段说明：

| 字段 | 说明 |
|---|---|
| `months[].month` | 分组键 `YYYY-MM`，按**时间倒序**出现在数组中（新月份在前） |
| `items[].source` | `"message"`（来自时间线消息）或 `"library"`（仅入库、未发气泡） |
| `items[].id` | 消息项：`{messageId}:{segmentIndex}`；库项：`library:{libraryItemId}` |
| `items[].messageId` / `segmentIndex` | 仅 `source=message` 时有值；库项为 `null` |
| `items[].libraryItemId` | 仅 `source=library` 时有值 |
| `items[].assetKey` | 预览与**直发**均使用此键（见 resend 文档）；不要用 `assetUrl` 当发送参数 |
| `items[].assetUrl` | **短时签名 URL** 用于 `<img src>` |
| `hasMore` / `nextCursor` | 分页游标（v1.3 起与旧版不兼容，换会话/时区须清空） |

常见错误：

| HTTP | `code` | 场景 |
|---|---|---|
| 400 | `VALIDATION_FAILED` | `displayTimezone` 非法；`cursor` 过期、篡改、会话不匹配或与当前 `displayTimezone` 不一致 |
| 401 | `TOKEN_EXPIRED` 等 | 需重新登录 |
| 404 | `NOT_FOUND` | 非成员或会话不存在 |

### 3.2 表情（GIF 动图）

GIF（`mimeType: image/gif` 或 `assetKey` 以 `.gif` 结尾）**不算相册图片**，单独接口返回，响应形状与相册相同（按月分组 + 游标分页）：

```http
GET /api/v1/conversations/{conversationId}/emoticons
Authorization: Bearer <CHAT_ACCESS_TOKEN>
```

Query 参数与相册一致：`limit` / `cursor` / `displayTimezone`。`cursor` 与相册 **不可混用**。

点击表情 GIF **直接发成消息**（复用 `assetKey`、无需再上传）：见 [chat-emoticon-gif-resend-frontend.md](./chat-emoticon-gif-resend-frontend.md)。

表情 Tab **「新增」** 入库 GIF（**不发气泡**）：见 [chat-emoticon-tab-add-gif-frontend.md](./chat-emoticon-tab-add-gif-frontend.md)。

### 3.3 入库上传（相册 / 表情，不发时间线）

把图片/GIF **写入会话媒体库**，时间线**不出现**气泡。上传成功后即可在 `GET .../album` 或 `GET .../emoticons` 中看到（按 MIME / 后缀分流）。

```http
POST /api/v1/conversations/{conversationId}/library-images
Authorization: Bearer <CHAT_ACCESS_TOKEN>
Content-Type: multipart/form-data
```

表单字段与 [chat-message-images-upload-frontend.md](./chat-message-images-upload-frontend.md) 相同（`files` / `file`，1～9 张，单张 ≤10MB，jpeg/png/gif）。权限：会话 OWNER / MEMBER。

成功 `201`（`data` 示例，单张时顶层兼容同名字段）：

```json
{
  "items": [
    {
      "objectKey": "assets/chat/.../media/uuid.gif",
      "assetUrl": "https://...",
      "mimeType": "image/gif",
      "libraryItemId": "550e8400-e29b-41d4-a716-446655440000",
      "id": "library:550e8400-e29b-41d4-a716-446655440000"
    }
  ]
}
```

| 对比 | `POST .../message-images` | `POST .../library-images` |
|---|---|---|
| 用途 | 对话框发图**草稿** | 相册/表情 Tab **入库** |
| 进 album/emoticons | 否（除非再发消息或走 library） | **是** |
| 时间线气泡 | 仅在你 `POST .../messages` 之后 | **否**（直到用户点选直发） |
| 点选发送 | `objectKey` → `POST .../messages` | 同左，用返回的 `objectKey` / 列表的 `assetKey` |

### 3.4 隐藏单张（仅相册 / 表情）

从相册或表情列表中**隐藏单张图片/GIF**。只影响相册与表情列表，**时间线气泡里这张图仍可见**；不等于隐藏整条消息。

```http
DELETE /api/v1/conversations/{conversationId}/album/items/{messageId}/{segmentIndex}
Authorization: Bearer <CHAT_ACCESS_TOKEN>
```

| Path | 说明 |
|---|---|
| `messageId` | 列表项里的 `messageId`（UUID） |
| `segmentIndex` | 列表项里的 `segmentIndex`（**0 起**整数，与 `id` 中冒号后数字一致） |

成功 `200`：

```json
{
  "data": {
    "id": "550e8400-e29b-41d4-a716-446655440000:0",
    "hidden": true
  }
}
```

| HTTP | `code` | 场景 |
|---|---|---|
| 200 | — | 本次隐藏成功，或该张此前已隐藏（幂等） |
| 403 | `FORBIDDEN` | 当前用户非 OWNER |
| 404 | `NOT_FOUND` | 消息不存在 / 已整条隐藏，或该下标不是有效 image segment |
| 400 | `VALIDATION_FAILED` | `segmentIndex` 非法 |

交互建议：

| 场景 | 建议 |
|---|---|
| 入口 | 相册 / 表情 **大图预览** 或缩略图长按菜单 →「隐藏」（仅 **OWNER** 可见） |
| 确认 | 建议二次确认；文案写清「仅从相册/表情移除，聊天记录仍保留」 |
| 成功后 | 从本地 `months` / `flatItems` 按 `id` 剔除；若当前大图已隐藏，关闭或切到相邻项 |
| MEMBER | 不展示隐藏入口 |
| 与整条消息隐藏 | 若要全员时间线也看不到，仍用 `DELETE .../messages/{messageId}` |

**库内项**（`source=library`）隐藏：

```http
DELETE /api/v1/conversations/{conversationId}/album/library-items/{libraryItemId}
Authorization: Bearer <CHAT_ACCESS_TOKEN>
```

成功 `200`：`{ "id": "library:{libraryItemId}", "hidden": true }`（幂等）。仅 **OWNER**。

本期无「撤销隐藏」API。

### 3.5 图片来源（与发送流程的关系）

**消息图**：静态图/GIF 已作为 segment 出现在已发送消息中（含导入历史、LIVE 发送）。

**库内图**：`POST .../library-images` 写入；若同 `assetKey` 后来又出现在消息里，列表只展示**消息项**（不重复）。

对话框发图仍可用 `message-images` → `messages`；与入库并行存在，见 §3.3 对比表。

**经时间线进入列表**：`message-images` → `messages`（见主文档 §2.2.2）。导入进时间线的历史消息含图片 segment 时同样会出现。

---

## 4. 相册 / 表情页 UI

相册与表情页布局、分页、大图逻辑相同；差异仅在数据源与文案。

### 4.1 布局

推荐 **瀑布流或等宽网格**（3～4 列随屏宽），结构：

```text
2026年2月
[缩略图][缩略图][缩略图]
2026年1月
[缩略图][缩略图]
…
（滚动到底 → 自动加载更多）
```

- 月份标题：将 `month`（`2026-02`）格式化为 `2026年2月` 或 `2026-02`（与 App 日期文案规范一致即可）。  
- 缩略图：使用 `assetUrl`，`object-fit: cover`，统一圆角；`assetUrl === null` 时显示占位图。表情页缩略图建议允许 GIF **自动播放**（或静止封面 + 角标），与气泡内 GIF 体验一致即可。  
- **空状态**：`months` 为空且 `hasMore === false` → 相册「暂无图片」/ 表情「暂无表情」。  
- **加载更多**：`hasMore === true` 时用**当前页自己的** `nextCursor` 请求下一页；请求期间防重复点击。

### 4.2 分页与月份合并（必做）

后端按**当前页**返回 `months` 数组。翻页后若 **下一页第一个 `month` 与上一页最后一个 `month` 相同**，前端须 **合并到同一月份标题下**（把 `items` 接到上一组后面），勿重复显示两个「2026年2月」标题。

伪代码：

```typescript
function appendAlbumPage(
  prev: MonthGroup[],
  next: MonthGroup[],
): MonthGroup[] {
  if (prev.length === 0) return next;
  if (next.length === 0) return prev;

  const head = next[0]!;
  const tail = prev.at(-1)!;

  if (tail.month === head.month) {
    return [
      ...prev.slice(0, -1),
      { month: tail.month, items: [...tail.items, ...head.items] },
      ...next.slice(1),
    ];
  }

  return [...prev, ...next];
}
```

客户端维护**扁平图片列表**（按接口顺序：新→旧）便于大图器左右切换时，可在每次合并 `months` 后同步 `flatItems = months.flatMap(m => m.items)`。

### 4.3 大图预览（必做）

点击任意缩略图 → 打开 **全屏大图层**（Lightbox / Image Viewer）：

| 能力 | 建议 |
|---|---|
| 展示 | 当前项 `assetUrl` 大图，`object-fit: contain`，支持双指缩放（移动端） |
| 左右滑 | 在**已加载的 `flatItems`** 内切换上一张 / 下一张 |
| 关闭 | 点击遮罩、关闭按钮或系统返回 |
| 加载失败 | 签名过期或网络错误 → 提示「图片加载失败」/「表情加载失败」，可提供「刷新」重新拉取当前页 |
| 可选增强 | 底部展示 `sentAtLocal`；按钮「查看原消息」→ 用 `messageId` 调 `GET .../messages/:messageId/context` 跳回时间线（见主文档 §6.3） |

大图器 **不要** 用 `assetKey` 自行拼 CDN；与气泡内图片一致，一律用接口返回的 `assetUrl`。

多图同一条消息：`segmentIndex` 不同会得到多个 `id`，在时间线上为同一条消息的多个 `image` segment，大图切换时正常当作多张独立缩略图即可。

---

## 5. 时区与 Token

1. **`displayTimezone`**：与会话时间线保持一致（建议读会话详情里的展示时区或用户设置）。相册 / 表情首屏与加载更多必须使用**同一** `displayTimezone`，否则 `cursor` 会 `400`。  
2. **`assetUrl` 有效期**：不超过当前 `CHAT_ACCESS_TOKEN` 剩余时间。长时间停留可能加载失败 → 重新请求当前列表页以刷新签名 URL。  
3. **登录过期**：任意接口 `401` → 按主文档要求重新登录，清空本地相册 / 表情缓存与各自 `cursor`。

---

## 6. 与实时、隐藏消息的协同

| 事件 | 处理 |
|---|---|
| 收到 `message.created` 且含静态图 / GIF segment | 若用户正在对应页，可 Toast「有新图片」/「有新表情」并提示刷新；乐观插入时按是否 GIF 写入相册或表情列表 |
| OWNER 隐藏消息 | 该消息对应项应从相册 **与** 表情列表消失；可刷新，或监听 `message.deleted` 后按 `messageId` 剔除 |
| OWNER 隐藏单张（消息项 / 库项） | 按 `source` 调对应 DELETE；消息项隐藏后时间线气泡仍保留 |
| 仅上传未发送 | 两边都不出现 |

---

## 7. 联调检查清单

- [ ] 点「筛选」：标记项之后顺序为 **相册 → 表情**（表情紧跟相册）  
- [ ] 点「相册」→ `GET .../album?limit=30`；点「表情」→ `GET .../emoticons?limit=30`  
- [ ] 两边滚动加载均带上各自 `cursor` + 相同 `displayTimezone`  
- [ ] 相册不含 GIF；表情只含 GIF；两边 `cursor` 不可互换  
- [ ] `library-images` 入库后 album/emoticons 可见且时间线无气泡  
- [ ] 点库内/已有项 `assetKey` 直发，无重复上传  
- [ ] OWNER 可隐藏消息项与库项  
- [ ] MEMBER 无隐藏入口；调用返回 `403`  
- [ ] 跨页同月分组合并正确  
- [ ] 点击缩略图全屏预览，可左右滑已加载项  
- [ ] `assetUrl` 失效后可重新拉列表恢复  
- [ ] 隐藏消息的项不再出现；未发送的仅上传对象不出现  

---

## 8. 参考：首屏请求示例

相册：

```http
GET /api/v1/conversations/11111111-1111-4111-8111-111111111111/album?limit=30&displayTimezone=Asia%2FShanghai
Authorization: Bearer eyJ...
```

表情：

```http
GET /api/v1/conversations/11111111-1111-4111-8111-111111111111/emoticons?limit=30&displayTimezone=Asia%2FShanghai
Authorization: Bearer eyJ...
```

加载更多时在对应路径上带上上一页的 `nextCursor`（相册 cursor 勿带到表情，反之亦然）。