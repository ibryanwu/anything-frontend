# 发送框左侧 — 微信方括号表情选择器（前端方案）

关联：

- [chat-timeline-frontend-integration.md](./chat-timeline-frontend-integration.md)（§6.2 渲染、§12.1 发 LIVE）
- [emoji/README.md](./emoji/README.md)（字典数据与版本）

---

## 1. 目标与约束

| 项 | 说明 |
|---|---|
| 产品位置 | 会话底栏：**输入框左侧**增加「表情」按钮；点击展开面板（Popover / BottomSheet） |
| V1 表情形态 | **微信文本 token**（如 `[微笑]`、`[偷笑]`），与导入 Timeline 一致 |
| 发送协议 | **不新增字段**：仍 `POST .../messages` 的 `body` 纯字符串；服务端按会话 `sourcePlatform` + `v1` 字典自动 `segmentMessageBody` |
| Unicode 表情 | 可选二期：系统 emoji 键盘插入 `😂` 等，会落在 `text` segment；本文档以方括号字典为主 |
| 安全 | 输入框与气泡均 **纯文本** 渲染；禁止对 `body` / segment 做 `dangerouslySetInnerHTML` |

后端行为（无需前端改协议）：

- 发送时对 `body` 做 **首尾 trim**（中间 token 不动）。
- 字典命中 → `type: "emoji"` segment；未命中 → 留在 `text` 中。
- `assetUrl` 多为 `null` 时，气泡内用 `label` 或 `raw` 展示（与 Timeline 一致）。

---

## 2. 数据流

```text
进入会话
  → 读 conversation.sourcePlatform（默认 "wechat"）
  → GET /api/v1/emoji-dictionaries/v1?sourcePlatform={platform}
  → 本地缓存（version + platform 为 key）

用户点选表情
  → 在输入框光标处插入 token 字符串（如 "[偷笑]"）
  → 用户点发送
  → POST /messages { body: "…[偷笑]…" } + Idempotency-Key
  → 201 响应含 segments[]，与历史消息同一套渲染组件
```

```mermaid
flowchart LR
  dict["GET emoji-dictionaries/v1"]
  composer["Composer body 纯文本"]
  send["POST /messages"]
  seg["服务端 segmentMessageBody"]
  bubble["MessageBubble segments"]

  dict --> picker["EmojiPicker 网格"]
  picker --> composer
  composer --> send
  send --> seg
  seg --> bubble
```

---

## 3. 依赖 API

### 3.1 表情字典

```http
GET /api/v1/emoji-dictionaries/v1?sourcePlatform=wechat
Authorization: Bearer <CHAT_ACCESS_TOKEN>
```

典型响应字段：

| 字段 | 用途 |
|---|---|
| `dictionaryVersion` | 固定 `v1`；与消息 `emojiDictionaryVersion` 对齐 |
| `sourcePlatform` | 与会话一致 |
| `segmentSchemaVersion` | 渲染兼容用，当前为 `1` |
| `items[]` | `token`, `emojiKey`, `label`, `assetUrl` |

说明：`items` 含 **canonical + 别名**（约 300+ 行）。选择器网格应 **按 `emojiKey` 去重**，每种表情只展示一格，避免 `[偷笑]` 与 `[Chuckle]` 重复。

**推荐去重规则（仅 UI，不改 API）：**

1. 将 `items` 按 `emojiKey` 分组。
2. 每组选 **canonical token**：优先 `token` 匹配 `^\[[\u4e00-\u9fff0-9]+\]$`（方括号内为中文/数字）；若无则取字典 JSON `entries` 中同 `emojiKey` 的 token（可静态嵌入首屏 144 列表，或与分组后第一条一致）。
3. 插入正文时始终使用该 canonical `token`，保证与微信导出体一致。

`assetUrl` 为空时，网格内显示 `label` 文字或占位图；有 `assetUrl` 时用 `<img>`（注意预签名过期，见 §6）。

### 3.2 发送 LIVE

```http
POST /api/v1/conversations/{conversationId}/messages
Idempotency-Key: <uuid>
Content-Type: application/json

{ "body": "这几天最好的一次[偷笑]", "clientMessageId": "<optional>" }
```

前置：当前用户已 `PATCH /members/me` 绑定 `participantId`。

---

## 4. UI 布局建议

```text
+------------------------------------------------------------------+
|  [表情]  |  多行输入框（plain textarea / contenteditable 慎用）  | [发送] |
+------------------------------------------------------------------+
        ^
        左侧主按钮；右侧保留发送（或 Enter 发送策略与现有一致）
```

