# 会话消息图片上传（多图 / 单张 10MB）— 前端对接说明

版本：V1.2  
日期：2026-12-14  
关联：[chat-timeline-frontend-integration.md](./chat-timeline-frontend-integration.md)（鉴权、信封、消息 `segments`）、[chat-composer-attach-sheet-frontend.md](./chat-composer-attach-sheet-frontend.md)（底栏 **添加** 入口）

---

## 0. 与相册/表情入库区分

| 接口 | 典型场景 | 进 album/emoticons | 时间线 |
|---|---|---|---|
| **`POST .../message-images`**（本文） | 对话框选图/粘贴后**准备发送** | 否（未 `messages` 前） | 仅 `POST .../messages` 后 |
| **`POST .../library-images`** | 相册/表情 Tab「新增」入库 | **是** | 否（点选 `assetKey` 直发后才出气泡） |

入库协议与本文 multipart 相同，响应多 `libraryItemId`、`id`；完整实现见 [chat-album-library-frontend.md](./chat-album-library-frontend.md)。

---

## 1. 变更摘要

| 项 | 说明 |
|---|---|
| 多图上传 | `POST /api/v1/conversations/:id/message-images` 支持单次请求上传 **1 ~ 9 张** 图片 |
| 单张上限 | 每张图片最大 **10MB**（`10 * 1024 * 1024` 字节） |
| 支持格式 | `image/jpeg`、`image/png`、`image/gif`（服务端会同时校验 MIME 与文件头魔数，不接受伪造后缀或 `webp` 等其他格式） |
| 整批校验 | 单次上传中任意一张不合法或超过 10MB，**整批拒绝**，不会产生部分上传成功的脏数据 |
| 向后兼容 | 仍兼容旧版单图字段 `file`；单张上传时响应顶层仍保留 `objectKey`、`assetUrl`、`mimeType` |

---

## 2. 接口定义

### 2.1 请求

```http
POST /api/v1/conversations/{conversationId}/message-images
Authorization: Bearer <CHAT_ACCESS_TOKEN>
Content-Type: multipart/form-data
```

**表单字段**：

| 字段名 | 必填 | 说明 |
|---|---|---|
| `files` | 推荐 | 传 1 ~ 9 张图片文件（同名多文件 `formData.append('files', file)`） |
| `file` | 兼容 | 旧版单图字段，同样支持 1 ~ 9 张；与 `files` 可任选其一（若同时传会合并计数，总数不得超过 9 张） |

> 权限：当前登录用户须为该会话成员（OWNER / MEMBER），否则返回 `403`。

---

### 2.2 响应（HTTP `201 Created`）

**多张上传响应示例**（外层按项目统一信封包裹，以下为 `data` 部分）：

```json
{
  "items": [
    {
      "objectKey": "assets/chat/<ownerUserId>/<conversationId>/media/<uuid-1>.jpeg",
      "assetUrl": "https://...",
      "mimeType": "image/jpeg"
    },
    {
      "objectKey": "assets/chat/<ownerUserId>/<conversationId>/media/<uuid-2>.png",
      "assetUrl": "https://...",
      "mimeType": "image/png"
    }
  ]
}
```

**单张上传响应示例**（兼容旧版顶层字段，同时包含 `items`）：

```json
{
  "objectKey": "assets/chat/<ownerUserId>/<conversationId>/media/<uuid-1>.jpeg",
  "assetUrl": "https://...",
  "mimeType": "image/jpeg",
  "items": [
    {
      "objectKey": "assets/chat/<ownerUserId>/<conversationId>/media/<uuid-1>.jpeg",
      "assetUrl": "https://...",
      "mimeType": "image/jpeg"
    }
  ]
}
```

**字段说明**：

| 字段 | 类型 | 说明 |
|---|---|---|
| `items` | `Array<UploadedImage>` | **推荐统一读取此字段**；数组顺序与前端上传顺序严格一致 |
| `items[].objectKey` | `string` | 对象存储键，发送消息时作为 `segments[].assetKey` 或 `imageKeys[]` 传入 |
| `items[].assetUrl` | `string \| null` | 可直接用于预览的 URL（CDN 地址或短时 S3 预签名 URL） |
| `items[].mimeType` | `'image/jpeg' \| 'image/png' \| 'image/gif'` | 经服务端校验后的真实 MIME 类型 |

---

## 3. 错误码与前端校验建议

建议前端在选图阶段即做前置校验（格式、单张 `<= 10MB`、数量 `<= 9`），减少无效上传流量。

| HTTP 状态码 | 场景 | 建议提示 |
|---|---|---|
| `400` | 未上传文件（`Image file is required`） | 请选择要上传的图片 |
| `400` | 单次超过 9 张（`At most 9 image files can be uploaded at once`） | 单次最多上传 9 张图片 |
| `400` | 非法图片格式或文件内容与 MIME 不符（`FileNotImageException`） | 仅支持 JPG / PNG / GIF 图片 |
| `413` | 任意一张图片超过 10MB（`Image exceeds size limit`） | 单张图片不能超过 10MB |
| `401` | Token 缺失或过期 | 刷新登录态 |
| `403` | 非当前会话成员 | 无权向该会话上传图片 |

---

## 4. 前端调用示例

```ts
const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10MB
const MAX_IMAGE_COUNT = 9;
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/gif']);

interface UploadedImageItem {
  objectKey: string;
  assetUrl: string | null;
  mimeType: 'image/jpeg' | 'image/png' | 'image/gif';
}

async function uploadConversationImages(
  conversationId: string,
  files: File[],
  accessToken: string,
): Promise<UploadedImageItem[]> {
  if (files.length === 0) {
    throw new Error('请选择至少一张图片');
  }
  if (files.length > MAX_IMAGE_COUNT) {
    throw new Error(`单次最多上传 ${MAX_IMAGE_COUNT} 张图片`);
  }

  const formData = new FormData();
  for (const file of files) {
    if (!ALLOWED_TYPES.has(file.type)) {
      throw new Error(`不支持的图片格式：${file.name}`);
    }
    if (file.size > MAX_IMAGE_BYTES) {
      throw new Error(`图片超过 10MB 限制：${file.name}`);
    }
    formData.append('files', file);
  }

  const resp = await fetch(
    `/api/v1/conversations/${conversationId}/message-images`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        // 注意：不要手动设置 Content-Type，让浏览器自动带 boundary
      },
      body: formData,
    },
  );

  if (!resp.ok) {
    throw new Error(`上传失败 (${resp.status})`);
  }

  const json = await resp.json();
  // 统一读取 items（兼容单张与多张）
  return json.data.items as UploadedImageItem[];
}
```

### 上传后发送多图消息

拿到 `items` 后，将每个 `objectKey` 传入 `POST /api/v1/conversations/{conversationId}/messages`：

```json
{
  "segments": [
    { "type": "text", "text": "这几张照片你看看" },
    { "type": "image", "assetKey": "assets/chat/.../media/uuid-1.jpeg" },
    { "type": "image", "assetKey": "assets/chat/.../media/uuid-2.png" }
  ],
  "clientMessageId": "client-uuid"
}
```
