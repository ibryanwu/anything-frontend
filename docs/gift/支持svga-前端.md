# 聊天礼物 SVGA 播放 — 前端实施说明

本文只覆盖**聊天内 SVGA 特效播放**（含与现有礼物收发、队列、卡片的衔接）。运营在设置页**上传并发布** SVGA 见 [gift-svga-upload-frontend.md](./gift-svga-upload-frontend.md)。

---

## 0. 可否开工

| 项 | 状态 |
| --- | --- |
| 后端契约 | **已就绪**：`GET /api/v1/gifts` 含 `animation.format`（含 `svga`）；目录存 DB；发送/实时/历史 gift segment 同形 |
| 聊天播放改造 | **可以开工**：播放器选型、队列 `svga` 分支、降级逻辑可在前端仓库直接实施 |
| 真机特效验收 | **依赖**：运营发布至少一条 `format: "svga"` 的目录项 + CDN **GET CORS** 通过（见 [gift-svga-upload-frontend.md](./gift-svga-upload-frontend.md) §7） |
| 协议细节 | 以 [gift-frontend-integration.md](./gift-frontend-integration.md) 为总表；本文仅补充 **SVGA 增量** |

**结论：** 未完成礼物基础能力（面板、`giftCode` 发送、卡片、播放队列骨架）的团队，应先按对接总文档补齐；已具备者可直接加 `svga` 分支并联调。

---

## 1. 素材从哪来（播放路径）

消息体**不含**动画 URL，只有快照字段：

```ts
type GiftSegment = {
  type: 'gift';
  raw: string;
  giftCode: string;
  giftVersion: string;
  giftName: string;
  thumbnailUrl: string | null;
};
```

播放时：

1. 从 segment 取 `giftCode`、`giftVersion`（不要用发送时的面板缓存代替服务端 version）。
2. 在礼物目录缓存中查找：`items.find(i => i.code === giftCode && i.version === giftVersion)`（目录来自 `GET /api/v1/gifts`，进入聊天模块或首次需要播放时拉取）。
3. 使用条目的 `animation.format` / `animation.url` / `animation.durationMs` / `animation.posterUrl`。
4. `format === 'svga'` → `SvgaGiftPlayer`；其它 format 走已有分支；**未知 format** → `posterUrl` 或礼物卡片，不抛错、不重发消息。

目录单条示例（发布 SVGA 后）：

```json
{
  "code": "rose",
  "version": "2",
  "name": "玫瑰",
  "thumbnailUrl": "https://…/thumb.png",
  "animation": {
    "format": "svga",
    "url": "https://…/animation.svga",
    "durationMs": 4000,
    "posterUrl": "https://…/poster.png"
  },
  "sendable": true
}
```

查找失败：仅用 segment 的 `thumbnailUrl` + `giftName` 展示卡片，特效不入队或立即降级。

---

## 2. 播放器接入（`svga` 分支）

1. 在统一礼物适配器上增加 `svga` 分支，保留 `png` 占位与未知 format 降级。
2. **播放器库由前端仓库选定**（需维护性、许可证、包体积、目标浏览器）；约束如下，选型说明写入 MR/CHANGELOG 即可：
   - 客户端**按需 dynamic import**，禁止 SSR 访问 `window` / `document`。
   - 封装 `SvgaGiftPlayer`，接口与现网一致：`load` / `play` / `stop` / `dispose`，以及 `onComplete` / `onError`。
3. **单次播放、默认无声**；确认库若带音轨须强制静音。
4. 比例：在当前**会话可视区**内完整展示，透明背景，尊重安全区。
5. **结束时机**：以播放器完成事件为主；`durationMs` 仅作超时兜底（见 §3 参数），不强制循环。
6. 加载/解析/播放失败 → `posterUrl` 或卡片高亮，**不**触发消息重发。

`.svga` 通过 `animation.url` **GET** 拉取；跨域失败属播放降级，与发送无关。

---

## 3. 播放队列（与总文档一致，SVGA 无例外）

规则与 [gift-frontend-integration.md](./gift-frontend-integration.md) §4 相同，SVGA 任务与 PNG 共用同一队列：

