# 聊天空闲锁屏 — 前端变更对接（V1.3）

版本：V1.3  
日期：2026-12-24  

本文只写相对 V1.2 的变化。完整协议见 [chat-idle-screen-lock-frontend.md](./chat-idle-screen-lock-frontend.md)。  
第 3 次输错后如何看返回并退出，见 **[chat-screen-pin-lockout-frontend.md](./chat-screen-pin-lockout-frontend.md)**。

## 1. 变更

| 项 | V1.2 | V1.3 |
| --- | --- | --- |
| PIN 连续错误 | 满 5 次进入冷却，仍可留在锁屏页 | **满 3 次作废聊天 token，强制下线** |
| 下线后入口 | 仍可用 PIN 解锁（冷却结束后） | **必须用主密码重新登录** 才能再进聊天 |
| 错误码 | `UNLOCK_PIN_INVALID` / `UNLOCK_RATE_LIMITED` | 新增 `SCREEN_PIN_LOCKOUT`、`SESSION_REVOKED` |

接口路径与 `screenLock` 字段不变。空闲期限仍以 `idleSeconds` 为准。

## 2. 前端需要做的

`POST /auth/screen-unlock`：

- 第 1、2 次错误：`403 UNLOCK_PIN_INVALID`，`details.remainingAttempts` 为剩余次数。Pad 内提示 PIN 错误，可继续输入。
- 第 3 次错误：`401 SCREEN_PIN_LOCKOUT`，`details.forceLogout === true`。
  1. 立刻清除本地 `CHAT_ACCESS_TOKEN`
  2. 断开 Socket
  3. 清聊天缓存与锁屏 Pad
  4. 跳转主密码登录页
- 之后若仍带着旧 token 调任何聊天接口：`401 SESSION_REVOKED`，同样清 token 并去登录。
- WS 收到 `session.revoked`：同样强制下线。服务端随后会断开该设备 Socket。

同浏览器其它标签、以及该账号其它已登录设备，旧 token 也会失效，需重新登录。

主密码登录成功后会发新 token，PIN 错误计数清零。

不要再做「PIN 冷却倒计时后再试」作为满 3 次后的主路径。`UNLOCK_RATE_LIMITED` 仍可能出现在短时间连点解锁时。

## 3. 联调检查

- [ ] 连续输错 2 次 PIN：仍停在 Pad，`remainingAttempts` 分别为 2、1
- [ ] 第 3 次错误：本地 token 被清掉，进入主密码登录页
- [ ] 旧 token 再调 `GET /auth/session` → `401 SESSION_REVOKED`
- [ ] 重新输入主密码登录后可进聊天；锁屏后再用正确 PIN 可解锁
- [ ] 第 3 次错误后，同账号其它已打开的聊天页也会被踢回登录
