# 消息隐藏（软删除）— 前端对接说明

版本：V1.0  
日期：2026-12-03  
关联：[chat-timeline-frontend-integration.md](./chat-timeline-frontend-integration.md)（通用 Timeline、实时、权限）

---

## 1. 产品语义

| 项 | 说明 |
|---|---|
| 名称 | 对外文案建议「隐藏消息」或「删除消息」（本质是服务端软删除，非物理擦除） |
| 范围 | **全员不可见**：会话内所有成员的时间线、搜索、上下文跳转、置顶列表、`message-sync` 都不再包含该条 |
| 权限 | 仅会话 **OWNER** 可操作；**MEMBER** 不展示入口，调用接口返回 `403` |
| 消息类型 | **IMPORT** 与 **LIVE** 均可隐藏 |
| 关联数据 | 该条上的评论一并软删；PIN / LIKE / FAVORITE 与状态标签**清除** |
| 序号 | `timelineSeq` **不回收**（不补洞）；客户端勿用序号「回填」上一条/下一条的正文 |
| 会话计数 | 会话详情 `messageCount` 减 1；若全部为隐藏状态则 `messageCount === 0`，OWNER 可删除整个空会话 |

非 OWNER 用户无法通过读接口察觉某条曾被隐藏过（直接 `404`，无「已删除占位气泡」）。

---

## 2. API

### 2.1 隐藏消息

```http
DELETE /api/v1/conversations/{conversationId}/messages/{messageId}
Authorization: Bearer <CHAT_ACCESS_TOKEN>
```

- **不需要** `Idempotency-Key`
- 路径参数均为 UUID

成功响应（外层与其它聊天接口一致，见主文档 §1.1 信封）：

```json
{
  "data": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "deleted": true
  }
}
```

| HTTP | `code` | 场景 |
|---|---|---|
| 200 | — | 本次隐藏成功，或该消息此前已隐藏（幂等） |
| 403 | `FORBIDDEN` | 当前用户非 OWNER |
| 404 | `NOT_FOUND` | 消息不存在或不属于该会话 |
| 401 | `TOKEN_*` | 未登录或 token 无效/过期 |

网络重试：同一 `messageId` 可安全重复 `DELETE`；成功体始终 `deleted: true`。

### 2.2 读路径行为（隐藏后）

以下接口对**已隐藏**消息视同不存在（`404` 或列表中不出现）：

| 接口 | 说明 |
|---|---|
| `GET .../messages` | 时间线游标分页 |
| `GET .../timeline-days` | 按日计数减少 |
| `GET .../search` | 正文不再命中 |
| `GET .../messages/:messageId/context` | 锚点消息 → `404` |
| `GET .../pinned-messages` | 若曾置顶，隐藏后从列表消失 |
| `GET .../message-sync` | **不返回**已隐藏行（仍可按 `timelineSeq` 补洞，但跳过隐藏项） |
| 标注 / 评论写接口 | 对已隐藏消息 → `404`（`requireOwnedMessage`） |

`GET .../conversations/:id` 的 `messageCount` 会变小；列表页若展示条数，刷新会话详情或列表即可。

---

## 3. UI / 交互建议

### 3.1 入口

```text
[ 长按 / 更多菜单 ] → 「隐藏消息」  （仅 OWNER 可见）
```

| 场景 | 建议 |
|---|---|
| Timeline 消息气泡 | OWNER 在操作菜单提供「隐藏」 |
| 消息详情 / 搜索命中 | 同样仅 OWNER |
| MEMBER | 不渲染删除/隐藏项 |
| 确认 | 建议二次确认（不可对全员恢复，本期无「撤销隐藏」API） |

### 3.2 乐观更新

1. 用户确认后调用 `DELETE`。
2. 成功：从本地消息列表、搜索结果缓存、置顶缓存中 **按 `messageId` 移除**；更新本地 `messageCount - 1`（或 `GET .../conversations/:id` 刷新）。
3. 失败 `403`：提示无权限；`404`：从列表移除并 Toast「消息不存在」。