| 组件 | 行为 |
|---|---|
| `EmojiTrigger` | 图标按钮，`aria-label="选择表情"`；切换面板开合 |
| `EmojiPanel` | 宽 280–320px，最高 40vh 可滚动；顶部可选搜索（按 `label` / `token` 过滤） |
| 网格 | 8–10 列；每格 `emojiKey` 一项；`title={label}`，`onClick` → 插入 token |
| 面板定位 | 桌面：输入条上方 Popover；移动端：BottomSheet，避免挡住键盘 |

**插入逻辑：**

- 记住 `selectionStart` / `selectionEnd`（受控 `textarea`）。
- 插入字符串 = 选中的 canonical `token`（含方括号）。
- 光标移到 token 之后；不收起面板（连续点多个表情）或第二次点击空白收起（产品二选一）。

**与图/视频/礼物入口：** 图片、视频、礼物已收入 **「添加」操作层**（原礼物位改为 `+`），见 [chat-composer-attach-sheet-frontend.md](./chat-composer-attach-sheet-frontend.md)。底栏顺序建议：`[表情] [添加] [输入框] [发送]`。

---

## 5. 前端状态与模块

建议拆分（命名仅作参考）：

```text
hooks/useEmojiDictionary(platform, version = 'v1')
  - React Query / SWR：staleTime 30m，key: ['emoji-dict', platform, version]
  - token 将过期时随 CHAT 登录刷新（assetUrl 依赖 Bearer 剩余寿命）

components/ChatComposer
  - body: string
  - onSend → POST messages

components/WechatBracketEmojiPicker
  - items: deduped by emojiKey
  - onPick(token: string)
```

**评论框复用：** `POST .../comments` 同样是 `{ body }` 纯文本，无 segments 响应；若评论也要表情，共用同一 Picker + 同一字典缓存即可（评论展示若仅纯文本，可直接显示 `[偷笑]` 或本地用字典把 token 映射为 label）。

---

## 6. 渲染与缓存

1. **气泡**：必须用服务端返回的 `segments`（§6.2），与导入消息同一组件 `SegmentLine`。
2. **assetUrl**：随聊天 token 签发，**不要长期缓存**；失效后重新 `GET emoji-dictionaries` 或等下一条消息 hydrate。
3. **字典版本**：若某条消息 `emojiDictionaryVersion !==` 本地缓存版本，拉新字典；旧消息仍按各自版本展示（V1 仅 `v1`）。

可选：输入框下方一行「轻预览」——在前端用与后端相同规则对 `body` 做 bracket 分段（仅 UX，**不以预览结果代替发送后的 segments**）。实现可参考后端 `segmentMessageBody` 契约：完整 token 命中字典才拆 `emoji`。

---

## 7. 排序与分组（体验）

微信习惯按类别分 Tab（默认 / 表情 / 物品…）。V1 字典未带分类字段，建议：

- **单页网格**：按 `label` 拼音或字典 JSON `entries` 顺序排列（与 `docs/emoji/wechat-emoji-dictionary.json` 中 `entries` 顺序一致即可）。
- **搜索**：过滤 `label` 与 `token`（含别名行的 `token`，便于搜 "Chuckle" 仍插入 `[偷笑]`）。

---

## 8. 错误与边界

| 情况 | 处理 |
|---|---|
| 字典 404 | 隐藏 Picker 或 Toast「表情字典不可用」，仍允许纯文本发送 |
| 未绑定 participant | 发送 422 `UNMAPPED_PARTICIPANT`；发送按钮应与服务端前置条件一致 |
| 仅空格 body | 400 `EMPTY_BODY` |
| 超长 body | 413/422；输入框 `maxLength` 与 `CHAT_MAX_SINGLE_MESSAGE_BYTES` 对齐 |
| Token 过期 | 401 → 重新登录后再拉字典 |

---

## 9. 验收清单

- [ ] 会话底栏输入框 **左侧** 有表情入口，面板可点选插入 `[xxx]`
- [ ] 插入后 `body` 可见原文字符串，发送成功 `201`
- [ ] 时间线中该 LIVE 消息出现 `segments` 中 `type:"emoji"`，且 `join(raw)===bodyRaw`
- [ ] `[偷笑]` 等已入库字典 **不再** 出现 `UNKNOWN_BRACKET_TOKEN`（导入场景 reparse 后同理）
- [ ] 网格无重复 `emojiKey`；英文别名仅用于搜索映射到 canonical token
- [ ] `assetUrl === null` 时 UI 不崩溃，回退 `label`/`raw`
- [ ] 旧版 `body`+`imageKeys`：先文本后图；新版 `segments`：按数组顺序交错文字与图片，且不与 `body`/`imageKeys` 混发

---

## 10. 后续扩展（非 V1 必做）

- 上传 `asset_key` 后网格显示缩略图（字典 UPSERT 即可，前端无协议变更）。
- 系统 Unicode Emoji Picker（与方括号字典并列 Tab）。
- 后端在字典 API 增加 `canonicalToken` / `isAlias` 字段，简化去重（需单独迭代）。