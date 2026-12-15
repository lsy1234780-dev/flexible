'use client';

import { useState } from 'react';
import { ChevronDown, Plus, Trash2 } from 'lucide-react';
import type { DepartmentRow, PositionRow } from '@/actions/departments';
import { saveMenuAccessRules } from '@/actions/menuAccess';
import { createRoleGroup, deleteRoleGroup, updateRoleGroup } from '@/actions/roleGroups';
import EmptyState from '@/components/EmptyState';
import Panel from '@/components/Panel';
import UnsavedBar from '@/components/UnsavedBar';
import { Button } from '@/components/ui/button';
import { confirmDialog } from '@/lib/confirmDialog';
import { ALL_MENUS, type MenuAccessRule } from '@/lib/roles';
import { cn } from '@/lib/utils';
import GroupDialog from './GroupDialog';
import type { RoleGroup } from './settings.types';
import ToggleChip from './ToggleChip';
import { useSettingsAction } from './useSettingsAction';

interface AccessTabProps {
  menuRules: MenuAccessRule[];
  groups: RoleGroup[];
  departments: DepartmentRow[];
  positions: PositionRow[];
  superAdminMinLevel: number;
}

const MENU_GROUPS: { title: string; menus: string[] }[] = [
  { title: '상품', menus: ['/products', '/categories', '/inventory', '/lots'] },
  { title: '영업', menus: ['/companies', '/receiving', '/orders', '/quotations'] },
  { title: '고객과 물류', menus: ['/as', '/serials'] },
];

const menuLabel = (href: string) => ALL_MENUS.find((m) => m.href === href)?.label ?? href;

type RuleKey = 'allowed_departments' | 'allowed_positions';

