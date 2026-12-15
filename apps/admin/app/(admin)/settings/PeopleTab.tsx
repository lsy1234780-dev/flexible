'use client';

import dayjs from 'dayjs';
import { X } from 'lucide-react';
import { updateUserRole } from '@/actions/auth';
import type { DepartmentRow, PositionRow } from '@/actions/departments';
import type { WorkspaceInvite } from '@/actions/invites';
import { assignRoleGroup, removeRoleGroup } from '@/actions/roleGroups';
import ChatAvatar from '@/components/chat/ChatAvatar';
import EmptyState from '@/components/EmptyState';
import InviteCodesCard from '@/components/InviteCodesCard';
import Panel from '@/components/Panel';
import type { AdminUser, RoleGroup, UserGroupMapping } from './settings.types';
import { useSettingsAction } from './useSettingsAction';

interface PeopleTabProps {
  users: AdminUser[];
  groups: RoleGroup[];
  mappings: UserGroupMapping[];
  departments: DepartmentRow[];
  positions: PositionRow[];
  invites: WorkspaceInvite[];
  joinUrl: string;
}

const SELECT = 'h-11 w-full min-w-0 rounded-md border border-input bg-white px-2.5 text-sm disabled:opacity-60 sm:h-9';

/** 직원별 부서, 직급, 추가 권한 그룹과 초대코드. */
export default function PeopleTab({ users, groups, mappings, departments, positions, invites, joinUrl }: PeopleTabProps) {
  const { isPending, run } = useSettingsAction();

  function changeRole(user: AdminUser, next: { department?: string; position?: string }) {
    run(
      () => updateUserRole(user.id, next.department ?? user.department ?? 'management', next.position ?? user.position ?? 'staff'),
      '역할을 바꿨습니다',
    );
  }

  return (
    <div className="space-y-5">
      <Panel title="직원" caption={`${users.length}명, 바꾸면 바로 저장됩니다`}>
        {users.length === 0 && <EmptyState title="아직 합류한 직원이 없습니다" description="아래에서 초대코드를 발급해 직원에게 보내 주세요." />}
        <ul className="divide-y divide-gray-100">
          {users.map((u) => {
            const assignedIds = mappings.filter((m) => m.user_id === u.id).map((m) => m.role_group_id);
            const assigned = groups.filter((g) => assignedIds.includes(g.id));
            const available = groups.filter((g) => !assignedIds.includes(g.id));
            return (
              <li key={u.id} className="grid items-center gap-x-4 gap-y-3 py-3.5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1.3fr)]">
                <div className="flex min-w-0 items-center gap-3">
                  <ChatAvatar name={u.email.toUpperCase()} />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-gray-900">{u.email}</p>
                    <p className="text-[13px] text-gray-500">
                      {u.last_sign_in_at ? `${dayjs(u.last_sign_in_at).format('MM.DD HH:mm')} 로그인` : '아직 로그인하지 않음'}
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select aria-label={`${u.email} 부서`} value={u.department ?? 'management'} disabled={isPending} onChange={(e) => changeRole(u, { department: e.target.value })} className={SELECT}>
                    {!departments.some((d) => d.id === (u.department ?? 'management')) && <option value={u.department ?? 'management'}>부서 미지정</option>}
                    {departments.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
                  </select>
                  <select aria-label={`${u.email} 직급`} value={u.position ?? 'staff'} disabled={isPending} onChange={(e) => changeRole(u, { position: e.target.value })} className={SELECT}>
                    {!positions.some((p) => p.id === (u.position ?? 'staff')) && <option value={u.position ?? 'staff'}>직급 미지정</option>}
                    {positions.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
                  </select>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {assigned.map((g) => (
                    <span key={g.id} className="inline-flex max-w-full items-center rounded-md bg-[#eaf0fb] pl-2.5 text-[13px] font-medium text-[#17305f]">
                      <span className="truncate">{g.name}</span>
                      <button
                        type="button"
                        aria-label={`${u.email}에게서 ${g.name} 그룹 빼기`}
                        disabled={isPending}
                        onClick={() => run(() => removeRoleGroup(u.id, g.id), '그룹에서 뺐습니다')}
                        className="flex h-11 w-11 items-center justify-center rounded-md hover:bg-[#d6e1f6] disabled:opacity-60 sm:h-7 sm:w-7"
                      >
                        <X size={13} />
                      </button>
                    </span>
                  ))}
                  {available.length > 0 && (
                    <select
                      aria-label={`${u.email}에게 그룹 추가`}
                      value=""
                      disabled={isPending}
                      onChange={(e) => run(() => assignRoleGroup(u.id, e.target.value), '그룹에 넣었습니다')}
                      className="h-11 rounded-md bg-transparent px-1.5 text-[13px] text-gray-600 hover:bg-[#f5f7fb] hover:text-gray-900 disabled:opacity-60 sm:h-7"
                    >
                      <option value="" disabled>+ 권한 그룹</option>
                      {available.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                    </select>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </Panel>
      <InviteCodesCard invites={invites} joinUrl={joinUrl} />
    </div>
  );
}
