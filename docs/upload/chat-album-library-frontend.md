# 会话相册 / 表情媒体库 — 前端实现指南

版本：V1.0  
日期：2026-12-14  

关联：

- [chat-conversation-album-frontend.md](./chat-conversation-album-frontend.md)（筛选入口、列表 UI、分页合并）
- [chat-message-images-upload-frontend.md](./chat-message-images-upload-frontend.md)（`message-images` 对话框草稿上传）
- [chat-emoticon-gif-resend-frontend.md](./chat-emoticon-gif-resend-frontend.md)（点列表项直发）
- [chat-emoticon-tab-add-gif-frontend.md](./chat-emoticon-tab-add-gif-frontend.md)（表情 Tab「新增」场景细化）
- [chat-timeline-frontend-integration.md](./chat-timeline-frontend-integration.md)（鉴权信封、`POST .../messages`）

本文档聚焦 **媒体库**：上传进相册/表情但**不发时间线气泡**，以及从库内/列表**复用 `assetKey` 发送**。

---

## 1. 前端要实现的三种发图路径

```text
                    ┌─────────────────────────────────────┐
                    │         用户选图 / 粘贴 GIF          │
                    └─────────────────┬───────────────────┘
                                      │
          ┌───────────────────────────┼───────────────────────────┐
          ▼                           ▼                           ▼
   对话框里发消息              相册 Tab「新增」              表情 Tab「新增」
          │                           │                           │
          ▼                           ▼                           ▼
 POST .../message-images      POST .../library-images     POST .../library-images
          │                           │                           │
          ▼                           └───────────┬───────────────┘
 POST .../messages                            ▼
 (segments + assetKey)              GET .../album 或 .../emoticons
          │                          （时间线仍无气泡）
          ▼                                      │
   时间线有气泡                                   ▼
                                          用户点某项
                                                │
                                                ▼
                                   POST .../messages（仅 assetKey）
                                                │
                                                ▼
                                          时间线有气泡
```

| 路径 | 上传 API | 是否必须立刻 `messages` | 进 album/emoticons | 时间线气泡 |
|---|---|---|---|---|
| 对话框发图 | `message-images` | **是**（正常发消息流程） | 发送成功后由消息聚合 | `messages` 之后 |
| 相册入库 | `library-images` | **否** | 上传成功后（静态图） | 点选直发后 |
| 表情入库 | `library-images` | **否** | 上传成功后（GIF） | 点选直发后 |

**易错点**：相册/表情「新增」必须用 **`library-images`**，不要用 `message-images`。`message-images` 只进 S3，**不会**出现在 `GET .../album` / `emoticons`。

---

## 2. 列表项数据模型（必读）

`GET .../album` 与 `GET .../emoticons` 返回相同形状；每条 `items[]` 用 `source` 区分来源。

### 2.1 消息项（`source === "message"`）

来自时间线已发送消息的 `image` segment。

```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000:0",
  "source": "message",
  "messageId": "550e8400-e29b-41d4-a716-446655440000",
  "segmentIndex": 0,
  "libraryItemId": null,
  "assetKey": "assets/chat/.../media/uuid.jpg",
  "assetUrl": "https://...",
  "sentAtUtc": "2026-02-10T04:00:00Z",
  "sentAtLocal": "2026-02-10T12:00:00",
  "month": "2026-02",
  "participantId": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
}
```

- `id`：`{messageId}:{segmentIndex}`，`segmentIndex` 从 0 起。
- 「查看原消息」：仅此类项可用 `messageId` 调 `GET .../messages/:id/context`。

### 2.2 库项（`source === "library"`）

`library-images` 入库，尚未（或之后）通过直发生成气泡。

```json
{
  "id": "library:660e8400-e29b-41d4-a716-446655440001",
  "source": "library",
  "messageId": null,
  "segmentIndex": null,
  "libraryItemId": "660e8400-e29b-41d4-a716-446655440001",
  "assetKey": "assets/chat/.../media/uuid.gif",
  "assetUrl": "https://...",
  "sentAtUtc": "2026-02-11T08:00:00Z",
  "sentAtLocal": "2026-02-11T16:00:00",
  "month": "2026-02",
  "participantId": "33333333-3333-4333-8333-333333333333"
}
```

- `participantId` 为 `uploaded_by`（上传者）。
- 用户从库项直发并出现在时间线后，同 `assetKey` 会以 **message 项**出现在列表中，库项会被后端去重隐藏。

### 2.3 前端本地类型建议

```ts
type AlbumListItem =
  | {
      source: 'message';
      id: string;
      messageId: string;
      segmentIndex: number;
      libraryItemId: null;
      assetKey: string;
      assetUrl: string | null;
      sentAtUtc: string;
      sentAtLocal: string;
      month: string;
      participantId: string;
    }
  | {
      source: 'library';
      id: string;
      messageId: null;
      segmentIndex: null;
      libraryItemId: string;
      assetKey: string;
      assetUrl: string | null;
      sentAtUtc: string;
      sentAtLocal: string;
      month: string;
      participantId: string;
    };
```

