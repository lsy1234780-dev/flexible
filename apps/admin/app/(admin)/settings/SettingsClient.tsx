'use client';

import { useState } from 'react';
import type { DepartmentRow, PositionRow } from '@/actions/departments';
import type { WorkspaceInvite } from '@/actions/invites';
import EmptyState from '@/components/EmptyState';
import { TabBar } from '@/components/ui/tab-bar';
import { isSuperAdmin, type MenuAccessRule, type UserRole } from '@/lib/roles';
import AccessTab from './AccessTab';
import ModulesTab from './ModulesTab';
import OrgTab from './OrgTab';
import PeopleTab from './PeopleTab';
import type { AdminUser, RoleGroup, UserGroupMapping } from './settings.types';

interface Props {
  role: UserRole;
  users: AdminUser[];
  groups: RoleGroup[];
  userGroupMappings: UserGroupMapping[];
  menuRules: MenuAccessRule[];
  departments: DepartmentRow[];
  positions: PositionRow[];
  superAdminMinLevel: number;
  enabledModules: string[];
  invites: WorkspaceInvite[];
  joinUrl: string;
}

const TABS = [
  { key: 'people', label: '직원' },
  { key: 'org', label: '부서와 직급' },
  { key: 'access', label: '메뉴 권한' },
  { key: 'modules', label: '기능' },
] as const;

export default function SettingsClient({
  role, users, groups, userGroupMappings, menuRules, departments, positions, superAdminMinLevel, enabledModules, invites, joinUrl,
}: Props) {
  const [tab, setTab] = useState<(typeof TABS)[number]['key']>('people');

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-semibold tracking-tight text-gray-900 sm:text-2xl">설정</h1>
      {!isSuperAdmin(role, superAdminMinLevel) ? (
        <EmptyState className="rounded-2xl bg-white shadow-sm" title="설정을 바꿀 권한이 없습니다" description="회사 관리자에게 문의해 주세요." />
      ) : (
        <>
          <TabBar label="설정 종류" value={tab} onChange={setTab} tabs={TABS} />
          {/* 저장 전 변경이 탭을 옮겨도 남아 있도록 모두 그려 두고 숨긴다 */}
          <div hidden={tab !== 'people'}>
            <PeopleTab users={users} groups={groups} mappings={userGroupMappings} departments={departments} positions={positions} invites={invites} joinUrl={joinUrl} />
          </div>
          <div hidden={tab !== 'org'}>
            <OrgTab role={role} departments={departments} positions={positions} superAdminMinLevel={superAdminMinLevel} />
          </div>
          <div hidden={tab !== 'access'}>
            <AccessTab menuRules={menuRules} groups={groups} departments={departments} positions={positions} superAdminMinLevel={superAdminMinLevel} />
          </div>
          <div hidden={tab !== 'modules'}>
            <ModulesTab enabledModules={enabledModules} />
          </div>
        </>
      )}
    </div>
  );
}
