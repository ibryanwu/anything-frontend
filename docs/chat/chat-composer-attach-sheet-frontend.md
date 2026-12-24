# 会话底栏「添加」操作层（图片 / 视频 / 礼物）— 前端对接说明

版本：V1.0  
日期：2026-12-24  
关联：

- [chat-composer-emoji-picker-frontend.md](./chat-composer-emoji-picker-frontend.md)（表情入口，**不进**本操作层）
- [chat-message-images-upload-frontend.md](./chat-message-images-upload-frontend.md)
- [chat-message-videos-upload-frontend.md](./chat-message-videos-upload-frontend.md)
- [gift/gift-frontend-integration.md](./gift/gift-frontend-integration.md)
- [chat-timeline-frontend-integration.md](./chat-timeline-frontend-integration.md)（§2.2.2、`POST .../messages`）

---

## 1. 产品变更摘要

| 变更前（常见实现） | 变更后 |
|---|---|
| 底栏左侧多个入口：礼物图标、图片图标等并列 | **原礼物位改为「添加」图标（`+`）** |
| 礼物单独打开礼物面板 | 点 **添加** → 弹出 **操作层**（Popover / BottomSheet / ActionSheet） |
| 图片在独立按钮选图 | **图片、视频、礼物** 三项均从该操作层进入 |
| 表情多在输入框旁 | **表情仍独立**：不进操作层（协议为 `body` 方括号 token，见表情专项文档） |

目标：底栏更简洁；富媒体与礼物统一从一层发起，后端 API **不变**，仅调整前端 IA 与状态机。

---

## 2. 底栏布局（推荐）

```text
+------------------------------------------------------------------+
|  [表情]  |  [添加 +]  |  多行输入框                           | [发送] |
+------------------------------------------------------------------+
              |
              v
        +------------------+
        |  图片             |
        |  视频             |
        |  礼物             |
        +------------------+
```

| 控件 | `aria-label` 建议 | 说明 |
|---|---|---|
| `EmojiTrigger` | `选择表情` | 与现网表情文档一致，**保留在输入框左侧** |
| `AttachTrigger` | `添加图片、视频或礼物` | **占用原礼物按钮槽位**；图标为 `+` / `add`，勿再用礼物礼盒作主入口 |
| 输入框 | — | 纯文本 `body` + 待发 `segments` 草稿区（见 §4） |
| 发送 | `发送` | 见 §5 发送聚合规则 |

**桌面**：操作层为输入条上方的 Popover（宽 240–280px）或靠 `+` 对齐的小菜单。  
**移动端**：优先 **BottomSheet**（拇指区、与键盘共存），三项为大行列表或宫格（每项带图标 + 文案）。

操作层打开时：

- 点击蒙层 / 二次点 `+` / 系统返回 → 关闭；
- 从某项进入子流程（系统选图、礼物宫格）后，可按产品选择「关闭操作层」或「保留上一层」；**建议进入子面板后关闭一级菜单**，避免层层叠层。

---

## 3. 操作层菜单项与后端能力

| 菜单项 | 用户动作 | 对接文档 | 发送时协议要点 |
|---|---|---|---|
| **图片** | 调起相册/文件，选 1～9 张（jpg/png/gif，单张 ≤10MB） | [message-images](./chat-message-images-upload-frontend.md) | `POST .../message-images` → `segments[].type: "image"` |
| **视频** | 选 1 个 mp4/mov/webm（≤100MB） | [message-videos](./chat-message-videos-upload-frontend.md) | upload-url → PUT S3 → complete → `segments[].type: "video"` |
| **礼物** | 打开礼物选择（同原礼物面板内容） | [gift-frontend-integration](./gift/gift-frontend-integration.md) | **仅** `giftCode`；与正文/图/视频 **互斥** |

操作层 **不包含**：

- 微信方括号表情（仍走 `body` + 字典）；
- 相册/表情 Tab 的 `library-images` 入库（会话筛选内能力，非底栏添加）；
- 运营礼物素材上传（设置/内管）。

---

## 4. 前端状态机（待发草稿）

建议在 Composer 维护**单一待发信封**（与后端一次 `POST .../messages` 对齐）：

```ts
type ComposerDraft =
  | { kind: 'text'; body: string }
  | { kind: 'segments'; blocks: Array<TextBlock | ImageBlock | VideoBlock> }
  | { kind: 'gift'; giftCode: string; giftPreview?: GiftCatalogItem };

type TextBlock = { type: 'text'; text: string };
type ImageBlock = { type: 'image'; objectKey: string; assetUrl?: string | null; mimeType: string };
type VideoBlock = { type: 'video'; objectKey: string; assetUrl?: string | null; mimeType: string };
```

### 4.1 互斥规则（与后端一致）

