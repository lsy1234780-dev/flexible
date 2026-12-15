export interface AdminUser {
  id: string;
  email: string;
  department: string | null;
  position: string | null;
  created_at: string;
  last_sign_in_at: string | null;
}

export interface RoleGroup {
  id: string;
  name: string;
  description: string | null;
  allowed_menus: string[];
  created_at: string;
}

export interface UserGroupMapping {
  user_id: string;
  role_group_id: string;
}
