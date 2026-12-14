# 表情 GIF 点击直发 — 前端实现方案

版本：V1.0  
日期：2026-12-14  

关联：

- [chat-conversation-album-frontend.md](./chat-conversation-album-frontend.md)（筛选「表情」、列表 API）
- [chat-timeline-frontend-integration.md](./chat-timeline-frontend-integration.md)（§2.2.2 发图、§12.1 LIVE 消息）
- [chat-message-images-upload-frontend.md](./chat-message-images-upload-frontend.md)（普通发图仍需上传；本文路径**跳过**上传）

---

## 1. 目标

| 项 | 说明 |
|---|---|
| 场景 | 用户在筛选 → **表情**页点某个 GIF，希望**立刻发成一条聊天消息** |
| 产品要求 | **不要**再走 `POST .../message-images` 上传同一份文件 |
| 后端现状 | 已支持：发消息时传入会话内已有媒体的 `assetKey`，服务端校验对象存在后写入新 LIVE 消息 |
| 本文范围 | 前端交互、请求拼装、错误处理、与相册/普通发图的边界；**无新后端接口** |

与「输入框左侧微信方括号表情」不同：那是字典 token（`[微笑]`），见 [chat-composer-emoji-picker-frontend.md](./chat-composer-emoji-picker-frontend.md)。本文是**会话历史里的 GIF 图片消息**复用发送。

---

## 2. 数据流

```text
筛选 → 表情
  → GET /api/v1/conversations/{id}/emoticons
  → 网格展示 assetUrl（仅预览）

用户点击某 GIF（或大图「发送」）
  → 取该项 assetKey（存储键，非签名 URL）
  → POST /api/v1/conversations/{id}/messages
       { segments: [{ type: "image", assetKey }] }
       + Idempotency-Key + clientMessageId
  → 201 / message.created
  → 时间线插入新气泡（用响应里的签名 assetUrl 渲染）

全程无 message-images 请求
```

```mermaid
sequenceDiagram
  participant UI as EmoticonUI
  participant API as ChatAPI
  UI->>API: GET emoticons
  API-->>UI: assetKey and assetUrl
  Note over UI: Preview with assetUrl only
  UI->>API: POST messages with image assetKey
  Note over API: Exists check, no reupload
  API-->>UI: New message signed assetUrl
```

---

## 3. 关键字段

表情列表项（与相册 item 同形）中：

| 字段 | 用途 |
|---|---|
| `assetKey` | **发送参数**。会话媒体对象键，可复用 |
| `assetUrl` | **仅预览**。短时签名 URL，会过期；**禁止**当作发送参数或拼进 `segments` |
| `id` / `messageId` / `segmentIndex` | 列表身份、隐藏单张、跳转原消息；直发时不需要传给发消息接口 |

发送成功后气泡内的图，一律用**本次发消息响应**或 WebSocket `message.created` 里的 `segments[].assetUrl`，不要沿用表情列表里缓存的旧 `assetUrl`。

---

## 4. 发送协议

### 4.1 推荐：有序 `segments`（单 GIF）

```http
POST /api/v1/conversations/{conversationId}/messages
Authorization: Bearer <CHAT_ACCESS_TOKEN>
Idempotency-Key: <新 UUID>
Content-Type: application/json
```

```json
{
  "segments": [
    { "type": "image", "assetKey": "assets/chat/{owner}/{conversationId}/media/{uuid}.gif" }
  ],
  "clientMessageId": "客户端生成的 UUID"
}
```

`assetKey` 原样使用表情列表返回值。

### 4.2 兼容：旧版 `imageKeys`

```json
{
  "imageKeys": [
    "assets/chat/{owner}/{conversationId}/media/{uuid}.gif"
  ],
  "clientMessageId": "客户端生成的 UUID"
}
```

注意：

- **勿**同时提交非空 `segments` 与非空 `body` / `imageKeys`
- **勿**与 `giftCode` 混用
- 每次点击发送使用**新的** `Idempotency-Key` 与 `clientMessageId`（避免连点被当成同一次幂等）

### 4.3 与普通发图对比

| 步骤 | 相册选图 / 本地选图 | 表情 GIF 直发 |
|---|---|---|
| 1 | `POST .../message-images` 上传 | **跳过** |
| 2 | 用返回的 `objectKey` 作为 `assetKey` | 用表情项已有 `assetKey` |
| 3 | `POST .../messages` | 同左 |