避免仅清空 `bodyRaw` 留「空白气泡」——后端不会再返回该条。

### 3.3 评论与标注

隐藏后该条 `commentCount` 与评论列表为空；若 UI 曾展开评论面板，关闭或清空。不必逐个调用「删评论」接口。

---

## 4. WebSocket 实时同步

事件通道与其它聊天事件相同：`chat.event`。

### 4.1 `message.deleted`

OWNER 隐藏成功后，会话房间内成员（含 OWNER 其它终端）会收到：

```json
{
  "eventId": "f47ac10b-58cc-4372-a567-0e02b2c3d479",
  "type": "message.deleted",
  "conversationId": "…",
  "deletedMessage": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "timelineSeq": "43"
  }
}
```

| 字段 | 用途 |
|---|---|
| `eventId` | 与 `message.created` 相同去重逻辑 |
| `deletedMessage.id` | 从本地列表 / Map 中删除的主键 |
| `deletedMessage.timelineSeq` | 诊断或日志；**不要**用来推断下一条正文 |

### 4.2 与 `message-sync` 合并（推荐）

与主文档 §12.4 一致，在已连接 Socket 时：

1. 仍先缓冲 `chat.event`。
2. 收到 `message.deleted`：从缓冲合并逻辑中**直接剔除**对应 `id`（无需拉 sync）。
3. 若客户端离线仅依赖 `message-sync`：拉取结果不会含已隐藏项；若本地仍缓存旧数据，以 `messageId` 与下一次全量/增量 Timeline 刷新对齐。

**注意**：`message-sync` 不返回「删除墓碑」；不能仅靠 `afterSeq` 递增推断删除，必须处理 `message.deleted` 或主动刷新 Timeline。

### 4.3 发起方本机

OWNER 在 `DELETE` 返回 200 后即可本地删除；若同时收到 WS `message.deleted`，按 `eventId` 去重，避免重复动画。

---

## 5. 与空会话删除的衔接

主文档：`DELETE /conversations/:id` 要求 **`messageCount === 0`**（仅统计未隐藏消息）。

流程建议：

1. OWNER 将全部需清空的记录通过「隐藏消息」处理至 `messageCount === 0`。
2. 再调用 `DELETE /conversations/:id` 删除空会话。

会话列表展示的 `messageCount` 与上述条件一致。

---

## 6. 错误与边界

| 问题 | 处理 |
|---|---|
| 隐藏后仍跳到该 `messageId` 的深链 | `context` → `404`；fallback 到会话首页并 Toast |
| 搜索高亮旧 URL | 重新搜索或去掉已失效锚点 |
| PIN 列表含该条 | 隐藏后 `pinned-messages` 无此项；本地同步移除 |
| LIVE 发送方 MEMBER 想删自己发的 | 本期不支持；仅 OWNER |
| 隐藏后 IMPORT 再次导入相同正文 | 后端去重不再匹配已隐藏指纹（可当作新内容入库） |

---

## 7. 最小接入清单

- [ ] 根据 `GET .../members` 或会话内缓存的 `role === 'OWNER'` 控制菜单显示  
- [ ] 实现 `DELETE .../messages/{messageId}` 与成功/403/404 处理  
- [ ] 时间线、搜索、置顶、上下文：按 `messageId` 移除本地项  
- [ ] 订阅 `chat.event`，处理 `type === 'message.deleted'`  
- [ ] `messageCount` / 日历条数：减一或刷新会话、days 接口  
- [ ] （可选）二次确认文案说明「所有人不可见且不可恢复」

---

## 8. 相关后端文档

- 总览与 WS 字段：[chat-timeline-frontend-integration.md](./chat-timeline-frontend-integration.md) §12.1.1、§12.3  
- 评论软删除（单条评论，作者自用）：同主文档 §8（与**消息隐藏**不同，勿混淆）