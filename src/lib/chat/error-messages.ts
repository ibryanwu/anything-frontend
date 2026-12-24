type ErrorDict = Record<string, string>

const FALLBACK: Record<string, string> = {
  VALIDATION_FAILED: '请检查填写内容',
  REVISION_CONFLICT: '内容已更新，请刷新后重试',
  IDEMPOTENCY_KEY_REUSED: '请勿重复提交',
  TOKEN_EXPIRED: '登录已过期，请重新登录',
  TOKEN_MISSING: '请先登录',
  TOKEN_INVALID: '登录无效，请重新登录',
  CHAT_UNAVAILABLE: '聊天功能暂不可用',
  PIN_LIMIT_EXCEEDED: '置顶数量已达上限',
  COMMENT_LIMIT_EXCEEDED: '评论数量已达上限',
  UNMAPPED_PARTICIPANT: '请先绑定会话参与者后再发送',
  SENDER_USER_AMBIGUOUS: '多名成员配置了相同导入名',
  PARTICIPANT_USER_NOT_BOUND: '成员尚未绑定参与者',
  FORBIDDEN: '无权限执行此操作',
  NOT_FOUND: '消息不存在',
  EMPTY_BODY: '消息内容不能为空',
  SESSION_LOCKED: '屏锁已开启，请输入 PIN 解锁',
  UNLOCK_PIN_INVALID: 'PIN 错误',
  UNLOCK_RATE_LIMITED: '尝试次数过多，请稍后再试',
  SCREEN_PIN_LOCKOUT: '锁屏密码连续错误 3 次，请重新登录',
  SESSION_REVOKED: '聊天会话已失效，请重新登录',
  INVALID_PIN_FORMAT: '请输入 2 位数字',
  SCREEN_PIN_NOT_CONFIGURED: '请先设置屏锁 PIN',
  SCREEN_LOCK_UNAVAILABLE: '屏锁功能暂时不可用',
  INVALID_CREDENTIALS: '密码错误',
  UNKNOWN: '操作失败，请稍后重试'
}

export function chatErrorMessage(code: string, dictionary?: ErrorDict): string {
  if (dictionary && code in dictionary) {
    return dictionary[code as keyof ErrorDict]
  }
  
return FALLBACK[code] ?? code
}