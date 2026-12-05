export const TOKEN = 'token';
export const AUTH_TOKEN_KEY = 'auth_token';
/** Dedicated JWT for `/api/v1/*` chat APIs (see chat-timeline-frontend-integration.md) */
export const CHAT_ACCESS_TOKEN_KEY = 'chat_access_token';
export const CHAT_EXPIRES_AT_KEY = 'chat_expires_at';
export const CHAT_DISPLAY_TIMEZONE_KEY = 'chat_display_timezone';
/** Cached chat profile (avatar key, name) — business login has no GET /me on chat v1 */
export const CHAT_ME_PROFILE_KEY = 'chat_me_profile';
/** When set, mobile chat tab opens this conversation instead of the list */
export const CHAT_DEFAULT_CONVERSATION_ID_KEY = 'chat_default_conversation_id';
export const AUTH_PERMISSIONS = 'auth_permissions';
export const PERMISSIONS_STORAGE_KEY = 'permissions';
export const LIMIT = 10;
export const ROLE_SUPER_ADMIN = 'SUPER';
export const ROLE_ADMIN = 'ADMIN';
export const ROLE_USER = 'USER';
export const STORE_INFO = 'store_info';
export const USER_ROLES_STORAGE_KEY = 'user_roles';
/** Business login role code cookie (SUPER / ADMIN / …), distinct from JWT `role` field */
export const USER_ROLE_CODE_COOKIE = 'roleCode';
export const USER_INFO_STORAGE_KEY = 'user_info';
/** Prefill login form after successful sign-in (not cleared on logout). */
export const LAST_LOGIN_EMAIL_KEY = 'last_login_email';
//RegEx
export const DECIMAL_GREATER_THAN_0 = /^(?!0*(\.0+)?$)\d+(\.\d+)?$/;
export const INT_GREATER_THAN_0 = /^(?!0$)([1-9]\d*)$/;
export const DECIMAL_GREATER_THAN_0_NULLABLE = /^(?:\d+|\d*\.\d+)?$/;
export const DECIMAL_GREATER_EQUAL_0_NULLABLE = /^(?:0|[1-9]\d*|\d*\.\d+)?$/; //数字或小数，包括空字符串,不能为负数
export const DECIMAL_OR_0 = /^(?:[1-9]\d*|0|\d*\.\d+)$/;
export const STRING_CONSISTS_BY_NUMERIC = /^[1-9]\d*$/; //大于0的整数数字，不能已0开头
export const NUMERIC_GREATER_OR_LESS_0 = /^-?[1-9]\d*(\.\d+)?$/; //可正可负的小数，不能等于0
