# 会话消息视频上传（直传 S3 / 最大 100MB）— 前端对接说明

版本：V1.0  
日期：2026-12-24  
关联：[chat-timeline-frontend-integration.md](./chat-timeline-frontend-integration.md)（鉴权、信封、消息 `segments`）、[chat-message-images-upload-frontend.md](./chat-message-images-upload-frontend.md)、[chat-conversation-album-frontend.md](./chat-conversation-album-frontend.md)、[chat-composer-attach-sheet-frontend.md](./chat-composer-attach-sheet-frontend.md)（底栏 **添加** 入口）

---

## 1. 与图片上传的区别

| 项 | 图片 | 视频（本文） |
|---|---|---|
| 上传方式 | `multipart` 经后端 `message-images` | **预签名 PUT 直传 S3** |
| 单文件上限 | 10MB | **100MB** |
| 格式 | jpeg / png / gif | **mp4 / mov（quicktime）/ webm** |
| 每条消息 | 最多 9 张图 | **最多 1 个视频** |
| 与图片同条 | 允许多图 | **禁止**图+视频同条 |
| 发送字段 | `segments[].type: "image"` | `segments[].type: "video"` |
| 相册 | `mediaKind: "photo"` | `mediaKind: "video"`（与静态图同列表） |

**不要**把视频文件 POST 到 `message-images`。

---

## 2. 上传流程

### 2.1 申请上传 URL

```http
POST /api/v1/conversations/{conversationId}/message-videos/upload-url
Authorization: Bearer <CHAT_ACCESS_TOKEN>
Content-Type: application/json
```

```json
{
  "contentType": "video/mp4",
  "contentLength": 5242880
}
```

成功 `201`（`data`）：

```json
{
  "objectKey": "assets/chat/{ownerUserId}/{conversationId}/media/{uuid}.mp4",
  "uploadUrl": "https://...",
  "method": "PUT",
  "headers": {
    "Content-Type": "video/mp4",
    "Content-Length": "5242880"
  },
  "expiresIn": 900
}
```

预签名有效期不超过聊天 token 剩余时间（上限 900s）。上传前若 token 将过期请先刷新登录态。

### 2.2 直传 S3

对 `uploadUrl` 发 **PUT**，Body 为文件二进制，请求头使用上一步返回的 `headers`（`Content-Type`、`Content-Length` 必须与申请时一致）。

浏览器会先对 S3 源站发 **OPTIONS** 预检；桶/CORS 须允许前端 origin、`PUT` 及上述头，否则 Network 里只有失败的 OPTIONS。

### 2.3 完成校验

```http
POST /api/v1/conversations/{conversationId}/message-videos/complete
Authorization: Bearer <CHAT_ACCESS_TOKEN>
Content-Type: application/json
```

```json
{
  "objectKey": "assets/chat/.../media/{uuid}.mp4"
}
```

成功 `200`（`data`）：

```json
{
  "objectKey": "assets/chat/.../media/{uuid}.mp4",
  "mimeType": "video/mp4",
  "assetUrl": "https://..."
}
```

`assetUrl` 为短时签名地址，可用于发送前预览；正式气泡以 `POST .../messages` 后时间线返回的已签名 `segments` 为准。

校验失败时服务端会 best-effort 删除对象，前端需重新从 upload-url 开始。

---

## 3. 发送消息

仅支持新版 **`segments`**（不可与 `body` / `imageKeys` 混用；不可与 `giftCode` 混用）：

```json
{
  "segments": [
    { "type": "text", "text": "你看下这个" },
    { "type": "video", "assetKey": "assets/chat/.../media/{uuid}.mp4" }
  ],
  "clientMessageId": "client-uuid"
}
```

成功响应 / `message-sync` / WS `message.created` 中对应段示例：

```json
{
  "type": "video",
  "raw": "[video:assets/chat/.../media/{uuid}.mp4]",
  "mimeType": "video/mp4",
  "mediaKind": "video",
  "assetUrl": "https://..."
}
```

气泡渲染建议：`type === "video"` 或 `mediaKind === "video"` 时用 `<video controls src={assetUrl}>`。V1 **无** `posterUrl`，可用占位图或客户端本地首帧。

---

## 4. 相册

已发送的视频会出现在 `GET .../album` 中，字段与图片一致，并增加：

| 字段 | 图片 | 视频 |
|---|---|---|
| `mediaKind` | `"photo"` | `"video"` |
| `assetUrl` | `<img>` | `<video>` 或点击进入播放器 |

表情 Tab（`.../emoticons`）不含视频。从相册隐藏视频仍用：

`DELETE .../album/items/{messageId}/{segmentIndex}`（`segmentIndex` 与时间线 `segments` 下标一致）。

---

## 5. 错误与前端预检

| HTTP | 场景 | 建议 |
|---|---|---|
| `400` | 不支持的视频 MIME / 内容与类型不符 | 仅允许 mp4、mov、webm |
| `413` | 超过 100MB | 选更小文件或压缩 |
| `401` / `403` | 鉴权或非农会话成员 | 同图片上传 |
| `404` | complete 时对象不存在 | 确认 PUT 成功后再 complete |

选文件阶段建议：`size <= 100MB`、MIME 在白名单内；V1 每条消息只带 1 个视频且不与图片混发。

---

## 6. 播放与 CORS

- **PUT 上传**：S3 桶 CORS 须放行前端 origin 与 `Content-Type`、`Content-Length`。
- **GET 播放**：预签名/CDN URL 需支持 **Range**（拖动进度条）；若走 CDN，响应需带合适 `Content-Type` 与 CORS。

与礼物 SVGA 素材类似，上传成功不等于所有网络环境都能播，需在目标环境真机验证。