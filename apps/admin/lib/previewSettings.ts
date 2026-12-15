// PREVIEW_MODE=true 일 때 쓰는 설정 화면 예시
import dayjs from 'dayjs';
import type { DepartmentRow, PositionRow } from '@/actions/departments';
import type { WorkspaceInvite } from '@/actions/invites';
import type { MenuAccessRule } from '@/actions/menuAccess';

export const previewDepartments = (): DepartmentRow[] => (
  [['management', '경영지원'], ['sales', '영업'], ['logistics', '물류'], ['service', '고객지원']]
    .map(([id, label], i) => ({ id, label, sort_order: i + 1 })));

export const previewPositions = (): PositionRow[] => (
  [['staff', '사원', 1], ['senior', '대리', 3], ['manager', '과장', 5], ['head', '부장', 7], ['director', '이사', 9]] as const)
  .map(([id, label, level]) => ({ id, label, level }));

export const previewAdminUsers = () => (
  [['owner', 'management', 'director', 0], ['seoyeon', 'sales', 'manager', 1], ['junho', 'logistics', 'senior', 2], ['minji', 'sales', 'staff', 5], ['haneul', null, null, null]] as const)
  .map(([name, department, position, daysAgo], i) => ({
    id: `prev-user-${i}`, email: `${name}@flexible.test`, department, position,
    created_at: dayjs().subtract(200, 'day').toISOString(),
    last_sign_in_at: daysAgo === null ? null : dayjs().subtract(daysAgo, 'day').hour(9).minute(4).toISOString(),
  }));

export const previewRoleGroups = () => [
  { id: 'prev-grp-1', name: '전시회 TF', description: '12월까지', allowed_menus: ['/quotations', '/companies', '/products'], created_at: dayjs().subtract(30, 'day').toISOString() },
  { id: 'prev-grp-2', name: '재고 실사', description: null, allowed_menus: ['/inventory', '/serials', '/lots', '/warehouses'], created_at: dayjs().subtract(90, 'day').toISOString() },
];

export const previewUserRoleGroups = () => [
  { user_id: 'prev-user-1', role_group_id: 'prev-grp-1' },
  { user_id: 'prev-user-3', role_group_id: 'prev-grp-1' },
  { user_id: 'prev-user-2', role_group_id: 'prev-grp-2' },
];

export const previewMenuRules = (): MenuAccessRule[] => [
  { menu_href: '/orders', allowed_departments: ['sales', 'management'], allowed_positions: [] },
  { menu_href: '/quotations', allowed_departments: ['sales'], allowed_positions: ['senior', 'manager'] },
  { menu_href: '/serials', allowed_departments: ['logistics'], allowed_positions: [] },
];

export const previewInvites = (): WorkspaceInvite[] => [
  { id: 'prev-inv-1', code: 'K7QX-92MD', expires_at: dayjs().add(5, 'day').toISOString(), max_uses: null, used_count: 2, revoked_at: null, created_at: dayjs().subtract(2, 'day').toISOString() },
  { id: 'prev-inv-2', code: 'P3TA-58WN', expires_at: dayjs().subtract(20, 'day').toISOString(), max_uses: null, used_count: 4, revoked_at: null, created_at: dayjs().subtract(50, 'day').toISOString() },
];
