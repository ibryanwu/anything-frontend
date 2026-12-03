export type PermissionsData = {
  pages?: string[];
  apis?: string[];
} | null;

type StoreInfo = {
  blockedFeature?: string[] | string;
};

const normalizeBlockedFeature = (blockedFeature?: string[] | string): string[] => {
  if (!blockedFeature) {
    return [];
  }

  if (Array.isArray(blockedFeature)) {
    return blockedFeature;
  }

  return blockedFeature
    .split(',')
    .map(item => item.trim())
    .filter(Boolean);
};

const normalizePermissionSlug = (permission: string) => permission.replace(/^page\./, '');

export const hasPagePermission = (
  permission: string,
  permissions: PermissionsData,
  storeInfo?: StoreInfo | null
): boolean => {
  const pagePermissions = Array.isArray(permissions?.pages) ? permissions?.pages : null;

  if (pagePermissions && pagePermissions.length > 0) {
    return pagePermissions.includes(permission);
  }

  const blockedFeature = normalizeBlockedFeature(storeInfo?.blockedFeature);

  if (blockedFeature.length > 0) {
    const slug = normalizePermissionSlug(permission);
    return !blockedFeature.includes(slug);
  }

  const hasExplicitEmptyPermissions =
    permissions !== null && (Array.isArray(permissions?.pages) || Array.isArray(permissions?.apis));

  if (hasExplicitEmptyPermissions) {
    return false;
  }

  return true;
};

export const hasApiPermission = (permission: string, permissions: PermissionsData): boolean => {
  const apiPermissions = Array.isArray(permissions?.apis) ? permissions?.apis : null;

  if (apiPermissions && apiPermissions.length > 0) {
    return apiPermissions.includes(permission);
  }

  const hasExplicitEmptyPermissions =
    permissions !== null && (Array.isArray(permissions?.pages) || Array.isArray(permissions?.apis));

  if (hasExplicitEmptyPermissions) {
    return false;
  }

  return true;
};
