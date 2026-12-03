import Cookies from 'js-cookie';
import { AUTH_TOKEN_KEY, USER_ROLE_CODE_COOKIE, USER_ROLES_STORAGE_KEY } from '../constants';

function getCookieOptions(expiresDays?: number) {
  const secure =
    typeof window === 'undefined' || window.location?.protocol === 'https:';
  return {
    path: '/' as const,
    secure,
    sameSite: 'Lax' as const,
    ...(expiresDays != null && { expires: expiresDays })
  };
}

export function useToken() {
  return {
    /** 仅写入 auth_token；userEmail/userName/role 由登录成功回调里按需写入以保持兼容 */
    setToken(token: string, expires: number) {
      const maxAgeDays = expires / 86400;
      Cookies.set(AUTH_TOKEN_KEY, token, getCookieOptions(maxAgeDays));
    },
    /** 写入 userEmail / userName / role 到 Cookie，供 getToken() 等使用，path 为 '/' */
    setUserMeta(
      user: { email?: string; fullName?: string; role?: string; roleCode?: string },
      expiresDays?: number
    ) {
      const exp = expiresDays ?? 30;
      const opts = getCookieOptions(exp);
      if (user.email != null) Cookies.set('userEmail', user.email, opts);
      if (user.fullName != null) Cookies.set('userName', user.fullName, opts);
      if (user.role != null) Cookies.set('role', user.role, opts);
      const roleCode = user.roleCode?.trim();
      if (roleCode) {
        Cookies.set(USER_ROLE_CODE_COOKIE, roleCode, opts);
        if (typeof window !== 'undefined') {
          localStorage.setItem(USER_ROLES_STORAGE_KEY, roleCode);
        }
      }
    },
    getToken() {
      return {
        token: Cookies.get(AUTH_TOKEN_KEY),
        userEmail: Cookies.get('userEmail'),
        userName: Cookies.get('userName'),
        role: Cookies.get('role')
      };
    },
    removeToken() {
      Cookies.remove(AUTH_TOKEN_KEY, { path: '/' });
      Cookies.remove('userEmail', { path: '/' });
      Cookies.remove('userName', { path: '/' });
      Cookies.remove('role', { path: '/' });
      Cookies.remove(USER_ROLE_CODE_COOKIE, { path: '/' });
      if (typeof window !== 'undefined') {
        localStorage.removeItem(USER_ROLES_STORAGE_KEY);
      }
    },
    hasToken() {
      const token = Cookies.get(AUTH_TOKEN_KEY);
      if (!token) return false;

      return true;
    },
    hasRole() {
      const role = Cookies.get('role');

      if (!role) {
        return false;
      }

      return true;
    }
  };
}