---

## 3. API 速查

鉴权：`Authorization: Bearer <CHAT_ACCESS_TOKEN>`；响应外层信封见主文档 §1.1。

### 3.1 入库上传

```http
POST /api/v1/conversations/{conversationId}/library-images
Content-Type: multipart/form-data
```

| 字段 | 说明 |
|---|---|
| `files` | 推荐，1～9 张 |
| `file` | 兼容单图字段 |

约束：单张 ≤ **10MB**；`image/jpeg` | `image/png` | `image/gif`；任意一张失败则整批拒绝。

成功 **201**，`data` 示例：

```json
{
  "items": [
    {
      "objectKey": "assets/chat/.../media/uuid.gif",
      "assetUrl": "https://...",
      "mimeType": "image/gif",
      "libraryItemId": "660e8400-e29b-41d4-a716-446655440001",
      "id": "library:660e8400-e29b-41d4-a716-446655440001"
    }
  ]
}
```

单张时顶层仍可有 `objectKey`、`assetUrl`、`mimeType`、`libraryItemId`、`id`（与历史 `message-images` 兼容风格一致）。

分流规则（后端列表过滤，上传接口本身不区分 URL）：

| `mimeType` / 后缀 | 出现在 |
|---|---|
| GIF | `GET .../emoticons` |
| jpeg / png | `GET .../album` |

### 3.2 列表（与主文档一致）

| 相册 | `GET .../album?limit=30&displayTimezone=Asia%2FShanghai&cursor=...` |
| 表情 | `GET .../emoticons`（query 同左） |

- 相册 / 表情的 **`cursor` 不可互换**。
- 换会话或换 `displayTimezone` 必须清空 `cursor`。
- v1.3 起列表分页游标与旧版不兼容，发版后 album/emoticons 首屏应不带旧 cursor。

### 3.3 从列表直发（无新接口）

```http
POST /api/v1/conversations/{conversationId}/messages
Idempotency-Key: <uuid>
Content-Type: application/json
```

```json
{
  "clientMessageId": "<uuid>",
  "segments": [
    { "type": "image", "assetKey": "<列表项 assetKey>" }
  ]
}
```

- **不要**再调 `message-images`。
- **不要**把 `assetUrl` 当 `assetKey` 发送。
- 消息项与库项直发请求**完全相同**。

### 3.4 隐藏（仅 OWNER）

| 类型 | 方法 |
|---|---|
| 消息项 | `DELETE .../album/items/{messageId}/{segmentIndex}` |
| 库项 | `DELETE .../album/library-items/{libraryItemId}` |

消息项隐藏后**时间线气泡仍在**；库项隐藏后对象仍可在 S3，仅列表不可见。

---

## 4. 推荐 UI 流程

### 4.1 相册 / 表情页共用组件

| 能力 | 相册 | 表情 |
|---|---|---|
| 列表 API | `/album` | `/emoticons` |
| 「新增」入库 | `library-images`（jpeg/png） | `library-images`（建议前端限制 GIF） |
| 点击项 | 大图预览；可选「发送到聊天」 | 同左；GIF 可自动播放缩略图 |
| 空状态 | 暂无图片 | 暂无表情 |

网格首格 **＋ 新增** → 选文件 / 粘贴 → `library-images` → 刷新列表或乐观插入（用上文的 `id`、`assetUrl`）。

### 4.2 点选发送到聊天（两种产品形态二选一或并存）

1. **立即发送**：点缩略图 / 大图「发送」→ `POST .../messages` → Toast 成功 → 可选跳回时间线滚动到底。  
2. **填入输入框**：把 `assetKey` 记入待发 `segments`，用户点发送时再 `messages`（与多图草稿类似）。

两种形态都**只传 `assetKey`**。

### 4.3 与 WebSocket / 实时

- 库项上传成功：**不会**收到 `message.created`（因为没发消息）。
- 直发成功后：按现有 LIVE 消息逻辑处理 `message.created`。
- 若用户停留在 album/emoticons 页，别人发图/GIF 时仍可 Toast 提示刷新列表（与主文档 §6 一致）。

---

## 5. 参考实现（可拷贝改造）

### 5.1 常量与 FormData

```ts
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_IMAGE_COUNT = 9;
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/gif']);

function appendFilesToFormData(files: File[]): FormData {
  if (files.length === 0 || files.length > MAX_IMAGE_COUNT) {
    throw new Error('图片数量不合法');
  }
  const formData = new FormData();
  for (const file of files) {
    if (!ALLOWED_TYPES.has(file.type)) {
      throw new Error(`不支持的格式：${file.name}`);
    }
    if (file.size > MAX_IMAGE_BYTES) {
      throw new Error(`超过 10MB：${file.name}`);
    }
    formData.append('files', file);
  }
  return formData;
}
```

