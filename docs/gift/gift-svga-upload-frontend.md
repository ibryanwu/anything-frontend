# 礼物 SVGA 素材上传 — 前端对接方案（设置 / 内管）

> 本文只讲**在设置或内管页上传并发布礼物目录**（含 SVGA）。聊天内收发、播放队列、自动播规则见 [gift-frontend-integration.md](./gift-frontend-integration.md)；SVGA 播放器与验收见 [支持svga-前端.md](./支持svga-前端.md)。

---

## 1. 适用范围与边界

| 项 | 说明 |
| --- | --- |
| 使用场景 | **设置 / 运营后台 / 内管**，与是否打开某个聊天会话**无关** |
| 不要复用 | `POST /api/v1/conversations/:id/message-images`（会话成员校验 + 会话私有 S3 前缀） |
| 应使用 | `POST /api/v1/gifts/manage/upload-url` + 直传 S3 + `POST /api/v1/gifts/manage/publish` |
| 用户侧目录 | 发布成功后任意用户 `GET /api/v1/gifts` 即时可见，聊天发礼仍只传 `giftCode` |
| 完成口径 | 上传发布成功 ≠ 全员 SVGA 可播；聊天页还需播放器 + CDN **GET CORS**（见 §7） |

升版约定（与聊天一致）：同一 `code` 上新素材请用**新 `version`**；发布时建议 `disableOtherSendableForCode: true`，旧版保留在目录且 `sendable: false`，历史消息按 segment 内 `giftVersion` 重播。

---

## 2. 鉴权

- 基础：Chat API 统一 **`Authorization: Bearer <CHAT_ACCESS_TOKEN>`**；响应信封 `{ data, requestId }`，错误 `{ error: { code, message, details? }, requestId }`。
- 管理接口额外要求（`SUPER` 角色放行，无需单独配键）：
  - `api.chat.use`
  - `api.chat.gifts.manage`
- 无权限：`403` / `FORBIDDEN`（与现网 RolesGuard 一致）。
- 预签名有效期：服务端会按**聊天 token 剩余秒数**与上限 900s 取较小值；设置页上传前若 token 将过期，应先刷新聊天令牌。

设置页实现建议：进入礼物管理前用现有聊天登录换 token；**不需要** `conversationId`。

---

## 3. 端到端流程

```mermaid
sequenceDiagram
  participant UI as SettingsGiftAdmin
  participant API as ChatAPI
  participant S3 as S3_or_CDN

  UI->>API: POST gifts/manage/upload-url thumb
  API-->>UI: presigned PUT + headers
  UI->>S3: PUT thumb
  UI->>API: POST upload-url animation svga
  UI->>S3: PUT animation.svga
  UI->>API: POST upload-url poster
  UI->>S3: PUT poster
  UI->>API: POST gifts/manage/publish
  API->>S3: HEAD verify
  API-->>UI: published catalog item
  UI->>API: GET gifts manage/entries optional
```

推荐顺序：**缩略图 → 动画（SVGA）→ 海报（可选）→ 发布**。三个 slot 各自独立申请 `upload-url` 并 PUT；**不要**一次请求传多文件。

---

## 4. API 明细

### 4.1 申请上传地址

```http
POST /api/v1/gifts/manage/upload-url
Authorization: Bearer <CHAT_ACCESS_TOKEN>
Content-Type: application/json
```

**请求体**

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `code` | 是 | 礼物码，`^[a-z][a-z0-9_-]{0,31}$` |
| `version` | 是 | 版本号，`1`–`16` 字符（字母数字 `._-`） |
| `slot` | 是 | `animation` \| `thumb` \| `poster` |
| `contentType` | 是 | 须与后续 PUT 一致 |
| `contentLength` | 是 | 文件字节数，须与 PUT `Content-Length` 一致 |
| `animationFormat` | animation 时必填 | 传 `svga` 时对象名为 `animation.svga`；契约还支持 `lottie` \| `webm` \| `apng` \| `png` |

**SVGA animation 示例**

```json
{
  "code": "rose",
  "version": "2",
  "slot": "animation",
  "animationFormat": "svga",
  "contentType": "application/octet-stream",
  "contentLength": 1839204
}
```

**缩略图示例**

