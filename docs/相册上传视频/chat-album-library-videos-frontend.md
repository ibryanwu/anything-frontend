# 会话相册视频入库（不发气泡）— 前端对接说明

版本：V1.0  
日期：2026-12-24  

关联：

- [chat-conversation-album-frontend.md](./chat-conversation-album-frontend.md)（相册列表、大图/播放、分页）
- [chat-album-library-frontend.md](./chat-album-library-frontend.md)（媒体库总览、直发）
- [chat-message-videos-upload-frontend.md](./chat-message-videos-upload-frontend.md)（**对话框发视频**；勿与本文入库混淆）
- [chat-timeline-frontend-integration.md](./chat-timeline-frontend-integration.md)（`POST .../messages`）

---

## 1. 目标

| 项 | 说明 |
|---|---|
| 场景 | 用户在 **筛选 → 相册** 点 **＋ 新增**，选本地视频，**写入会话媒体库** |
| 时间线 | **不出现**气泡（直到用户主动「发送到聊天」） |
| 与对话框发视频 | 对话框走 `message-videos/*`；相册入库走 **`library-videos/*`**（本文） |
| 直发 | 列表项 `assetKey` → `POST .../messages`，`segments: [{ type: "video", assetKey }]` |

**不要**对相册入库调用 `POST .../message-videos/complete`（只完成 S3 上传，**不会**写入相册库表）。

---

## 2. 上传流程（预签名直传）

与 [chat-message-videos-upload-frontend.md](./chat-message-videos-upload-frontend.md) 的 S3 PUT 步骤相同，仅 **API 路径** 不同。

### 2.1 申请上传 URL

```http
POST /api/v1/conversations/{conversationId}/library-videos/upload-url
Authorization: Bearer <CHAT_ACCESS_TOKEN>
Content-Type: application/json
```

```json
{
  "contentType": "video/mp4",
  "contentLength": 5242880
}
```

成功 `201`（`data`）字段与 `message-videos/upload-url` 一致：`objectKey`、`uploadUrl`、`method: "PUT"`、`headers`、`expiresIn`。

### 2.2 直传 S3

对 `uploadUrl` 发 **PUT**，Body 为文件二进制，请求头必须与申请时一致（`Content-Type`、`Content-Length`）。

### 2.3 完成并写入相册库

```http
POST /api/v1/conversations/{conversationId}/library-videos/complete
Authorization: Bearer <CHAT_ACCESS_TOKEN>
Content-Type: application/json
```

```json
{
  "objectKey": "assets/chat/.../media/{uuid}.mp4"
}
```

成功 `200`（`data`）示例：

```json
{
  "objectKey": "assets/chat/.../media/{uuid}.mp4",
  "mimeType": "video/mp4",
  "assetUrl": "https://...",
  "libraryItemId": "660e8400-e29b-41d4-a716-446655440001",
  "id": "library:660e8400-e29b-41d4-a716-446655440001",
  "mediaKind": "video"
}
```

之后 `GET .../album` 可见该项（`source: "library"`、`mediaKind: "video"`）。**无** `message.created` WebSocket 事件。

---

## 3. 相册 UI

### 3.1 新增入口

相册网格首格 **＋**：

- 选 **图片** → 仍走 `POST .../library-images`（jpeg/png/gif，≤10MB）。
- 选 **视频** → 走本文 `library-videos` 三步（mp4/mov/webm，≤100MB）。

表情 Tab **不支持**视频上传/展示。

### 3.2 缩略图

V1 **无** `posterUrl`。建议：

- 本地选文件后生成首帧作网格封面，或
- 统一视频占位图 + 播放角标。

列表预览可用短时 `assetUrl`（`GET .../album` 返回）。

### 3.3 点击播放（必做）

`mediaKind === "video"` 时：

- 缩略图点击进入 **全屏播放器**（Lightbox），`<video controls playsInline src={assetUrl}>`。
- 左右滑切换 `flatItems` 时 **暂停** 上一项视频。
- 加载失败（签名过期）→ 提示刷新当前相册页以换新 `assetUrl`。

播放需 S3/CDN **支持 Range** 与合适 CORS（见消息视频文档 §6）。

### 3.4 发送到聊天（可选，建议保留）

大图/播放器内 **「发送到聊天」**：

```http
POST /api/v1/conversations/{conversationId}/messages
```

```json
{
  "segments": [{ "type": "video", "assetKey": "<列表项 assetKey>" }],
  "clientMessageId": "client-uuid"
}
```

带上 `Idempotency-Key`。成功后出现时间线气泡；相册列表同 `assetKey` 会变为 `source: "message"`（库项被后端去重隐藏）。

---

## 4. 隐藏

| 来源 | API |
|---|---|
| 已发消息中的视频 | `DELETE .../album/items/{messageId}/{segmentIndex}` |
| 仅入库未发 | `DELETE .../album/library-items/{libraryItemId}` |

仅 **OWNER**；隐藏只影响相册列表，不改变时间线已发气泡。

---

## 5. 错误与预检

| HTTP | 场景 |
|---|---|
| `400` | 不支持的视频 MIME / 魔数不符 |
| `413` | 超过 100MB |
| `401` / `403` | 鉴权或非成员 |

选文件阶段：`size <= 100MB`，MIME 为 mp4 / quicktime / webm。

---

## 6. 验收清单

- [ ] 相册新增视频走 `library-videos`，上传后 `GET .../album` 有 `mediaKind: "video"` 库项，时间线无气泡
- [ ] 点击视频全屏可播放（含拖动进度）
- [ ] 「发送到聊天」仅 `messages` + `assetKey`，无二次上传
- [ ] 不误用 `message-videos/complete` 当作相册入库
- [ ] 表情 Tab 无视频