---

## 5. UI / 交互建议

### 5.1 入口

| 操作 | 行为 |
|---|---|
| 表情网格 **单击** GIF | 直接发送（推荐：一次点击完成） |
| 或：先开大图，再点「发送」 | 适合需要确认的产品；发送参数仍是该项 `assetKey` |
| 发送中 | 防重复点击；可选 Toast「发送中…」或禁用网格 |

权限：会话 **OWNER / MEMBER** 均可发送（与普通 LIVE 发图一致）。「隐藏单张」仅 OWNER，与直发无关。

### 5.2 发送成功后

1. 关闭表情页 / 筛选面板，回到时间线（或保持表情页但 Toast「已发送」——二选一，建议回时间线）。
2. 用发消息成功体或 `message.created` 把新消息插入本地列表（与现有发图乐观更新一致）。
3. 新消息会再次出现在表情列表（同 `assetKey` 可多次出现为不同 `messageId`）；属预期，无需前端去重发送。

### 5.3 发送失败

| HTTP / code | 前端建议 |
|---|---|
| `401` | 按主文档重新登录 |
| `404` / `VALIDATION_FAILED`（对象不存在或 key 不属于本会话） | Toast「表情不可用，请换一张」；可从网格暂时灰掉该项或刷新表情列表 |
| 网络错误 | 允许重试；注意换新的 `Idempotency-Key` |

---

## 6. 边界与注意

1. **只复用本会话**媒体前缀下的 key；表情列表本身已按会话过滤，前端不要跨会话拷贝 `assetKey`。
2. **相册隐藏 / 整条消息隐藏**不会删除 S3 对象：被隐藏的 GIF 一般仍可凭 `assetKey` 再发；若对象被运维清理才会 `404`。
3. 列表预览 GIF 建议允许自动播放；发送后气泡播放逻辑与历史 GIF 消息相同。
4. 勿把 `assetUrl` 下载后再上传——那是错误路径，浪费流量且可能签名过期失败。

---

## 7. 示例代码（示意）

```typescript
async function sendEmoticonGif(params: {
  conversationId: string;
  assetKey: string;
  accessToken: string;
}) {
  const idempotencyKey = crypto.randomUUID();
  const clientMessageId = crypto.randomUUID();

  const res = await fetch(
    `/api/v1/conversations/${params.conversationId}/messages`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify({
        segments: [{ type: 'image', assetKey: params.assetKey }],
        clientMessageId,
      }),
    },
  );

  if (!res.ok) {
    // 按 §5.3 处理
    throw new Error(`send failed: ${res.status}`);
  }

  return res.json(); // 外层信封 data 为消息
}
```

网格点击：

```typescript
onPressEmoticonItem(item) {
  // item.assetUrl → 仅 <Image source={{ uri: item.assetUrl }} />
  await sendEmoticonGif({
    conversationId,
    assetKey: item.assetKey, // 必须
    accessToken,
  });
  navigateBackToTimeline();
}
```

---

## 8. 联调检查清单

- [ ] 表情页点 GIF：**无** `message-images` 请求，仅有 `POST .../messages`
- [ ] 请求体 `assetKey` 与列表项一致；未误传 `assetUrl`
- [ ] 时间线出现新 LIVE 图片消息，GIF 可播放
- [ ] 连点两次产生两条消息（或第二次被 UI 防抖挡住）；幂等键每次不同
- [ ] MEMBER 可发送；与 OWNER「隐藏」入口无关
- [ ] 签名过期的列表缩略图不影响发送（发送不依赖 `assetUrl`）

---

## 9. 参考请求

```http
POST /api/v1/conversations/11111111-1111-4111-8111-111111111111/messages
Authorization: Bearer eyJ...
Idempotency-Key: 9b2f0c2e-4a1d-4c8e-9f01-1234567890ab
Content-Type: application/json

{
  "segments": [
    {
      "type": "image",
      "assetKey": "assets/chat/22222222-2222-4222-8222-222222222222/11111111-1111-4111-8111-111111111111/media/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.gif"
    }
  ],
  "clientMessageId": "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"
}
```
