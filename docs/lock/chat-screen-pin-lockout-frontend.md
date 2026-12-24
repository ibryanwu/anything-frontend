# 锁屏 PIN 连续输错 3 次 — 前端处理说明

日期：2026-12-24  

锁屏解锁以**服务端返回**为准。前端不要自己累计「错了几次」再决定是否退出；每次 `POST /auth/screen-unlock` 失败后，先看 HTTP 状态和 `error.code`，再决定留在 Pad 还是强制退出。

相关总览：[chat-idle-screen-lock-frontend.md](./chat-idle-screen-lock-frontend.md)、[V1.3 变更](./chat-idle-screen-lock-frontend-changelog-v1.3.md)。

---

## 1. 请求

```http
POST /api/v1/auth/screen-unlock
Authorization: Bearer <CHAT_ACCESS_TOKEN>
Content-Type: application/json

{ "pin": "07" }
```

`pin` 必须是两位字符串，例如 `"07"`。

失败响应**没有** `data` 包一层，结构是：

```json
{
  "error": {
    "code": "...",
    "message": "...",
    "details": {}
  },
  "requestId": "..."
}
```

判断顺序：

1. 看 HTTP status
2. 看 `error.code`
3. 需要时再看 `error.details.forceLogout`、`error.details.remainingAttempts`

---

## 2. 三种失败，三种处理

### 2.1 第 1、2 次输错：留在锁屏页

HTTP **403**

```json
{
  "error": {
    "code": "UNLOCK_PIN_INVALID",
    "message": "Incorrect screen lock PIN",
    "details": {
      "remainingAttempts": 2
    }
  },
  "requestId": "..."
}
```

| 字段 | 含义 |
| --- | --- |
| `error.code` | `UNLOCK_PIN_INVALID` |
| `details.remainingAttempts` | 还可再试几次。第 1 次错是 `2`，第 2 次错是 `1` |

前端：

- 清空当前 PIN 输入
- 提示密码错误；可用 `remainingAttempts` 显示剩余次数
- **不要**清 token，**不要**跳登录页
- 允许继续输入

### 2.2 第 3 次输错：按返回信息强制退出

HTTP **401**

```json
{
  "error": {
    "code": "SCREEN_PIN_LOCKOUT",
    "message": "Too many incorrect screen lock PIN attempts; sign in with password",
    "details": {
      "forceLogout": true,
      "remainingAttempts": 0
    }
  },
  "requestId": "..."
}
```

同时满足下面任意一条，就按强制退出处理：

- `error.code === "SCREEN_PIN_LOCKOUT"`
- `error.details.forceLogout === true`

前端必须立刻：

1. 清除本地 `CHAT_ACCESS_TOKEN`（以及聊天登录态）
2. 断开聊天 Socket
3. 清掉会话内容、相册、锁屏 Pad 等聊天 UI 缓存
4. 跳转**主密码登录页**
5. 提示类似：「锁屏密码连续错误 3 次，请重新登录」

此时旧 token 已被服务端作废。不要再拿旧 token 调解锁、刷新或业务接口。之后必须用账号主密码重新登录，不能再靠 PIN 回到聊天。

### 2.3 漏处理第 3 次、或其它标签页：旧 token 一律退出

之后任何聊天接口（包括 `GET /auth/session`、`POST /auth/refresh`）都会返回 HTTP **401**：

```json
{
  "error": {
    "code": "SESSION_REVOKED",
    "message": "Chat session was revoked; sign in with password",
    "details": {
      "forceLogout": true
    }
  },
  "requestId": "..."
}
```

处理与 `SCREEN_PIN_LOCKOUT` 相同：清 token，去主密码登录页。

---

## 3. 建议判断代码

```ts
type ChatErrorBody = {
  error?: {
    code?: string;
    details?: {
      forceLogout?: boolean;
      remainingAttempts?: number;
    };
  };
};

function shouldForceChatLogout(status: number, body: ChatErrorBody): boolean {
  const code = body.error?.code;
  const forceLogout = body.error?.details?.forceLogout === true;

  return (
    forceLogout ||
    code === 'SCREEN_PIN_LOCKOUT' ||
    code === 'SESSION_REVOKED'
  );
}

async function handleScreenUnlockFailure(status: number, body: ChatErrorBody) {
  if (shouldForceChatLogout(status, body)) {
    clearChatAccessToken();
    disconnectChatSocket();
    clearChatUiCache();
    goToPasswordLogin({ reason: 'SCREEN_PIN_LOCKOUT' });
    return;
  }

  if (body.error?.code === 'UNLOCK_PIN_INVALID') {
    const left = body.error.details?.remainingAttempts;
    showPinError(left); // 仍停在 Pad
    return;
  }

  // 其它错误按原锁屏错误码处理，例如 UNLOCK_RATE_LIMITED
}
```

这段逻辑应同时挂在：

- 锁屏 Pad 的 `screen-unlock` 失败回调
- 全局 HTTP 拦截器：任意聊天接口返回 `SESSION_REVOKED` 或 `details.forceLogout === true`

---

## 4. WebSocket 兜底

第 3 次输错后，服务端还会推：

```json
{
  "type": "session.revoked",
  "conversationId": null,
  "session": {
    "deviceSessionId": "...",
    "status": "LOCKED",
    "reason": "pin_lockout"
  }
}
```

收到 `chat.event` 且 `type === "session.revoked"` 时，同样清 token 并去主密码登录。服务端随后会断开该 Socket。

同浏览器其它标签、该账号其它已登录设备，也会因为旧 token 失效而被踢下线。用 `BroadcastChannel` 同步退出即可。

---

## 5. 不要这样做

- 不要在前端本地数「已经错了 3 次」再退出；刷新、多标签、多设备都会数不准。以返回的 `error.code` 为准。
- 不要把第 3 次错误当成普通 `UNLOCK_PIN_INVALID`，继续留在 Pad。
- 不要在 `SCREEN_PIN_LOCKOUT` 后再调 `POST /auth/refresh` 续命。
- 不要提示「请稍后再试 PIN」。满 3 次后只能主密码重新登录。
- `UNLOCK_RATE_LIMITED`（429）仍是短时间连点，不是这次的强制退出。

---

## 6. 联调

- [ ] 第 1 次错：403 `UNLOCK_PIN_INVALID`，`remainingAttempts: 2`，仍在 Pad
- [ ] 第 2 次错：403 `UNLOCK_PIN_INVALID`，`remainingAttempts: 1`，仍在 Pad
- [ ] 第 3 次错：401 `SCREEN_PIN_LOCKOUT`，`forceLogout: true`，清 token，进主密码登录页
- [ ] 旧 token 再调 `GET /auth/session`：401 `SESSION_REVOKED`
- [ ] 主密码重新登录后可进聊天；再锁屏后正确 PIN 可解锁
