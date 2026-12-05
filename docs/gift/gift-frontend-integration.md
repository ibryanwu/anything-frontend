# 聊天礼物 — 前端对接方案

关联：

- [gift-backend-evaluation.md](./gift-backend-evaluation.md)（后端已落地契约）
- [gift-frontend-evaluation-prompt.md](./gift-frontend-evaluation-prompt.md)（前端评估提纲）
- [chat-timeline-frontend-integration.md](../chat-timeline-frontend-integration.md)（§6.2 渲染、§12 实时）
- [chat-composer-emoji-picker-frontend.md](../chat-composer-emoji-picker-frontend.md)（底栏入口范式）

后端状态：**礼物目录 / 发送 / 实时 / 历史已实现（占位素材）**。前端可并行接面板、卡片、播放队列；真素材与播放器格式可后换。

本仓库无前端代码；下文「验证」指对照前端评估 prompt 与**已确认后端契约**，给出可执行对接方案，而非声称已核查某前端仓库。

---

## 1. 对前端评估 prompt 的验证结论

| Prompt 候选 | 验证结果 | 前端应对 |
| --- | --- | --- |
| `GET /chat/gifts` | **否** → `GET /api/v1/gifts` | 前缀与现网 Chat API 一致 |
| 发送扩 `type=GIFT` | **否** | 同 `POST .../messages`，传 `giftCode`；用 `segments[].type === "gift"` 识别 |
| 嵌套 `gift` 对象 / 顶层 `type` | **否** | 字段在 gift segment 内：`giftCode/giftVersion/giftName/thumbnailUrl/raw` |
| 动画目录 `enabled` | **改为 `sendable`** | 面板只展示 `sendable===true`；重播用 `code+version` 查全量条目 |
| 复用 `message.created` | **是** | 与文本/图片同一 `chat.event` |
| 播放 id = `message.id` | **是** | `clientMessageId` 只做发送幂等/乐观对账 |
| 历史不自动播 | **是（产品已锁）** | 勿把 timeline / message-sync 增量当「新礼物」入队 |
| 发送方成功自播 | **是（已锁）** | REST 201 成功后入队一次 |
| 多标签严格只播一次 | **否（已锁）** | 仅当前标签页 `Set<messageId>` |
| 音效默认关 | **是** | 第一版可无声 |
| 素材已定 | **否** | 目录 `animation.format` 现为占位 `png`；播放器按 format 分支，未知则降级卡片 |

**结论：** 可复用现有消息通道（REST 发送 + Socket `chat.event` + message-sync）。不要新建礼物专用聊天系统。主要前端工作是：目录缓存、底栏面板、`gift` segment 卡片、独立播放调度器、来源区分（realtime/send vs history/sync）。

---

## 2. API 速查

鉴权、信封、错误形与现网一致：`Authorization: Bearer`；成功体 `{ data, requestId }`；错误 `{ error: { code, message, details? }, requestId }`。写操作必带 `Idempotency-Key`。

### 2.1 拉目录

```http
GET /api/v1/gifts
Authorization: Bearer <CHAT_ACCESS_TOKEN>
```

```json
{
  "data": {
    "items": [
      {
        "code": "rose",
        "version": "1",
        "name": "玫瑰",
        "thumbnailUrl": "https://cdn.example.com/gifts/rose/v1/thumb.png",
        "animation": {
          "format": "png",
          "url": "https://cdn.example.com/gifts/rose/v1/animation.png",
          "durationMs": 1500,
          "posterUrl": "https://cdn.example.com/gifts/rose/v1/poster.png"
        },
        "sendable": true
      }
    ]
  },
  "requestId": "…"
}
```

- 进入聊天模块或打开面板时拉取；按会话生命周期内存缓存即可（条目少）。
- **选择器**：`items.filter(i => i.sendable)`。
- **重播解析**：`items.find(i => i.code === giftCode && i.version === giftVersion)`；找不到 → 只用消息快照缩略图 + 名称，不报发送失败。

### 2.2 发送礼物

```http
POST /api/v1/conversations/{id}/messages
Authorization: Bearer <CHAT_ACCESS_TOKEN>
Idempotency-Key: <uuid>
Content-Type: application/json

{
  "giftCode": "rose",
  "clientMessageId": "<uuid>",
  "body": "",
  "imageKeys": []
}
```

| 规则 | 说明 |
| --- | --- |
| 必填 | `giftCode`；`Idempotency-Key` |
| 推荐 | `clientMessageId`（乐观对账）；重试复用同一 `Idempotency-Key` + 同一 `clientMessageId` |
| 互斥 | 不要带非空 `body` 或非空 `imageKeys`；`""` / `[]` / 省略均可 |
| 数量 | 固定 1，无 `quantity` 字段 |
| 成功 | `201`，`data` 为完整 LIVE 消息（含 `sender`、`segments` 中 gift 段） |
| 自身 WS | 可能再收到同 `message.id` 的 `message.created` → 列表去重；播放队列也按 `message.id` 去重 |

