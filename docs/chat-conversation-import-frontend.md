# 会话内粘贴导入 — 前端对接说明

版本：V1.0  
日期：2026-12-02  
关联：[chat-timeline-frontend-integration.md](./chat-timeline-frontend-integration.md)（通用 Timeline / 批次 API）

---

## 1. 产品要求

### 1.1 顶部「导入」按钮

| 项 | 要求 |
|---|---|
| 位置 | **当前会话页顶部栏**（与返回、标题同一行或紧邻操作区），Timeline 主路由上直接可见 |
| 可见性 | 当前用户为本会话成员（**OWNER** / **MEMBER**）时显示 |
| 文案 | 按钮「导入」；进行中可禁用并显示「解析中…」等 |
| 交互 | 点击打开 Modal：多行 `textarea` 粘贴正文；可选「批次名称」；「开始导入」/「取消」 |
| 进度 | 创建批次（201）后可关闭弹窗，用 Toast 或顶栏状态跟进度；`COMMITTED` 后刷新 Timeline |

布局示意：

```text
[ ← 返回 ]   会话标题                    [ 导入 ]
──────────────────────────────────────────────────
  （消息 Timeline）
```

### 1.2 发言人 → 用户（运营配置，非导入弹窗）

后端在 **解析时** 按**当前 `conversationId`**，在会话成员中读取业务用户表字段 **`chatImportName`**（库字段 `users.chat_import_name`），与粘贴正文里的发言人行匹配（与解析器 `structural trim` 一致，如 ` AA` → `AA`）。

- 维护：业务 API `POST /users/update`（或其它已有用户更新接口）传入 `chatImportName`
- 成员须在本会话且 `participantId` 非空：`GET /api/v1/conversations/:id/members` 可查看 `chatImportName`、`displayName`、`email`
- **未匹配到用户则无法 confirm 入库**（`preview.canConfirm === false`）

---

## 2. API 调用序（粘贴模式）

1. 生成 UUID 作为 `Idempotency-Key`（本次用户操作复用同一 key 重试）。

```http
POST /api/v1/conversations/{conversationId}/import-batches
Authorization: Bearer <CHAT_ACCESS_TOKEN>
Idempotency-Key: <uuid>
Content-Type: application/json
```

```json
{
  "name": "可选批次名",
  "inputType": "TEXT",
  "text": " AA\n2026年11月28日 11:27\n你好\n BB\n2026年11月28日 11:36\n我也是"
}
```

2. 轮询 `GET /api/v1/import-batches/{batchId}` 直至 `status` 为 `READY_FOR_REVIEW` 或 `FAILED`（间隔 1–2s，退避）。

3. `GET /api/v1/import-batches/{batchId}/preview?limit=50`  
   - 看 `canConfirm`、`summary.unresolvedErrorCount`  
   - 发言人未配置时常见 issue：`UNMAPPED_PARTICIPANT`（文案会提示配置 `chatImportName`）、`SENDER_USER_AMBIGUOUS`、`PARTICIPANT_USER_NOT_BOUND`

4. 处理时间、排重等问题：`PATCH .../review`（`expectedRevision` 必填）。

5. 若刚在用户管理修改了 `chatImportName`：`POST .../reparse` 后重新拉 preview。

6. `POST .../import-batches/{batchId}/confirm` + 新的 `Idempotency-Key`，body `{ "expectedRevision": n }` → 202，再轮询至 `COMMITTED`。

7. 刷新 `GET .../messages` 或触发既有 `timeline.updated` / sync 逻辑。

---

## 3. 权限与 Token

- 会话内任意成员（**OWNER** / **MEMBER**）可显示导入按钮并调用 import 写接口。
- 使用 **CHAT_ACCESS_TOKEN**（`/api/v1/auth/login`），与业务 `ACCESS_TOKEN` 分离。

---

## 4. 错误与前端提示

| 场景 | 建议 UI |
|---|---|
| `preview.canConfirm === false` 且 `UNMAPPED_PARTICIPANT` | 列出 `senderAliasKey`，引导至用户管理配置 `chatImportName` 与文中发言人一致，然后 `reparse` |
| `SENDER_USER_AMBIGUOUS` | 提示两名会话成员配置了相同导入名，需运营修正 |
| `PARTICIPANT_USER_NOT_BOUND` | 提示邀请成员并确保 `participantId` 已绑定 |
| `401 TOKEN_EXPIRED` | 跳转聊天登录 |
| `403 FORBIDDEN` | 非会话成员不应出现导入按钮；若出现则提示无权限 |

---

## 5. 前端验收清单

- [ ] 会话 OWNER / MEMBER 在顶栏均可见「导入」；非成员不可见  
- [ ] 粘贴样例（见 `src/modules/chat/test/fixtures/sample-aa-bb.txt`）且两名成员 `chatImportName` 为 `AA`/`BB` 时，preview 可 confirm 并成功入库  
- [ ] 删除/留空 `chatImportName` 后 reparse，confirm 被阻断且提示明确  
- [ ] 导入提交后 Timeline 按 `sentAt` + `timelineSeq` 展示 IMPORT 消息  
- [ ] 失败时记录 `requestId`，不记录正文与 token  

---

## 6. 样例正文格式

见 `sender_time_body_v1`：一行发言人 + 一行时间 + 正文（可多行）。详细规则见 [chat-timeline-frontend-integration.md](./chat-timeline-frontend-integration.md) §5。