```json
{
  "code": "rose",
  "version": "2",
  "slot": "thumb",
  "contentType": "image/png",
  "contentLength": 42008
}
```

**成功 `data` 示例**

```json
{
  "code": "rose",
  "version": "2",
  "slot": "animation",
  "uploadUrl": "https://…",
  "method": "PUT",
  "headers": {
    "Content-Type": "application/octet-stream",
    "Content-Length": "1839204"
  },
  "objectKey": "anything/gifts/rose/v2/animation.svga",
  "expiresIn": 600,
  "publicUrlPreview": "https://d1rfg7dchgdvpu.cloudfront.net/anything/gifts/rose/v2/animation.svga"
}
```

**浏览器 PUT（须与 `headers` 一致）**

```http
PUT <uploadUrl>
Content-Type: application/octet-stream
Content-Length: <与申请时相同>

<binary body>
```

- 动画单文件上限 **20MB**；缩略图 / 海报 **2MB**。
- 图片 `contentType` 允许：`image/png` \| `image/jpeg` \| `image/webp` \| `image/gif`。
- SVGA 动画：请使用 **`application/octet-stream`**（服务端也接受 `application/vnd.svga`、`binary/octet-stream`，推荐统一 octet-stream）。
- `thumb` / `poster` 的扩展名由 `contentType` 推导（如 png → `thumb.png`）；**发布时** `thumbImageExt` / `posterImageExt` 须与实际上传扩展一致（默认 `png`）。

### 4.2 发布目录

```http
POST /api/v1/gifts/manage/publish
Authorization: Bearer <CHAT_ACCESS_TOKEN>
Content-Type: application/json
```

**请求体**

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `code`, `version`, `name` | 是 | 展示名 |
| `animationFormat` | 是 | 如 `svga` |
| `durationMs` | 是 | 1–60000，聊天播放超时兜底 |
| `sendable` | 是 | 是否出现在送礼面板 |
| `disableOtherSendableForCode` | 否 | `true` 时同 `code` 其它条目 `sendable=false`（升版推荐） |
| `listOrder` | 否 | 默认 0；多版本可发时 `requireSendable` 取 `list_order` 最小 |
| `thumbImageExt` | 否 | 默认 `png` |
| `includePoster` | 否 | 默认 `true`；无海报时设 `false`，不 HEAD poster |
| `posterImageExt` | 否 | 默认同 thumb |

**SVGA 升版示例**

```json
{
  "code": "rose",
  "version": "2",
  "name": "玫瑰",
  "animationFormat": "svga",
  "durationMs": 4000,
  "sendable": true,
  "disableOtherSendableForCode": true,
  "listOrder": 0,
  "thumbImageExt": "png",
  "includePoster": true
}
```

**成功**：`data` 与 `GET /api/v1/gifts` 单条同形（`thumbnailUrl`、`animation.format/url/durationMs/posterUrl`、`sendable` 等均为**可直用的绝对 URL**）。

**常见失败**

| HTTP | code | 场景 |
| --- | --- | --- |
| 400 | `VALIDATION_FAILED` | 参数非法、Content-Type 不符、文件未上传 |
| 409 | `VALIDATION_FAILED` | 发布 HEAD 缺对象 / 空文件（message 含 Missing uploaded asset） |
| 413 | `VALIDATION_FAILED` | 申请 upload-url 时超长 |
| 403 | `FORBIDDEN` | 缺 `api.chat.gifts.manage` |

### 4.3 管理列表（排错）

```http
GET /api/v1/gifts/manage/entries?code=rose
Authorization: Bearer <CHAT_ACCESS_TOKEN>
```

`data` 为数组：每条含对外目录字段 + `objectKeys`（S3 key）+ `listOrder`。

### 4.4 校验发布结果（普通用户视角）

```http
GET /api/v1/gifts
Authorization: Bearer <CHAT_ACCESS_TOKEN>
```

确认新 `version` 出现且 `animation.format === "svga"`，面板侧 `sendable === true` 的条目即会被 `giftCode` 发送逻辑选中（不传 version）。

---

## 5. 设置页 UI 建议