错误（礼物相关）：

| HTTP | `error.code` | UI |
| --- | --- | --- |
| 400 | `VALIDATION_FAILED` | 勿混发正文/图 |
| 400 | `GIFT_UNKNOWN` | 刷新目录 |
| 422 | `GIFT_DISABLED` | 刷新目录，去掉不可送项 |
| 409 | `IDEMPOTENCY_KEY_REUSED` | 同 key 不同 payload；换新 key 再送 |

### 2.3 实时

- 事件：`chat.event`，`type: "message.created"`。
- `message.segments` 中 gift 段与 REST **同形**（含 `thumbnailUrl`）。
- 断线：`message-sync?afterSeq=` 补洞；**补洞结果不自动播放**。

### 2.4 Gift segment 类型

```ts
type GiftSegment = {
  type: 'gift';
  raw: string; // 如 "[礼物:rose]"
  giftCode: string;
  giftVersion: string;
  giftName: string;
  thumbnailUrl: string | null;
};

function isGiftMessage(segments: { type: string }[]): boolean {
  return segments.some((s) => s.type === 'gift');
}
```

判定礼物消息：看 `segments`，**不要**找顶层 `type` / `MessageType`。  
未知 segment：继续按现网规则回退 `raw`（旧客户端友好）。

---

## 3. 交互对接（对齐评估 prompt §二）

### 3.1 底栏礼物面板

- 入口：与表情选择器并列（输入框左侧或同级工具），打开 BottomSheet / Popover。
- 只渲染 `sendable` 项：缩略图、名称、选中态；明确「发送」按钮（避免误触即送，若产品要「点选即送」需另确认；**默认建议：选中 + 发送**）。
- 发送中：按钮 pending；失败可重试（同 `Idempotency-Key` + `clientMessageId`）；新一次赠送换新 ID。

### 3.2 时间线礼物卡片

- 展示：`thumbnailUrl` + `giftName` + 「重播」。
- 走现有 LIVE 气泡布局（左右/`sender.isSelf`）；不支持编辑礼物正文（后端无编辑 API）。
- 软删：OWNER 可删；收到 `message.deleted` 从列表移除，并取消队列中未播的同 `message.id`。

### 3.3 特效层

- 覆盖当前会话可视区域（Portal + 高 z-index）；尊重安全区。
- 提供跳过/关闭；不长时间阻断输入。
- 默认无声；`prefers-reduced-motion` 时跳过动画，仅短暂静态提示或高亮卡片。
- 会话切换 / 路由离开 / `visibilitychange` hidden：`stop` 当前播放并清空队列（或仅清空「自动播」队列，手动重播任务可丢弃）。

---

## 4. 播放调度与去重（必须独立于消息列表）

### 4.1 来源标记（防历史误播）

入库消息时带上来源，**禁止** `useEffect(() => list.length)` 推断新礼物：

| 来源 | 自动入播放队列？ |
| --- | --- |
| REST 发送成功（本人） | 是（自播一次） |
| Socket `message.created`（当前已打开且可见的会话） | 是 |
| Timeline 首屏 / 翻页 | 否 |
| `message-sync` 重连补拉 | 否 |
| 切会话后合并缓存 | 否 |
| 手动点卡片「重播」 | 是（可跳过「已自动播过」去重，或使用 `replay:{messageId}:{nonce}`） |

页面隐藏或其他会话的实时事件：**不入队**；消息仍写入该会话缓存，回来后仅手动重播。

### 4.2 去重

- 自动播放：`playedAutoIds: Set<string>`，key = 服务端 `message.id`。
- REST 与 Socket 谁先到：先到者入队并记 id；后到者跳过播放，列表仍合并。
- 乐观 pending：用 `clientMessageId` 对账替换本地行；**等拿到服务端 `id` 后再入播放队列**（避免无 id 无法去重）。
- 作用域：当前标签页 + 当前浏览器会话内存即可；容量可 LRU 500。
- 不要求 BroadcastChannel / 跨标签 exactly-once。

### 4.3 队列状态机（建议）

```text
IDLE → LOADING → PLAYING → DONE | FAILED | CANCELLED | TIMEOUT
```

建议参数（可调）：

| 参数 | 建议 | 原因 |
| --- | --- | --- |
| 顺序 | FIFO | 连送可读 |
| 最大队列 | 5 | 满则丢弃**特效任务**，消息保留 |
| 加载超时 | 8s | 占位/弱网 |
| 最大播放时长 | `max(animation.durationMs + 500, 3000)` 且 ≤ 15s | 无结束事件时兜底 |
| 失败自动重试 | 0（自动路径） | 避免循环；手动重播可再试 |

