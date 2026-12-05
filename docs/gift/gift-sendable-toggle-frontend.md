# 礼物可发送开关（sendable）— 前端对接

> 本文只讲**打开/关闭某条礼物是否可新发送**。上传 SVGA 见 [gift-svga-upload-frontend.md](./gift-svga-upload-frontend.md)；聊天面板发送与播放见 [gift-frontend-integration.md](./gift-frontend-integration.md)、[支持svga-前端.md](./支持svga-前端.md)。

---

## 1. 能力说明

| 项 | 说明 |
| --- | --- |
| 作用 | 修改目录条目的 `sendable`：面板是否展示、能否 `giftCode` 新发送 |
| 不影响 | 历史消息里的 `giftVersion` 仍可查目录重播；不删 S3 素材 |
| 鉴权 | 与 `GET /api/v1/gifts` 相同：`Authorization: Bearer <CHAT_ACCESS_TOKEN>`，权限 **`api.chat.use`**（`SUPER` 放行） |
| **不需要** | `api.chat.gifts.manage`（上传/发布仍要 manage） |
| 素材 | **不**校验 S3；适合关掉迁移种子占位礼物（rose/heart 等） |

`sendable: false` → 选择器不展示、新发送 `422 GIFT_DISABLED`（该 code 下无其它可发送版本时）。  
`sendable: true` → 再次出现在面板，可发送。

---

## 2. 推荐设置页流程

1. `GET /api/v1/gifts` 拉全量列表（含已关闭项）。
2. 表格展示：`name`、`code`、`version`、`animation.format`、`sendable` 开关。
3. 用户切换开关 → `PATCH /api/v1/gifts/sendable`。
4. 成功后用响应更新本地行，或再拉一次目录。
5. 聊天礼物面板：打开时重新 `GET /gifts`，只渲染 `sendable === true`。

列表过滤：

```ts
const pickerItems = items.filter((i) => i.sendable);
```

---

## 3. API

### 3.1 拉目录（含已关闭）

```http
GET /api/v1/gifts
Authorization: Bearer <CHAT_ACCESS_TOKEN>
```

成功信封：`{ data: { items: [...] }, requestId }`。  
每条含 `code`、`version`、`name`、`thumbnailUrl`、`animation`、`sendable`。

设置页应展示**全部**条目（含 `sendable: false`），以便重新打开。  
聊天底栏面板只展示 `sendable: true`。

### 3.2 开关可发送

```http
PATCH /api/v1/gifts/sendable
Authorization: Bearer <CHAT_ACCESS_TOKEN>
Content-Type: application/json
```

**请求体**

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `code` | 是 | 礼物码，如 `rose`、`heart-crystal` |
| `version` | 是 | 版本，如 `"1"` |
| `sendable` | 是 | `true` / `false` |
| `disableOtherSendableForCode` | 否 | 仅当 `sendable: true` 时有意义：先把同 `code` 其它版本设为不可发送 |

**关闭占位玫瑰**

```json
{
  "code": "rose",
  "version": "1",
  "sendable": false
}
```

**开启真礼物并确保同 code 仅此版本可发**

```json
{
  "code": "heart-crystal",
  "version": "1",
  "sendable": true,
  "disableOtherSendableForCode": true
}
```

**成功 `data`（与目录单条同形）**

```json
{
  "code": "rose",
  "version": "1",
  "name": "玫瑰",
  "thumbnailUrl": "https://…/thumb.png",
  "animation": {
    "format": "png",
    "url": "https://…/animation.png",
    "durationMs": 1500,
    "posterUrl": "https://…/poster.png"
  },
  "sendable": false
}
```

**错误**

| HTTP | `error.code` | 场景 |
| --- | --- | --- |
| 400 | `VALIDATION_FAILED` | 缺 code/version 等 |
| 400 | `GIFT_UNKNOWN` | 目录无此 code+version |
| 401/403 | 鉴权相关 | 无聊天 token 或无 `api.chat.use` |

不需要 `Idempotency-Key`。

---

## 4. TypeScript 示意

```ts
interface GiftCatalogItem {
  code: string;
  version: string;
  name: string;
  thumbnailUrl: string;
  animation: {
    format: 'lottie' | 'webm' | 'apng' | 'png' | 'svga';
    url: string;
    durationMs: number;
    posterUrl: string | null;
  };
  sendable: boolean;
}

interface SetGiftSendableRequest {
  code: string;
  version: string;
  sendable: boolean;
  disableOtherSendableForCode?: boolean;
}

async function setGiftSendable(
  token: string,
  body: SetGiftSendableRequest,
): Promise<GiftCatalogItem> {
  const res = await fetch('/api/v1/gifts/sendable', {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  const json = await res.json();
  if (!res.ok) throw json;
  return json.data as GiftCatalogItem;
}
```

---

## 5. UI 建议

- 开关旁注明：关闭后用户面板不可选，**已发出的历史礼物仍可展示/重播**。
- 种子占位（`format: png` 且 CDN 无真文件）建议默认关掉，只保留已上传的 SVGA。
- 同一 `code` 多 version 时，按 `code + version` 分行开关；开启新版可用 `disableOtherSendableForCode: true`。
- 切换成功后：通知聊天侧 **失效礼物目录缓存**（或下次打开面板强制重拉）。

---

## 6. 与上传发布的分工

| 操作 | 接口 | 权限 |
| --- | --- | --- |
| 上传 + 发布新素材 | `gifts/manage/upload-url` + `publish` | `api.chat.use` + **`api.chat.gifts.manage`** |
| 仅开/关可发送 | **`PATCH /gifts/sendable`** | 仅 **`api.chat.use`** |
| 用户送礼 | `POST .../messages` + `giftCode` | `api.chat.use` |

不要用 `publish` 去关种子礼物（会 HEAD S3，占位无文件会失败）；用本接口。

---

## 7. 验收清单

- [ ] 设置页能列出全部礼物（含 `sendable: false`）
- [ ] 关闭 `rose@1` 后，聊天面板不再出现玫瑰；`GET /gifts` 中该项 `sendable: false`
- [ ] 再打开后面板重新出现
- [ ] 关闭后尝试发送该 `giftCode` → `GIFT_DISABLED` 或面板根本选不到
- [ ] 无 `gifts.manage`、仅有 `api.chat.use` 的账号也能调本 PATCH（按产品若需再收紧鉴权另议）
- [ ] 历史含该礼物的消息卡片/重播仍可用目录 version 解析

---

## 8. 相关文档

- [gift-frontend-integration.md](./gift-frontend-integration.md) §2.1.3  
- [gift-svga-upload-frontend.md](./gift-svga-upload-frontend.md) — 上传发布  
- [支持svga-前端.md](./支持svga-前端.md) — 聊天 SVGA 播放  