1. **表单**：`code`、`version`（升版时递增）、`name`、`durationMs`、是否 `sendable`、是否关闭同 code 旧版发送。
2. **文件选择**：三个 input（或分步向导）— 缩略图、`.svga`、海报（可勾选「无海报」→ 发布 `includePoster: false`）。
3. **上传进度**：对每个文件 `upload-url` → `fetch(uploadUrl, { method: 'PUT', headers, body })`；失败展示 `error.message`，保留重试（重新申请 URL，**不必**换 version 若尚未 publish）。
4. **发布按钮**：三文件 PUT 成功后再点发布；发布中禁用重复提交。
5. **权限门控**：无 `api.chat.gifts.manage` 时隐藏入口或展示只读目录。
6. **与聊天隔离**：页面路由、状态不依赖 `conversationId`；可在全局设置模块挂载。

可选：发布成功后调用 `GET /gifts/manage/entries` 展示 `publicUrlPreview` / `objectKeys` 供运营核对。

---

## 6. TypeScript 类型（示意）

```ts
type GiftAssetSlot = 'animation' | 'thumb' | 'poster';

type GiftAnimationFormat =
  | 'lottie'
  | 'webm'
  | 'apng'
  | 'png'
  | 'svga';

interface GiftUploadUrlRequest {
  code: string;
  version: string;
  slot: GiftAssetSlot;
  contentType: string;
  contentLength: number;
  animationFormat?: GiftAnimationFormat;
}

interface GiftUploadUrlResponse {
  code: string;
  version: string;
  slot: GiftAssetSlot;
  uploadUrl: string;
  method: 'PUT';
  headers: Record<string, string>;
  objectKey: string;
  expiresIn: number;
  publicUrlPreview: string | null;
}

interface GiftPublishRequest {
  code: string;
  version: string;
  name: string;
  animationFormat: GiftAnimationFormat;
  durationMs: number;
  sendable: boolean;
  disableOtherSendableForCode?: boolean;
  listOrder?: number;
  thumbImageExt?: string;
  includePoster?: boolean;
  posterImageExt?: string;
}
```

---

## 7. CORS 与联调（前端需知）

| 操作 | 谁配 | 前端现象 |
| --- | --- | --- |
| 预签名 **PUT** 上传 | S3 桶 CORS（允许来源、`PUT`、对应 headers） | 上传失败、浏览器控制台 CORS 错误 |
| 聊天页 **GET** 播放 SVGA | CloudFront / S3 对礼物前缀 **GET** | 发布成功但特效 404 / CORS，播放降级 poster |

上传联调可在设置页用 Network 看 PUT 是否 200；播放联调在聊天礼物特效层单独验（见 [支持svga-前端.md](./支持svga-前端.md) §五）。

---

## 8. 与 SVGA 播放改造的衔接

1. **先**：设置页完成上传 + 发布，`GET /gifts` 能拿到 `format: "svga"` 与 `animation.url`。
2. **再**：聊天礼物播放器对 `svga` 分支按需加载播放器；未知 format 仍降级卡片 / `posterUrl`。
3. 目录缓存：发布后建议使聊天侧重拉 `GET /gifts`（或短 TTL），避免仍读旧 `png` 占位。

播放行为、队列、去重、验收清单**不以本文为准**，以 [支持svga-前端.md](./支持svga-前端.md) 与 [gift-frontend-integration.md](./gift-frontend-integration.md) 为准。

---

## 9. 上传发布验收清单

- [ ] 无 `conversationId` 仅在设置页完成 rose@2 SVGA 三件套上传 + 发布。
- [ ] `disableOtherSendableForCode: true` 后，面板只新发新版；历史消息 `giftVersion` 仍为旧版时可重播旧动画。
- [ ] PUT 的 `Content-Length` / `Content-Type` 与 `upload-url` 申请一致。
- [ ] 超 20MB 动画、错误 Content-Type 在申请阶段被拒绝。
- [ ] 无管理权限账号看不到入口或 403。
- [ ] 发布后立即 `GET /gifts` 可见 SVGA 条目；普通用户可 `giftCode` 发送（与现有发送接口一致）。

---

## 10. 相关文档

- [gift-frontend-integration.md](./gift-frontend-integration.md) — 目录、发送、实时、播放规则总览  
- [支持svga-前端.md](./支持svga-前端.md) — SVGA 播放器与聊天特效验收  
- [gift-backend-evaluation.md](./gift-backend-evaluation.md) — 后端实现与升版选版说明  