伪代码：

```ts
function onGiftCandidate(msg: LiveMessage, source: 'send' | 'socket' | 'history' | 'sync' | 'manual') {
  if (!isGiftMessage(msg.segments)) return;
  if (source === 'history' || source === 'sync') return; // 仅卡片
  if (source !== 'manual' && playedAutoIds.has(msg.id)) return;
  if (source !== 'manual' && !isCurrentVisibleConversation(msg.conversationId)) return;
  if (source !== 'manual' && document.visibilityState !== 'visible') return;

  if (source !== 'manual') playedAutoIds.add(msg.id);
  enqueueEffect({ messageId: msg.id, gift: getGiftSegment(msg), source });
}
```

播放失败 → 降级 poster / 卡片高亮；**不**重发消息。

---

## 5. 素材与播放器（第一版可并行）

后端目录已预留 `animation.format: 'lottie' | 'webm' | 'apng' | 'png'`；当前占位均为 `png`。

| 格式 | 第一版建议 |
| --- | --- |
| `png` / 静态图 | **默认降级与占位主路径**：居中缩放 + 短 CSS（淡入/上浮），按时长结束 |
| `apng` / 动态 WebP | 有素材再启；注意循环与结束时机，用 `durationMs` 兜底 |
| `lottie` | 有 JSON 再引入播放器；勿把 JSON 当 HTML 执行 |
| `webm` | 需真机验证透明通道；不假定全 iPhone 可用 |

统一适配器边界：`load / play / stop / dispose` + `onComplete / onError`；超时强制 `dispose`。  
**不要**预加载全部大素材；仅预加载当前面板可见缩略图，动画按播放任务按需加载。

占位 URL 现为 `cdn.example.com`，联调前需后端换成真实长期 CDN；前端应对加载失败做卡片降级。

---

## 6. 建议组件拆分（前端仓库内）

| 模块 | 职责 |
| --- | --- |
| `GiftCatalogStore` | 拉目录、缓存、按 code+version 解析、`sendable` 过滤 |
| `GiftPickerPanel` | 底栏 UI |
| `GiftMessageBubble` | 卡片 + 重播按钮 |
| `GiftEffectOverlay` | 全屏/会话内覆盖层 + 跳过 |
| `GiftEffectQueue` | 调度/去重/超时；与消息 store 解耦 |
| 发送封装 | 复用现有 `sendLiveMessage`，增加 `giftCode` 分支 |

拟改动面（示意，按真实前端结构落文件）：composer 工具栏、消息渲染 switch（`case 'gift'`）、socket/sync 入库打 `source`、会话页挂载 Overlay。

---

## 7. 必须 / 可选 / 暂缓

| 级别 | 项 |
| --- | --- |
| 必须 | 目录拉取与面板；发送 `giftCode`；gift 卡片；来源区分；播放队列 + `message.id` 去重；跳过/会话清理 |
| 可选 | reduced-motion 精细动效；缩略图预加载；队列长度可配 |
| 暂缓 | 音效、连击、跨标签去重、钱包、真 Lottie/WebM 直至素材就绪 |

---

## 8. 联调清单

1. 发 rose → 本人自播一次；对端当前会话自动播；时间线出现卡片。  
2. 同消息 REST + Socket 乱序 → 只播一次。  
3. 刷新 / 翻历史 / 重连 sync → 不自动播；卡片可重播。  
4. 切走会话再发礼物 → 回到会话不自动播。  
5. `sendable:false` 项不出现在面板；历史 balloon/rose@v0 仍能解析动画或降级。  
6. 混发 `giftCode`+正文 → 400，不落库。  
7. 弱网加载失败 → 卡片仍在，不重复 POST。  
8. 旧客户端：未知 `gift` segment 显示 `raw`。

---

## 9. 工作量参考（前端）

| 块 | 人日（粗） |
| --- | --- |
| 协议接入 + 面板 + 卡片 | 1–2 |
| 播放队列与 Overlay | 1–2 |
| 占位 PNG 播放器 | 0.5 |
| 联调 | 0.5–1 |
| 真素材 / Lottie 等 | 素材到位后另计 |
| 真机（iPhone Safari / Android Chrome） | 0.5–1 |

---

## 10. 与后端已锁定差异一览（给前端评估文档用）

若前端仍按旧 prompt 草稿实现，请一次性改成：

1. 无 `type: "GIFT"` → `giftCode` + `segments[].type === "gift"`。  
2. 目录字段 `enabled` → `sendable`；接口 `/api/v1/gifts`。  
3. 动画靠目录版本解析，不靠消息内永久 `autoPlay`。  
4. 自动播放规则与多标签范围以本文 §1 / §4 为准（产品已锁）。