### 5.2 入库上传

```ts
interface LibraryUploadItem {
  objectKey: string;
  assetUrl: string | null;
  mimeType: string;
  libraryItemId: string;
  id: string;
}

async function uploadToMediaLibrary(
  conversationId: string,
  files: File[],
  accessToken: string,
): Promise<LibraryUploadItem[]> {
  const resp = await fetch(
    `/api/v1/conversations/${conversationId}/library-images`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: appendFilesToFormData(files),
    },
  );
  if (!resp.ok) {
    throw new Error(`入库失败 (${resp.status})`);
  }
  const json = await resp.json();
  return json.data.items as LibraryUploadItem[];
}
```

### 5.3 直发图片 segment

```ts
async function sendImageByAssetKey(params: {
  conversationId: string;
  assetKey: string;
  accessToken: string;
  clientMessageId: string;
  idempotencyKey: string;
}) {
  const resp = await fetch(
    `/api/v1/conversations/${params.conversationId}/messages`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': params.idempotencyKey,
      },
      body: JSON.stringify({
        clientMessageId: params.clientMessageId,
        segments: [{ type: 'image', assetKey: params.assetKey }],
      }),
    },
  );
  if (!resp.ok) {
    throw new Error(`发送失败 (${resp.status})`);
  }
  return resp.json();
}
```

### 5.4 乐观插入库项到网格

上传返回后可不必等整页刷新：

```ts
function libraryUploadToListItem(
  uploaded: LibraryUploadItem,
  uploadedByParticipantId: string,
  displayTimezone: string,
): AlbumListItem {
  const now = new Date();
  const month = formatMonthInTz(now, displayTimezone); // 与产品日期规范一致
  return {
    source: 'library',
    id: uploaded.id,
    messageId: null,
    segmentIndex: null,
    libraryItemId: uploaded.libraryItemId,
    assetKey: uploaded.objectKey,
    assetUrl: uploaded.assetUrl,
    sentAtUtc: now.toISOString(),
    sentAtLocal: formatLocalInTz(now, displayTimezone),
    month,
    participantId: uploadedByParticipantId,
  };
}
```

插入到当前 `months` 对应月份分组头部；若与分页游标逻辑冲突，更稳妥是 **入库成功后 `cursor = null` 重拉首屏**。

### 5.5 隐藏

```ts
async function hideAlbumListItem(
  conversationId: string,
  item: AlbumListItem,
  accessToken: string,
) {
  const path =
    item.source === 'message'
      ? `/api/v1/conversations/${conversationId}/album/items/${item.messageId}/${item.segmentIndex}`
      : `/api/v1/conversations/${conversationId}/album/library-items/${item.libraryItemId}`;

  const resp = await fetch(path, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!resp.ok && resp.status !== 200) {
    throw new Error(`隐藏失败 (${resp.status})`);
  }
  // 本地按 item.id 从 months / flatItems 移除
}
```

---

## 6. 错误与边界

| HTTP | 场景 | 前端建议 |
|---|---|---|
| 400 | 未选文件、超过 9 张、非法格式 | 选图阶段前置校验 |
| 413 | 单张超过 10MB | 提示压缩或换图 |
| 403 | 非会话成员 / 非 OWNER 隐藏 | 隐藏按钮仅 OWNER |
| 404 | 直发时 `assetKey` 对象不存在 | 提示「图片已失效」，刷新列表 |
| 401 | Token 过期 | 重新登录，清空 album/emoticons 缓存与 cursor |

`assetUrl` 随 Token 剩余时间签名；长时间停留预览页失败时，用**当前列表接口**重拉以刷新 URL。

---

## 7. 联调检查清单

- [ ] 表情/相册「新增」走 `library-images`，上传后列表可见、**时间线无新气泡**
- [ ] 对话框发图仍走 `message-images` → `messages`，未误用 `library-images`
- [ ] 列表项识别 `source`；库项无「查看原消息」
- [ ] 点任意列表项（message / library）直发：仅 `messages` + `assetKey`，无 `message-images`
- [ ] GIF 只在 emoticons；静态图只在 album
- [ ] OWNER 隐藏 message 项与 library 项走不同 DELETE
- [ ] album 与 emoticons 的 `cursor`、`displayTimezone` 各自独立维护

---

## 8. 相关文档索引

| 文档 | 内容 |
|---|---|
| [chat-conversation-album-frontend.md](./chat-conversation-album-frontend.md) | 筛选入口、月份合并分页、大图器 |
| [chat-emoticon-tab-add-gif-frontend.md](./chat-emoticon-tab-add-gif-frontend.md) | 表情 Tab 新增 GIF 专项 |
| [chat-emoticon-gif-resend-frontend.md](./chat-emoticon-gif-resend-frontend.md) | 直发交互与错误处理 |
| [chat-message-images-upload-frontend.md](./chat-message-images-upload-frontend.md) | 对话框 `message-images` 细节 |