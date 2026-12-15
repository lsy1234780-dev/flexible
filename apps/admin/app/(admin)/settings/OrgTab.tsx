'use client';

import { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import {
  createDepartment, createPosition, deleteDepartment, deletePosition, updateDepartment, updatePosition,
  type DepartmentRow, type PositionRow,
} from '@/actions/departments';
import { updateSuperAdminMinLevel } from '@/actions/settings';
import EmptyState from '@/components/EmptyState';
import Panel from '@/components/Panel';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { confirmDialog } from '@/lib/confirmDialog';
import type { UserRole } from '@/lib/roles';
import OrgItemDialog, { type OrgItem } from './OrgItemDialog';
import { useSettingsAction } from './useSettingsAction';

interface OrgTabProps {
  role: UserRole;
  departments: DepartmentRow[];
  positions: PositionRow[];
  superAdminMinLevel: number;
}

type Kind = '부서' | '직급';

const API = {
  부서: { create: createDepartment, update: updateDepartment, remove: deleteDepartment, orderLabel: '보이는 순서' },
  직급: { create: createPosition, update: updatePosition, remove: deletePosition, orderLabel: '레벨 (높을수록 상위)' },
} as const;

/** 부서, 직급, 그리고 어느 직급부터 관리자로 볼지 정하는 탭. */
export default function OrgTab({ role, departments, positions, superAdminMinLevel }: OrgTabProps) {
  const { isPending, run } = useSettingsAction();
  const [editing, setEditing] = useState<{ kind: Kind; item: OrgItem; isNew: boolean } | null>(null);
  const [minLevel, setMinLevel] = useState(superAdminMinLevel);

  const sortedPositions = [...positions].sort((a, b) => a.level - b.level);
  const levels = [...new Map(sortedPositions.map((p) => [p.level, p])).values()];
  const masters = sortedPositions.filter((p) => p.level >= minLevel).map((p) => p.label);

  function save(item: OrgItem) {
    if (!editing) return;
    const { kind, isNew } = editing;
    run(
      () => (isNew ? API[kind].create : API[kind].update)(item.id, item.label, item.order),
      kind === '부서' ? '부서를 저장했습니다' : '직급을 저장했습니다',
      () => setEditing(null),
    );
  }

  async function remove(kind: Kind, item: OrgItem) {
    if (!await confirmDialog(`'${item.label}' ${kind}${kind === '부서' ? '를' : '을'} 삭제하시겠습니까?`)) return;
    run(() => API[kind].remove(item.id), '삭제했습니다');
  }

  async function saveMinLevel() {
    if (minLevel > (role.positionLevel ?? 0) && !await confirmDialog(
      '내 직급보다 높은 기준입니다. 그래도 저장하시겠습니까?\n저장하면 지금 계정으로는 더 이상 설정을 바꿀 수 없게 됩니다.',
      { danger: true, confirmLabel: '저장' },
    )) return;
    run(() => updateSuperAdminMinLevel(minLevel), '관리자 기준을 바꿨습니다');
  }

  const list = (kind: Kind, items: OrgItem[]) => (
    <Panel
      title={kind}
      caption={`${items.length}개`}
      action={(
        <Button variant="outline" className="h-11 sm:h-8" onClick={() => setEditing({ kind, isNew: true, item: { id: '', label: '', order: items.length + 1 } })}>
          <Plus size={15} /> {kind} 추가
        </Button>
      )}
    >
      {items.length === 0 && <EmptyState title={`등록된 ${kind}${kind === '부서' ? '가' : '이'} 없습니다`} />}
      <ul className="divide-y divide-gray-100">
        {items.map((item) => (
          <li key={item.id} className="flex min-h-12 items-center gap-2">
            <span className="text-sm font-medium text-gray-900">{item.label}</span>
            <span className="truncate text-[13px] text-gray-500">{kind === '직급' ? `레벨 ${item.order}` : item.id}</span>
            {kind === '직급' && item.order >= superAdminMinLevel && <Badge>관리자</Badge>}
            <span className="ml-auto flex flex-shrink-0">
              <button type="button" aria-label={`${item.label} 수정`} onClick={() => setEditing({ kind, item, isNew: false })} className="flex h-11 w-11 items-center justify-center rounded-md text-gray-500 hover:bg-[#f5f7fb] hover:text-gray-900 sm:h-8 sm:w-8">
                <Pencil size={15} />
              </button>
              <button type="button" aria-label={`${item.label} 삭제`} disabled={isPending} onClick={() => remove(kind, item)} className="flex h-11 w-11 items-center justify-center rounded-md text-gray-500 hover:bg-red-50 hover:text-red-700 disabled:opacity-60 sm:h-8 sm:w-8">
                <Trash2 size={15} />
              </button>
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );

  return (
    <div className="space-y-5">
      <div className="grid items-start gap-5 md:grid-cols-2">
        {list('부서', departments.map((d) => ({ id: d.id, label: d.label, order: d.sort_order })))}
        {list('직급', sortedPositions.map((p) => ({ id: p.id, label: p.label, order: p.level })))}
      </div>

      <Panel title="관리자 기준">
        <p className="text-sm break-keep text-gray-600">이 직급부터는 모든 메뉴를 볼 수 있고, 이 설정 화면도 바꿀 수 있습니다.</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <select aria-label="관리자가 되는 가장 낮은 직급" value={minLevel} onChange={(e) => setMinLevel(Number(e.target.value))} className="h-11 w-full rounded-md border border-input bg-white px-3 text-sm sm:h-9 sm:w-56">
            {!levels.some((p) => p.level === minLevel) && <option value={minLevel}>레벨 {minLevel} 이상</option>}
            {levels.map((p) => <option key={p.level} value={p.level}>{p.label} (레벨 {p.level}) 이상</option>)}
          </select>
          <Button className="h-11 sm:h-9" onClick={saveMinLevel} disabled={isPending || minLevel === superAdminMinLevel}>저장</Button>
          <span className="text-[13px] text-gray-500">{masters.length > 0 ? `해당 직급: ${masters.join(', ')}` : '해당하는 직급이 없습니다'}</span>
        </div>
      </Panel>

      {editing && (
        <OrgItemDialog
          kind={editing.kind}
          orderLabel={API[editing.kind].orderLabel}
          initial={editing.item}
          isNew={editing.isNew}
          pending={isPending}
          onSave={save}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