| 规则 | 说明 |
| --- | --- |
| 自播 | 本人 `POST` 礼物 **201** 成功后入队一次 |
| 实时 | 仅**当前已打开且可见**的会话收到 `message.created` 时入队 |
| 不自动播 | 首屏 timeline、翻页、`message-sync`、切会话合并 |
| 去重 | 自动播用服务端 `message.id`；REST/Socket 乱序只播一次 |
| 手动重播 | 可走队列，可绕过「已自动播」去重 |
| 入队时机 | 拿到服务端 `message.id` 后再入队（pending 用 `clientMessageId` 只对账列表） |

建议参数（与总文档 §4.3 一致）：

| 参数 | 值 |
| --- | --- |
| 顺序 | FIFO |
| 最大待播 | 5（满则丢特效任务，保留消息） |
| 加载超时 | 8s |
| 最大播放时长 | `min(max(durationMs + 500, 3000), 15000)` |
| 自动路径重试 | 0 |

隐藏页 / 非当前会话 / `document.visibilityState !== 'visible'`：不入自动队列。

首次收到礼物时若未开过面板，也应已具备目录缓存（或当场 `GET /gifts`）再解析 `code+version`。

---

## 4. 取消与资源释放

切会话、离路由、`visibilitychange` → hidden、跳过、软删同 `message.id`、超时：

- `stop` + `dispose` 当前播放器，清待播任务。
- 取消未完成加载，或用任务 generation/id 丢弃过期回调。
- 播放前再次校验**当前会话 id**与页面可见性，避免串场。
- 清队列**不**清 `playedAutoIds`（标签页内 LRU，建议容量约 500）。
- `prefers-reduced-motion`：不播 SVGA，静态提示或仅高亮卡片。

---

## 5. 发送交互（本文件锁定）

- 面板只展示 `sendable === true`；**点选即送**（与总文档 §3.1「选中+发送」若冲突，以本文为 SVGA 专项交付默认）。
- pending 防连点；失败保留重试。
- 重试：**同一** `Idempotency-Key` + **同一** `clientMessageId` + 同一 body。
- 动画失败**不**重发消息；`409 IDEMPOTENCY_KEY_REUSED` **不**自动换新 key 重发。

发送接口：`POST /api/v1/conversations/{id}/messages`，仅 `giftCode`；详见总文档 §2.2。

---

## 6. 建议实施顺序

1. 礼物目录 `GiftCatalogStore` + `code+version` 解析（若无）。
2. 统一 `GiftEffectPlayer` 适配器 + `png` 降级（若尚无）。
3. 动态加载 SVGA 库 + `SvgaGiftPlayer`。
4. 队列接入 `svga`，跑通 mock URL / 占位 `png` 回归。
5. 与运营发布的真实 `svga` 条目 + CORS 联调真机。

无真素材时：可完成 1–4 并用本地 `.svga` 或 staging 目录 URL 自测，**不要**对外宣称「SVGA 特效已验收」。

---

## 7. 验收清单

1. 真实 SVGA（运营已发布）：透明背景、单次播放、无声、正常结束（或超时兜底）。
2. 双端收发；REST/Socket 乱序同一 `message.id` 只播一次。
3. 加载中切会话、隐藏页、跳过、消息删除后无串场、无泄漏。
4. 素材 404、CORS、解析失败、8s 加载超时 → 降级后队列继续。
5. 历史 / sync 不自动播；卡片手动重播正常。
6. iPhone Safari、Android Chrome、桌面各至少一轮；无法测的设备在报告中列出。

交付：播放器选型依据、改动清单、验证结果。素材由运营上传发布，前端**不要**自行采购。播放与收发验收以本文 + [gift-frontend-integration.md](./gift-frontend-integration.md) 为准；上传发布以 [gift-svga-upload-frontend.md](./gift-svga-upload-frontend.md) 为准。

---

## 8. 相关文档

| 文档 | 用途 |
| --- | --- |
| [gift-frontend-integration.md](./gift-frontend-integration.md) | API、segment、队列伪代码、组件拆分 |
| [gift-svga-upload-frontend.md](./gift-svga-upload-frontend.md) | 设置页上传 SVGA、发布目录 |
| [gift-backend-evaluation.md](./gift-backend-evaluation.md) | 后端行为与升版选版 |