/** 메뉴마다 볼 수 있는 부서와 직급, 그리고 예외로 메뉴를 열어 주는 그룹. */
export default function AccessTab({ menuRules, groups, departments, positions, superAdminMinLevel }: AccessTabProps) {
  const { isPending, run } = useSettingsAction();
  const [rules, setRules] = useState<MenuAccessRule[]>(menuRules);
  const [dirty, setDirty] = useState(false);
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [groupDialog, setGroupDialog] = useState<{ group: RoleGroup | null } | null>(null);

  // 관리자 직급은 항상 전부 볼 수 있으므로 고르는 대상에서 뺀다
  const pickable = positions.filter((p) => p.level < superAdminMinLevel);
  const ruleOf = (href: string): MenuAccessRule =>
    rules.find((r) => r.menu_href === href) ?? { menu_href: href, allowed_departments: [], allowed_positions: [] };

  function toggle(href: string, key: RuleKey, id: string) {
    const rule = ruleOf(href);
    const next = { ...rule, [key]: rule[key].includes(id) ? rule[key].filter((v) => v !== id) : [...rule[key], id] };
    setRules((prev) => (prev.some((r) => r.menu_href === href) ? prev.map((r) => (r.menu_href === href ? next : r)) : [...prev, next]));
    setDirty(true);
  }

  function summary(rule: MenuAccessRule): string | null {
    const depts = departments.filter((d) => rule.allowed_departments.includes(d.id)).map((d) => d.label);
    const poss = positions.filter((p) => rule.allowed_positions.includes(p.id)).map((p) => p.label);
    if (depts.length === 0 && poss.length === 0) return null;
    return `${depts.length > 0 ? depts.join(', ') : '모든 부서'}의 ${poss.length > 0 ? poss.join(', ') : '모든 직급'}`;
  }

  function saveGroup(name: string, description: string, menus: string[]) {
    const group = groupDialog?.group;
    run(
      () => (group ? updateRoleGroup(group.id, name, description, menus) : createRoleGroup(name, description, menus)),
      '권한 그룹을 저장했습니다',
      () => setGroupDialog(null),
    );
  }

  async function removeGroup(group: RoleGroup) {
    if (!await confirmDialog(`'${group.name}' 그룹을 삭제하시겠습니까?\n이 그룹에 있던 직원의 추가 권한도 함께 사라집니다.`)) return;
    run(() => deleteRoleGroup(group.id), '그룹을 삭제했습니다');
  }

  const chips = (href: string, title: string, key: RuleKey, options: { id: string; label: string }[]) => (
    <div>
      <p className="mb-1.5 text-[13px] text-gray-500">{title}</p>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <ToggleChip key={o.id} on={ruleOf(href)[key].includes(o.id)} onClick={() => toggle(href, key, o.id)}>{o.label}</ToggleChip>
        ))}
        {options.length === 0 && <span className="text-sm text-gray-500">고를 항목이 없습니다</span>}
      </div>
    </div>
  );

  return (
    <div className="space-y-5">
      <Panel title="메뉴별 접근" caption="아무것도 고르지 않으면 누구나 볼 수 있습니다">
        <div className="space-y-5">
          {MENU_GROUPS.map((g) => (
            <section key={g.title}>
              <h3 className="mb-1 text-[13px] font-medium text-gray-500">{g.title}</h3>
              <ul className="divide-y divide-gray-100 border-y border-gray-100">
                {g.menus.map((href) => {
                  const limited = summary(ruleOf(href));
                  const open = openMenu === href;
                  return (
                    <li key={href}>
                      <button type="button" aria-expanded={open} onClick={() => setOpenMenu(open ? null : href)} className="-mx-2 flex min-h-12 w-[calc(100%+1rem)] items-center gap-3 rounded-md px-2 py-2 text-left hover:bg-[#f5f7fb]">
                        <span className="w-24 flex-shrink-0 text-sm font-medium text-gray-900 sm:w-36">{menuLabel(href)}</span>
                        <span className={cn('min-w-0 flex-1 text-sm break-keep', limited ? 'text-gray-900' : 'text-gray-500')}>{limited ?? '누구나'}</span>
                        <ChevronDown size={16} className={cn('flex-shrink-0 text-gray-400 transition-transform', open && 'rotate-180')} />
                      </button>
                      {open && (
                        <div className="space-y-4 pt-1 pb-4 sm:pl-39">
                          {chips(href, '부서', 'allowed_departments', departments)}
                          {chips(href, '직급', 'allowed_positions', pickable)}
                          <p className="text-[13px] break-keep text-gray-500">부서와 직급을 둘 다 고르면 두 조건에 모두 맞는 사람만 볼 수 있습니다. 관리자는 항상 볼 수 있습니다.</p>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      </Panel>

      <Panel
        title="권한 그룹"
        caption="부서와 상관없이 메뉴를 더 열어 줍니다"
        action={<Button variant="outline" className="h-11 sm:h-8" onClick={() => setGroupDialog({ group: null })}><Plus size={15} /> 그룹 추가</Button>}
      >
        {groups.length === 0 && <EmptyState title="아직 그룹이 없습니다" description="행사 TF처럼 잠시 다른 메뉴가 필요한 사람들을 묶을 때 씁니다." />}
        <ul className="divide-y divide-gray-100">
          {groups.map((g) => (
            <li key={g.id} className="flex items-start gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-gray-900">
                  {g.name}
                  {g.description && <span className="ml-2 text-[13px] font-normal text-gray-500">{g.description}</span>}
                </p>
                <p className="mt-0.5 text-[13px] break-keep text-gray-600">{g.allowed_menus.map(menuLabel).join(', ') || '고른 메뉴 없음'}</p>
              </div>
              <Button variant="ghost" className="h-11 sm:h-8" onClick={() => setGroupDialog({ group: g })}>수정</Button>
              <button type="button" aria-label={`${g.name} 그룹 삭제`} disabled={isPending} onClick={() => removeGroup(g)} className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-md text-gray-500 hover:bg-red-50 hover:text-red-700 disabled:opacity-60 sm:h-8 sm:w-8">
                <Trash2 size={15} />
              </button>
            </li>
          ))}
        </ul>
      </Panel>

      {dirty && (
        <UnsavedBar
          message="메뉴 권한이 바뀌었습니다"
          saving={isPending}
          onSave={() => run(() => saveMenuAccessRules(rules), '메뉴 권한을 저장했습니다', () => setDirty(false))}
        />
      )}
      {groupDialog && <GroupDialog group={groupDialog.group} pending={isPending} onSave={saveGroup} onClose={() => setGroupDialog(null)} />}
    </div>
  );
}
