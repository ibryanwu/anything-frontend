# 表情 Tab「新增」GIF — 前端实现方案

版本：V1.0  
日期：2026-12-14  

关联：

- [chat-conversation-album-frontend.md](./chat-conversation-album-frontend.md)（筛选「表情」Tab、列表）
- [chat-message-images-upload-frontend.md](./chat-message-images-upload-frontend.md)（`message-images` 上传协议）
- [chat-emoticon-gif-resend-frontend.md](./chat-emoticon-gif-resend-frontend.md)（点已有 GIF 直发，**不**上传）
- [chat-timeline-frontend-integration.md](./chat-timeline-frontend-integration.md)（`POST .../messages`）

---

## 1. 目标

| 项 | 说明 |
|---|---|
| 入口 | 筛选 → **表情** Tab 内增加 **「新增」** 按钮（建议固定在网格首格或页顶） |
| 能力 | 选文件上传 **或** 粘贴剪贴板中的 GIF 动图 |
| 原理 | 与 **对话框粘贴 / 选图发 GIF** 完全同一条链路：先 `message-images`，再 `messages` |
| 后端 | **无新接口**；表情列表本身是「已发送 GIF 消息」的聚合，新增即发一条 LIVE GIF 消息，随后出现在表情列表 |

与「点已有表情直发」的区别：直发复用已有 `assetKey`、跳过上传；本文是**新文件**进入会话。

---

## 2. 与对话框粘贴动图对齐

对话框里粘贴 GIF 的现有前端逻辑应直接复用（抽成共享函数），不要在表情页再写一套上传：

```text
对话框粘贴 GIF / 选图发图：
  clipboard File 或 input[type=file]
    → 校验 MIME / 大小
    → POST .../message-images  (FormData files)
    → 取 items[].objectKey
    → POST .../messages  segments: [{ type: "image", assetKey: objectKey }]

表情 Tab「新增」：
  同上（只限制为 GIF；可选上传成功后刷新表情列表）
```

| 步骤 | 对话框 | 表情「新增」 |
|---|---|---|
| 取文件 | 粘贴 / 相册选图 | 粘贴 / 点「新增」选文件 |
| 格式 | jpeg / png / gif | **仅 gif**（产品约束；上传接口本身仍接受三种） |
| 上传 | `POST .../message-images` | 同左 |
| 发送 | `POST .../messages` | 同左 |
| 之后 | 时间线出气泡 | 时间线出气泡 + **表情网格刷新或乐观插入** |

---

## 3. UI 布局建议

表情页网格建议在**最前**放新增格：

```text
┌─ 表情 ─────────────────────────┐
│ [＋ 新增] [gif] [gif] [gif]    │
│ [gif]     [gif] [gif] [gif]    │
│ …                              │
└────────────────────────────────┘
```

| 交互 | 行为 |
|---|---|
| 点「＋ 新增」 | 打开系统文件选择；`accept="image/gif,.gif"`（移动端可用 ActionSheet：从相册选 / 说明可粘贴） |
| 在表情页 **Cmd/Ctrl+V** 或长按粘贴 | 与对话框相同：从 `clipboardData` / Clipboard API 取 `image/gif`（或 `image/*` 再校验） |
| 上传中 | 「新增」格显示 loading，禁止连点 |
| 成功 | Toast「已发送」；新 GIF 出现在网格（刷新首屏或乐观插到「新增」旁） |
| 失败 | Toast 错误文案；见 §6 |

权限：OWNER / MEMBER 均可（与对话框发图一致）。

---

## 4. 数据流

```text
用户点「新增」或粘贴
  → 得到 File（必须是 GIF）
  → 校验：type 为 image/gif（或魔数 GIF87a/GIF89a）且 size ≤ 10MB
  → FormData.append('files', file)
  → POST /api/v1/conversations/{id}/message-images
  → 读 data.items[0].objectKey（mimeType 应为 image/gif）
  → POST /api/v1/conversations/{id}/messages
       {
         segments: [{ type: "image", assetKey: objectKey }],
         clientMessageId: <uuid>
       }
       + Idempotency-Key
  → 201 → 插入时间线；刷新 GET .../emoticons 或乐观插入缩略图
```

```mermaid
sequenceDiagram
  participant UI as EmoticonTab
  participant API as ChatAPI
  UI->>UI: Pick or paste GIF File
  UI->>API: POST message-images
  API-->>UI: objectKey mimeType image/gif
  UI->>API: POST messages with assetKey
  API-->>UI: New LIVE message
  UI->>API: GET emoticons refresh
```

---

## 5. 实现要点（复用对话框代码）

### 5.1 共享上传 + 发送

建议与对话框共用，例如：

```ts
// 与对话框粘贴发图同一函数
async function uploadAndSendImages(params: {
  conversationId: string;
  files: File[];
  accessToken: string;
}): Promise<void> {
  const uploaded = await uploadConversationImages(
    params.conversationId,
    params.files,
    params.accessToken,
  ); // 见 chat-message-images-upload-frontend.md

  await sendMessageWithSegments({
    conversationId: params.conversationId,
    accessToken: params.accessToken,
    segments: uploaded.map((u) => ({
      type: 'image' as const,
      assetKey: u.objectKey,
    })),
  });
}
```

表情「新增」入口只做一层 GIF 过滤后再调用：

