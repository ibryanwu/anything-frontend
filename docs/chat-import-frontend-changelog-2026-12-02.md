# 聊天导入 — 前端变更说明

**日期：2026-12-02**

关联：

- [chat-conversation-import-frontend.md](./chat-conversation-import-frontend.md)
- [chat-timeline-frontend-integration.md](./chat-timeline-frontend-integration.md)

---

## 摘要

1. 修复重复导入后轮询 `/import-batches/undefined`（创建响应缺少稳定 `id`）。
2. 整批正文重复改为 **异步跳过**（`202` + 轮询），结果落库。
3. 批次详情增加 `result`：成功数 / 失败数 / 重复跳过明细。

---

## 1. 必须改：批次 ID

创建与轮询请统一使用：

- `data.id`，或
- `data.batchId`（与 `id` 同值）

**不要**再依赖历史上可能出现的 `existingBatchId` 作为唯一轮询 id（虽仍会返回，但新流程有独立新批次 `id`）。

此前若读错字段，会出现：

`GET /api/v1/import-batches/undefined` → `400 VALIDATION_FAILED`

---

## 2. 整批重复导入（同会话、同正文 SHA、未传 `forceReimport`）

### 旧行为

- 同步 `200`
- body 仅有 `reusedExistingBatch` + `existingBatchId`（无 `id`）→ 前端易轮询 `undefined`

### 新行为（2026-12-02）

| 项 | 说明 |
|---|---|
| HTTP | **`202 Accepted`**（异步） |
| `data.id` / `data.batchId` | **新批次 id**，用于轮询 |
| `data.status` | 先为 `COMMITTING`（`progress.stage` 可能为 `QUEUED_FOR_REUSE_SKIP`） |
| `data.reusedExistingBatch` | `true` |
| `data.existingBatchId` | 被复用的历史已提交批次（参考用） |
| `data.pollUrl` | `/api/v1/import-batches/{id}` |

前端动作：

1. 创建后立刻用返回的 `id` 轮询 `GET /api/v1/import-batches/{id}`
2. 等到 `status === 'COMMITTED'`（或 `FAILED`）
3. 读 `data.result` 展示导入结果；**不要**再解析入库、不要再走 preview/confirm（本路径已跳过）

强制重新导入：body 带 `"forceReimport": true`（走正常解析流程）。

---

## 3. 导入结果 `data.result`（落库 `chat_import_logs`）

在批次 `COMMITTING` / `COMMITTED` / `FAILED` 时，详情可能带：

```json
{
  "result": {
    "successCount": 0,
    "failureCount": 0,
    "skippedDuplicateCount": 2,
    "skippedDuplicates": [
      {
        "candidateId": "<uuid>",
        "sourceSeq": 1,
        "sourceLineStart": 1,
        "sourceLineEnd": 3,
        "senderNameRaw": "AA",
        "bodyRaw": "你好",
        "existingMessageId": "<uuid>",
        "matchType": "EXACT"
      }
    ],
    "reusedExistingBatch": true,
    "logStatus": "SUCCEEDED",
    "logId": "<uuid>"
  }
}
```

| 字段 | 含义 |
|---|---|
| `successCount` | 新写入 Timeline 的消息数 |
| `failureCount` | 失败条数（终端失败多为 `1`） |
| `skippedDuplicateCount` | 重复跳过条数 |
| `skippedDuplicates` | 跳过明细 |
| `reusedExistingBatch` | 是否整批复用跳过 |
| `logStatus` | `PENDING` → `SUCCEEDED` / `FAILED` |
| `logId` | 导入日志 id |

展示建议：

- `logStatus === 'PENDING'`：显示「处理中…」
- `SUCCEEDED`：Toast「成功 x，跳过重复 y」；可选展开 `skippedDuplicates`
- `FAILED`：提示失败，并保留 `requestId` / `publicErrorCode`

正常 `confirm` 提交成功后，轮询到 `COMMITTED` 时同样会有 `result`（精确指纹重复会进 `skippedDuplicates`，不新建消息）。

---

## 4. 粘贴导入推荐时序（更新）

```text
POST /conversations/{id}/import-batches   # Idempotency-Key
        │
        ├─ 新内容 → 202，status 进入解析
        │     轮询 → READY_FOR_REVIEW → preview → confirm → 轮询 COMMITTED
        │     读 result（成功/跳过）
        │
        └─ 整批重复 → 202，status=COMMITTING，reusedExistingBatch=true
              轮询 → COMMITTED
              读 result（successCount 多为 0，skippedDuplicate* 有值）
```

---

## 5. 前端验收清单（本次）

- [ ] 创建响应始终用 `data.id` / `data.batchId` 轮询，不再出现 `/import-batches/undefined`
- [ ] 同一段正文二次导入：收到 `202`，轮询至 `COMMITTED`，`result.reusedExistingBatch === true`
- [ ] UI 能展示 `successCount` / `failureCount` / `skippedDuplicateCount`（及可选明细）
- [ ] `forceReimport: true` 仍走解析 + preview + confirm
- [ ] 失败时记录 `requestId`，不记录正文与 token
