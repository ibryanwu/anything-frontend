# 前端项目评估 Prompt：聊天礼物选择器与特效播放

> **状态（已修订）**  
> 后端契约与产品自动播放规则**已锁定并实现**。本文件保留为「前端仓库内实现评估」思路，不再当作两端协议草案来源。  
> - 对接与契约真相：[gift-frontend-integration.md](./gift-frontend-integration.md)  
> - 后端评估与实现：[gift-backend-evaluation.md](./gift-backend-evaluation.md)  
> - 实时/Timeline 基线：[../chat-timeline-frontend-integration.md](../chat-timeline-frontend-integration.md)

请作为**前端仓库**的开发负责人：在**遵守已锁定契约**的前提下，核查前端现有聊天实现，输出可落地的前端实施方案（组件拆分、播放器选型、改动清单与人日）。协议字段不要再自拟；有出入以对接文档为准。

---

## 已锁定（评估时不得再当待选项）

| 项 | 锁定结论 |
| --- | --- |
| 目录 | `GET /api/v1/gifts`；字段含 `sendable`（不是 `enabled`） |
| 发送 | 复用 `POST /api/v1/conversations/:id/messages`，传 `giftCode`；无顶层 `type=GIFT` |
| 识别礼物 | `segments[].type === "gift"`；字段 `raw/giftCode/giftVersion/giftName/thumbnailUrl` |
| 动画 | 消息内不存动画 URL；用 `giftCode+giftVersion` 查目录 |
| 实时 | 复用 `chat.event` / `message.created`；与 REST gift 段同形 |
| 播放 id | 自动播去重用服务端 `message.id`；`clientMessageId` 只做发送幂等/乐观对账 |
| 自动播 | 当前可见会话收到新礼物可播；发送方 REST 成功后自播一次 |
| 不自动播 | 首屏/历史分页/`message-sync`/切会话合并 |
| 多标签 | 第一版只保证当前标签页去重 |
| 音效 | 默认关 |
| 互斥 | `giftCode` 不可与非空 `body` / 非空 `imageKeys` 混发；空串/`[]` 视为未提供 |
| 范围 | 一对一、少量免费礼物、无钱包/连击/背包/群聊礼物 |

素材格式仍可评估，但播放器必须按目录 `animation.format` 分支；当前后端占位为 `png`，未知 format → 降级卡片/poster。

---

## 共同背景与约束

在现有对话 App 增加聊天礼物特效：选礼物发送 → 对方当前聊天页覆盖式动画 → 时间线保留礼物卡片。视觉接近直播间送礼，第一版克制、可降级。

本轮在**前端仓库**做代码核查与实现方案；可输出评估 Markdown。基于真实路径/组件引用；区分「前端已确认现状、建议实现、仍待确认（仅限前端/素材）」。不要把本 prompt 的旧候选表或未读对接文档当成事实。

已知后端能力（已实现，前端侧验证联调即可）：LIVE 发送、`Idempotency-Key`、Socket.IO 房间、`timeline_seq`、`message-sync`、礼物目录与 gift segment。尽量复用现有消息通道，不为礼物另建聊天系统。

第一版边界：

- 3–5 个配置型免费礼物，数量固定 1。
- 发送、实时接收、礼物卡片、特效与手动重播。
- 无充值/钱包/排行榜/连击/背包/礼物后台/群聊礼物。
- 真素材可后补；先用占位目录接面板/卡片/队列；播放器按 format 可替换。

---

## 一、核查现有前端实现（本轮重点）

检查聊天页、输入工具栏、消息类型渲染、时间线、发送状态、REST、Socket、重连补拉、状态管理、弹层：

- 真实技术栈、移动端布局、安全区、Portal、z-index、滚动容器、SSR 边界。
- 「实时入库」与「历史/sync 合并」是否同入口；如何给消息打 `source`，避免误触发自动播。
- 乐观消息与 REST/Socket 合并；重挂载/重复订阅是否重复副作用。
- 现有 CDN/CSP/缓存/播放器依赖；**不能假定已有 Lottie**。
- 无真素材时列出所需格式与样例；不声称视觉已验证。