| 已有草稿 | 用户在操作层点 | 前端行为 |
|---|---|---|
| 纯文字 / `segments` 含 text±图 | **图片** | 允许：上传后 **追加** `image` 块（总图 ≤9）；若已有 **video** → **禁止**，Toast「不能同时发图和视频」 |
| 纯文字 / `segments` 含 text±图 | **视频** | 若已有任意 **image** → 禁止；否则上传后设 **单 video** 块（每条消息最多 1 个视频） |
| 任意非空草稿 | **礼物** | **清空**图/视频草稿，或提示「送礼物将取消当前图片/视频」后切到 `kind: 'gift'` |
| `kind: 'gift'` | **图片 / 视频** | 提示先取消礼物，或一键清空礼物再选图/视频 |
| 含 **video** | **图片** | 禁止 |
| 含 **image** | **视频** | 禁止 |

后端校验失败码仍为 `VALIDATION_FAILED`（混发、多视频等）；前端应在进子流程前拦截，减少无效上传。

### 4.2 各子流程简述

**图片**

1. `input[type=file accept=image/jpeg,image/png,image/gif multiple]`（最多 9）。
2. `POST .../message-images`（`FormData` 字段 `files`）。
3. 将返回的 `items[].objectKey` 写入 `kind: 'segments'`；可与输入框文字合并为交错 `segments`（发送时按序提交）。

**视频**

1. `accept=video/mp4,video/quicktime,video/webm`，单次 1 个。
2. `POST .../message-videos/upload-url` → `PUT uploadUrl` → `POST .../message-videos/complete`。
3. 写入单个 `video` 块；**必须**用 `segments` 发消息，不可只用 `body`。

**礼物**

1. 操作层点「礼物」→ 展示 **GiftPickerPanel**（内容与原底栏礼物面板相同：`GET /api/v1/gifts`，仅 `sendable`）。
2. 用户选中 + 确认发送（或产品定的「点选即送」）→ `POST .../messages` 仅 `{ giftCode, clientMessageId }`。
3. 发送成功关闭面板；特效队列逻辑不变（见礼物文档 §3.3）。

---

## 5. 发送按钮聚合逻辑

```text
若 draft.kind === 'gift' 且已选 giftCode
  → POST { giftCode, clientMessageId }（body/imageKeys/segments 为空或省略）

若 draft.kind === 'segments' 且 blocks 非空
  → POST { segments: [...], clientMessageId }
  → 每项 image: { type, assetKey: objectKey }
  → 每项 video: { type, assetKey: objectKey }
  → 每项 text: { type, text }

若仅输入框有文字、无图/视频/礼物
  → POST { body: trimmedText, clientMessageId }  （与现网纯文本一致）

三者勿在一次请求中混用 giftCode + segments + 非空 body。
```

写操作统一带 `Idempotency-Key`；图/视频上传未完成时发送按钮应 **disabled** 或显示上传进度。

---

## 6. 输入框上方预览（可选 UX）

| 草稿类型 | 预览区 |
|---|---|
| 多图 | 横向缩略图条，`assetUrl` 预览，可删单张 |
| 视频 | 单行「已选视频」+ 可选 `<video>` 预览；无 `posterUrl` 时用占位 |
| 礼物 | 缩略图 + 名称（来自目录项） |
| 文字 | 仅输入框，不重复展示 |

引用（Quote）与预览并存：引用条仍在输入框上方，与图片/视频草稿条上下排列。

---

## 7. 操作层 UI 规范

| 项 | 建议 |
|---|---|
| 图标 | 图片：相册；视频：摄像机；礼物：礼盒（**仅在菜单行内**，不作底栏主按钮） |
| 禁用态 | 上传中、屏锁未解锁、无 `participantId` 绑定时，灰显 `+` 或菜单项 |
| 权限 | 与现网一致：须为会话成员；礼物目录需 `api.chat.use` |
| 无障碍 | `AttachTrigger` 控制 `aria-expanded`；菜单项为 `role="menuitem"` |

---

## 8. 与历史文档的对应关系

| 文档原描述 | 本方案调整 |
|---|---|
| gift §3.1「入口与表情并列」 | 礼物入口改为：**添加 → 礼物**；表情仍并列 |
| emoji §4「[表情][图片]…」 | 改为 **[表情][添加][输入框][发送]** |
| timeline §2.2.2 仅写图/segments | 视频见 [message-videos](./chat-message-videos-upload-frontend.md)；本方案只规定 **从哪点进去** |

后端接口路径、字段、错误码 **无新增**；前端改造以路由/组件重组为主。

---

## 9. 验收清单

- [ ] 底栏原礼物主按钮已替换为 **添加（+）**，礼盒不再作为主入口。
- [ ] 点开添加层可见 **图片 / 视频 / 礼物** 三项，表情仍在独立按钮。
- [ ] 图片：多图上传 + `segments` 发送与 [message-images](./chat-message-images-upload-frontend.md) 一致。
- [ ] 视频：直传三步骤 + 单视频 `segments` 与 [message-videos](./chat-message-videos-upload-frontend.md) 一致。
- [ ] 礼物：面板行为与 [gift-frontend-integration](./gift/gift-frontend-integration.md) 一致，发送仅 `giftCode`。
- [ ] 图+视频、礼物+图/视频 在前端被拦截；纯文字发送不受影响。
- [ ] 移动端 BottomSheet、桌面 Popover 关闭与焦点回归正常。