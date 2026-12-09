# 会话相册 — 前端对接说明

版本：V1.0  
日期：2026-12-09  
关联：[chat-timeline-frontend-integration.md](./chat-timeline-frontend-integration.md)（鉴权、信封、消息 `segments`、图片上传）

---

## 1. 产品语义

| 项 | 说明 |
|---|---|
| 名称 | **相册**（会话内全部已发送图片的聚合浏览） |
| 范围 | 当前会话内、**已写入时间线**且未隐藏的消息中，`segments` 里 `type: "image"` 的每一张图（含导入历史与 LIVE 发送） |
| 不含 | 仅上传未发送的 `message-images` 临时对象；OWNER 已隐藏的消息及其图片 |
| 权限 | 会话 **OWNER / MEMBER** 均可查看（须为会话成员） |
| 排序 | 按图片所属消息时间 **新 → 旧**；UI 按 **`YYYY-MM` 月份分组**展示（组内同样新 → 旧） |

相册与「许愿 / 重要 / 待办」等 **标记筛选**共用会话顶栏 **「筛选」** 入口，但数据接口不同：标记走 `marked-messages`，相册走本文 **`GET .../album`**。

---

## 2. 入口与信息架构（必做）

在 **会话详情顶栏** 提供 **「筛选」**（或与现有筛选同入口）。展开后面板/抽屉中，筛选项顺序建议与标记列表一致，并在 **「许愿」之后追加最后一项「相册」**：

```text
┌─ 筛选 ─────────────────────┐
│  ○ 重要                    │
│  ○ 待办                    │
│  ○ 收藏                    │
│  ○ 点赞                    │
│  ○ 许愿                    │
│  ─────────────────────────  │
│  ○ 相册          ← 固定末项 │
└────────────────────────────┘
```

交互约定：

| 用户操作 | 前端行为 |
|---|---|
| 点「重要 / 待办 / … / 许愿」 | 保持现有逻辑（如 `GET .../marked-messages?mark=...`），进入**标记消息列表** |
| 点「**相册**」 | 关闭筛选面板，进入**相册页**（全屏或会话子路由均可），首屏请求相册 API |
| 从相册返回 | 回到会话时间线，不改变原时间线游标 |

**单选**：同一时刻只允许一种筛选视图（标记列表 **或** 相册），避免与标记列表状态打架。再次打开筛选可切换。

相册页标题建议：`相册` 或 `会话相册`；副标题可展示会话名。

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
| `items[].id` | 稳定唯一键：`{messageId}:{segmentIndex}`，`segmentIndex` 为 **0 起**，对应消息 `segments` 数组下标 |
| `items[].assetUrl` | **短时签名 URL**，可直接用于 `<img src>`；过期策略与聊天 Token 剩余时间相关（见 §5） |
| `items[].messageId` | 跳转时间线、上下文定位时使用 |
| `hasMore` / `nextCursor` | 是否还有更早图片；加载更多时原样带上当前 `displayTimezone` |

常见错误：

| HTTP | `code` | 场景 |
|---|---|---|
| 400 | `VALIDATION_FAILED` | `displayTimezone` 非法；`cursor` 过期、篡改、会话不匹配或与当前 `displayTimezone` 不一致 |
| 401 | `TOKEN_EXPIRED` 等 | 需重新登录 |
| 404 | `NOT_FOUND` | 非成员或会话不存在 |

### 3.2 图片来源（与发送流程的关系）

图片进入相册的前提：该图已作为 **`type: "image"` segment** 出现在某条**已发送**消息中。

1. `POST /api/v1/conversations/:id/message-images` 上传（见主文档 §2.2.2）  
2. `POST /api/v1/conversations/:id/messages` 携带 `segments` 或 `imageKeys` 发出消息  

导入批次提交进时间线的历史消息，只要 `segments` 含图片，同样会出现在相册中。

---

## 4. 相册页 UI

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
- 缩略图：使用 `assetUrl`，`object-fit: cover`，统一圆角；`assetUrl === null` 时显示占位图。  
- **空状态**：`months` 为空且 `hasMore === false` →「暂无图片」。  
- **加载更多**：`hasMore === true` 时用 `nextCursor` 请求下一页；请求期间防重复点击。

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
| 加载失败 | 签名过期或网络错误 → 提示「图片加载失败」，可提供「刷新」重新拉取当前相册页 |
| 可选增强 | 底部展示 `sentAtLocal`；按钮「查看原消息」→ 用 `messageId` 调 `GET .../messages/:messageId/context` 跳回时间线（见主文档 §6.3） |

大图器 **不要** 用 `assetKey` 自行拼 CDN；与气泡内图片一致，一律用接口返回的 `assetUrl`。

多图同一条消息：`segmentIndex` 不同会得到多个 `id`，在时间线上为同一条消息的多个 `image` segment，大图切换时正常当作多张独立缩略图即可。

---

## 5. 时区与 Token

1. **`displayTimezone`**：与会话时间线保持一致（建议读会话详情里的展示时区或用户设置）。相册首屏与加载更多必须使用**同一** `displayTimezone`，否则 `cursor` 会 `400`。  
2. **`assetUrl` 有效期**：不超过当前 `CHAT_ACCESS_TOKEN` 剩余时间。用户长时间停留在相册页可能看图失败 → 重新请求相册列表（或仅重拉当前页）以刷新签名 URL。  
3. **登录过期**：任意接口 `401` → 按主文档要求重新登录，清空本地相册缓存与 `cursor`。

---

## 6. 与实时、隐藏消息的协同

| 事件 | 相册侧处理 |
|---|---|
| 收到 `message.created` 且含图片 segment | 若用户正在相册页，可 Toast「有新图片」并提示刷新；或乐观在首月插入（需自行解析 WS payload 中的 `segments`，与 API 形状对齐） |
| OWNER 隐藏消息 | 该消息对应图片应从相册消失；可依赖用户刷新，或监听 `message.deleted` 后本地按 `messageId` 剔除 |
| 仅上传未发送 | 不出现在相册，无需处理 |

---

## 7. 联调检查清单

- [ ] 筛选抽屉中「相册」在「许愿」**之后**且为标记类最后一项  
- [ ] 首屏 `GET .../album?limit=30`，滚动加载 `cursor` + 相同 `displayTimezone`  
- [ ] 跨页同月分组合并正确  
- [ ] 点击缩略图全屏大图，可左右滑已加载图片  
- [ ] `assetUrl` 失效后可重新拉列表恢复  
- [ ] 隐藏消息的图片不再出现  
- [ ] 未发送的仅上传图片不出现  

---

## 8. 参考：首屏请求示例

```http
GET /api/v1/conversations/11111111-1111-4111-8111-111111111111/album?limit=30&displayTimezone=Asia%2FShanghai
Authorization: Bearer eyJ...
```

加载更多：

```http
GET /api/v1/conversations/11111111-1111-4111-8111-111111111111/album?limit=30&displayTimezone=Asia%2FShanghai&cursor=eyJ...
Authorization: Bearer eyJ...
```