---

## 二、交互方案（在锁定规则内细化）

结合现有聊天风格，动画仅触发时出现：

1. 工具栏礼物入口；底部面板只展示 `sendable` 项（缩略图、名称、选中 + **明确发送按钮**）。
2. 发送 pending；重试复用同一 `Idempotency-Key` + `clientMessageId`；新赠送换新 ID。
3. 卡片：`thumbnailUrl` + `giftName` + 重播；兼容失败重试。
4. 特效覆盖会话可视区；跳过/关闭；不长时间阻断输入。
5. 默认无声；`prefers-reduced-motion` 时静态提示或只高亮卡片。
6. 切会话、离路由、页面隐藏、播放器错误时清理动画与队列，禁止错会话播放。

---

## 三、素材与播放器评估（仍开放）

不要预设一种格式通吃。按前端依赖与**将交付的真素材**主推第一版实现；占位阶段可用 PNG + CSS。

| 候选 | 评估点 |
| --- | --- |
| 透明 PNG/WebP + CSS | 成本低；适合占位与降级 |
| 动态 WebP/APNG | 循环、结束时机、体积 |
| Lottie | JSON + 播放器；性能与体积 |
| 视频 / WebM | 透明通道与 iPhone 兼容，不默认可用 |
| SVGA 等 | 仅现有依赖支持时评估 |

输出统一适配：`load / play / stop / dispose`、完成/失败、超时兜底；无结束事件时用目录 `durationMs`。JSON 只作数据，不作 HTML/脚本执行。

---

## 四、播放调度与去重（须符合已锁定规则）

独立于消息列表的调度；伪代码或状态图至少包含：

- `IDLE → LOADING → PLAYING → DONE/FAILED/CANCELLED`；失败/超时释放队列。
- FIFO、加载超时、最大时长、最大队列；建议值与原因。
- 队列满：丢弃特效任务，**保留消息**。
- `message.id` 去重；pending 用 `clientMessageId` 对账，**拿到服务端 id 后再入队**；REST/Socket 先到都不重复播。
- 历史/初始化/`message-sync` 不入自动队列；禁止用「列表变长」推断新礼物。
- 去重作用域：当前标签页即可（已锁定）；不要在方案里再把跨标签 exactly-once 写成第一版必做。
- 失败降级 poster/卡片；不触发重复发送。

细节与示例见 [gift-frontend-integration.md](./gift-frontend-integration.md) §4。

---

## 五、性能与兼容

按需加载、目录缓存、预加载策略（勿预载全部大动画）、重试上限、资源释放、真机清单（iPhone Safari / Android Chrome / 桌面）。本轮评估阶段可不引入依赖、不建示例站。

---

## 六、验收与交付格式

重点：连送、REST/Socket 乱序、重复事件、重挂载、历史/重连不误播、隐藏页、切会话、加载失败、动画不结束、reduced-motion、未知 gift segment 回退 `raw`、手动重播。

输出中文 Markdown，建议包含：

1. 前端现有能力与证据表（路径/组件）。  
2. 面板、卡片、播放层交互（对齐锁定规则）。  
3. 推荐素材格式与播放器（占位 → 真素材迁移路径）。  
4. 组件/状态拆分与去重伪代码。  
5. 引用对接文档中的类型/JSON；**只列前端实现差异，不再重开协议争议**。  
6. 按文件拟改动清单。  
7. 必须 / 可选 / 暂缓。  
8. 人日：素材、开发、联调、真机。  
9. 风险与素材交付要求；产品决策以对接文档已锁定项为准，仅补充前端独有待决（如「点选即送 vs 选中+发送」）。

优先回答：能否复用现有消息通道（答案应为能）、如何避免重复/历史误播、哪种素材接入最省事。评估阶段可不编码；不要把占位素材效果当成已验证结论。实现阶段以对接文档开工。
