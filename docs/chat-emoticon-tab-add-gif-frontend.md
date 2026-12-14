# 表情 Tab「新增」GIF — 前端实现方案

版本：V1.1  
日期：2026-12-14  

关联：

- [chat-album-library-frontend.md](./chat-album-library-frontend.md)（媒体库总览：`library-images`、列表 `source`、直发）
- [chat-conversation-album-frontend.md](./chat-conversation-album-frontend.md)（筛选「表情」Tab、列表、`library-images`）
- [chat-message-images-upload-frontend.md](./chat-message-images-upload-frontend.md)（multipart 协议；**对话框草稿**用 `message-images`）
- [chat-emoticon-gif-resend-frontend.md](./chat-emoticon-gif-resend-frontend.md)（点已有 GIF 直发进输入框/时间线）
- [chat-timeline-frontend-integration.md](./chat-timeline-frontend-integration.md)（`POST .../messages`）

---

## 1. 目标

| 项 | 说明 |
|---|---|
| 入口 | 筛选 → **表情** Tab 内 **「新增」**（网格首格或页顶） |
| 能力 | 选文件或粘贴 GIF，**入库到表情列表** |
| 上传接口 | `POST .../library-images`（**不是** `message-images`） |
| 时间线 | **默认不出气泡**；用户点某个表情再用 `assetKey` 直发（见 resend 文档） |
| 与对话框 | 对话框发图仍走 `message-images` → `messages`；表情「新增」走入库链路 |

与「点已有表情直发」：直发复用 `assetKey`；「新增」是新文件，先 `library-images`，列表刷新后出现，再可选直发。

---

## 2. 数据流（入库，不发气泡）

```text
表情 Tab「新增」：
  选文件 / 粘贴 → 校验仅 GIF、≤10MB
    → POST .../library-images  (FormData files)
    → 读 items[].objectKey、libraryItemId、id（library:{uuid}）
    → GET .../emoticons 刷新 或 乐观插入网格
    → 时间线不变

用户点该 GIF 发送到聊天：
    → POST .../messages  segments: [{ type: "image", assetKey }]
    → 此时才出现时间线气泡（见 chat-emoticon-gif-resend-frontend.md）
```

| 步骤 | 对话框粘贴 GIF | 表情「新增」 |
|---|---|---|
| 上传 | `POST .../message-images` | `POST .../library-images` |
| 必填后续 | `POST .../messages` | **无**（可选点选直发） |
| 进表情列表 | 发送后才聚合进列表 | **上传后即**出现在 `GET .../emoticons` |
| 时间线 | 发送后有气泡 | 上传后**无**气泡 |

校验 MIME / 大小 / FormData 字段可与对话框抽共用函数；**URL 路径**按上表区分。

---

## 3. UI 布局建议

```text
┌─ 表情 ─────────────────────────┐
│ [＋ 新增] [gif] [gif] [gif]    │
│ …                              │
└────────────────────────────────┘
```

| 交互 | 行为 |
|---|---|
| 点「＋ 新增」 | `accept="image/gif,.gif"` 选文件；或粘贴 GIF |
| 上传中 | loading，防连点 |
| 成功 | Toast「已添加」或「已保存」；刷新 emoticons 或乐观插入 |
| 点某个表情 | 直发或插入输入框（resend 文档） |

权限：OWNER / MEMBER。

---

## 4. 请求示例

```http
POST /api/v1/conversations/{conversationId}/library-images
Authorization: Bearer <CHAT_ACCESS_TOKEN>
Content-Type: multipart/form-data

files: <gif binary>
```

成功 `201`（`data`，单张时顶层字段同 `items[0]`）：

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

错误码与 `message-images` 相同（400/413/403 等），见 [chat-message-images-upload-frontend.md](./chat-message-images-upload-frontend.md) §3。

---

## 5. 实现要点

### 5.1 共享校验、分路径上传

```ts
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_IMAGE_COUNT = 9;

function buildImageFormData(files: File[]): FormData {
  const formData = new FormData();
  for (const file of files) {
    formData.append('files', file);
  }
  return formData;
}

/** 表情 Tab 入库：不进时间线 */
async function uploadEmoticonLibrary(
  conversationId: string,
  files: File[],
  accessToken: string,
) {
  const resp = await fetch(
    `/api/v1/conversations/${conversationId}/library-images`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: buildImageFormData(files),
    },
  );
  if (!resp.ok) throw new Error(`入库失败 (${resp.status})`);
  const json = await resp.json();
  return json.data.items as Array<{
    objectKey: string;
    assetUrl: string | null;
    mimeType: string;
    libraryItemId: string;
    id: string;
  }>;
}
```

对话框发图继续用 `message-images` + `messages`，勿与上函数混用路径。

### 5.2 列表项 `source`

`GET .../emoticons` 返回 `items[].source`：`"library"` 项无 `messageId`，有 `libraryItemId`；直发仍用 `assetKey`。

### 5.3 隐藏库内 GIF

OWNER：`DELETE .../album/library-items/{libraryItemId}`（见相册主文档 §3.4）。

---

## 6. 联调检查清单

- [ ] 表情「新增」走 `library-images`，**无** `POST .../messages` 也能在网格看到 GIF
- [ ] 时间线无新气泡
- [ ] 点该 GIF 直发：仅 `POST .../messages` + `assetKey`，**无** `message-images`
- [ ] 仅接受 GIF（前端过滤；接口仍支持 jpeg/png）
- [ ] 与对话框 `message-images` 路径不混用

---

## 7. 参考对照

| 场景 | 文档 | 上传 | 进表情列表 | 时间线 |
|---|---|---|---|---|
| 对话框发 GIF | message-images 文档 | `message-images` | 发送后 | 发送后 |
| 表情新增 | 本文 | `library-images` | 上传后 | 点选直发后 |
| 点已有 GIF | resend 文档 | 无 | 已有 | 直发后 |