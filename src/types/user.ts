export interface IUser {
  id?: string;
  firstName: string;
  lastName: string;
  role: any;
  /** 更新用户角色时与 roleCode 一起提交 */
  roleId?: number;
  roleCode?: string;
  email: string;
  password: string;
  phone: string;
  vendorId: string;
  vendor: any;
  isActive?: boolean;
}