```ts
async function addGifFromEmoticonTab(file: File, ctx: Ctx) {
  if (!isGifFile(file)) {
    toast('仅支持 GIF 动图');
    return;
  }
  if (file.size > 10 * 1024 * 1024) {
    toast('单张不能超过 10MB');
    return;
  }
  await uploadAndSendImages({
    conversationId: ctx.conversationId,
    files: [file],
    accessToken: ctx.accessToken,
  });
  await refreshEmoticonsFirstPage(); // 或乐观插入
}
```

### 5.2 粘贴（与对话框一致）

在表情页挂载期间监听 `paste`（或页面级粘贴且当前 Tab 为表情时处理）：

```ts
function onPaste(e: ClipboardEvent) {
  const items = e.clipboardData?.items;
  if (!items) return;

  const files: File[] = [];
  for (const item of Array.from(items)) {
    if (item.kind === 'file' && item.type.startsWith('image/')) {
      const f = item.getAsFile();
      if (f) files.push(f);
    }
  }
  if (files.length === 0) return;

  e.preventDefault(); // 避免把二进制贴进输入框
  const gif = files.find((f) => isGifFile(f));
  if (!gif) {
    toast('表情新增仅支持 GIF');
    return;
  }
  void addGifFromEmoticonTab(gif, ctx);
}
```

`isGifFile` 建议同时看 `file.type === 'image/gif'` 与扩展名 `.gif`；若剪贴板未带 MIME，可读文件头 `GIF87a` / `GIF89a`（与后端魔数校验一致）。

### 5.3 文件选择

```html
<input type="file" accept="image/gif,.gif" />
```

Web 一次一张即可（表情「新增」V1）；若产品要多选，上限仍遵循上传接口最多 9 张，且每张都必须是 GIF。

### 5.4 发送请求体示例

上传成功后：

```http
POST /api/v1/conversations/{conversationId}/messages
Authorization: Bearer <CHAT_ACCESS_TOKEN>
Idempotency-Key: <新 UUID>
Content-Type: application/json
```

```json
{
  "segments": [
    {
      "type": "image",
      "assetKey": "assets/chat/.../media/<uuid>.gif"
    }
  ],
  "clientMessageId": "<客户端 UUID>"
}
```

---

## 6. 校验与错误提示

前端前置（减少无效请求）：

| 规则 | 提示 |
|---|---|
| 非 GIF | 仅支持 GIF 动图 |
| `> 10MB` | 单张不能超过 10MB |
| 空文件 | 请选择有效的 GIF |

接口错误（与对话框发图相同，见上传文档 §3）：

| HTTP | 场景 | 提示 |
|---|---|---|
| 400 | 非图片 / MIME 与内容不符 | 仅支持合法 GIF |
| 413 | 超 10MB | 单张不能超过 10MB |
| 401 | Token 过期 | 重新登录 |
| 403 | 非成员 | 无权发送 |

仅上传成功但发送失败：对象已在会话媒体前缀下；可提示「发送失败，请重试」，重试用**同一** `objectKey` 再调 `messages`（不必重新上传），与对话框失败重试策略一致。

---

## 7. 发送后表情列表

表情列表来自「已写入时间线的 GIF image segment」。新增成功后：

1. **推荐**：乐观在网格「新增」旁插入一项（可用上传返回的 `assetUrl` 作缩略图；`id` 等用发送响应的 `messageId:segmentIndex`）。
2. 或：重新请求 `GET .../emoticons?limit=30&displayTimezone=...` 首屏。
3. 收到 `message.created` 且含 GIF segment 时，若停留在表情页，可提示「有新表情」或静默刷新（与相册文档 §6 一致）。

未发送成功的上传对象**不会**出现在表情列表（列表只聚合已发送消息）。

---

## 8. 与其它能力的边界

| 能力 | 文档 | 是否上传 |
|---|---|---|
| 表情 Tab「新增」GIF | 本文 | 是 → 再发送 |
| 点已有表情直发 | [chat-emoticon-gif-resend-frontend.md](./chat-emoticon-gif-resend-frontend.md) | 否 |
| 对话框粘贴 / 选图 | [chat-message-images-upload-frontend.md](./chat-message-images-upload-frontend.md) | 是 → 再发送 |
| 隐藏单张表情 | 相册文档 §3.3 | 否（仅 OWNER） |

「新增」不要做成只上传不发送的「表情库」——后端没有独立表情收藏表；入库方式就是发 LIVE 消息。

---

## 9. 联调检查清单

- [ ] 表情 Tab 有「＋ 新增」入口，且仅挑 GIF
- [ ] 选文件：走 `message-images` → `messages`，时间线出 GIF 气泡
- [ ] 粘贴 GIF：与对话框同一套上传/发送函数；非 GIF 粘贴有明确提示
- [ ] 网络面板顺序正确；`mimeType` / 扩展名为 gif
- [ ] 发送成功后表情网格出现该动图（刷新或乐观）
- [ ] 超 10MB / 非法文件前端拦截；服务端错误有 Toast
- [ ] MEMBER 可新增；与「隐藏」OWNER 权限无关

---

## 10. 参考：单 GIF 上传

```http
POST /api/v1/conversations/{conversationId}/message-images
Authorization: Bearer eyJ...
Content-Type: multipart/form-data; boundary=----...

------...
Content-Disposition: form-data; name="files"; filename="sticker.gif"
Content-Type: image/gif

<binary>
------...--
```

响应 `data.items[0].objectKey` 随即用于 §5.4 发消息。
