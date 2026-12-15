'use client';

// 내 경비. 돈 받을 사람이 자기 상태를 본다 = 미지급 방치를 막는 가장 강력한 감시자 (HR.md §5.6).

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { type ColumnDef } from '@tanstack/react-table';
import dayjs from 'dayjs';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/ui/data-table';
import HeroCounts from '@/components/HeroCounts';
import HeroPanel from '@/components/HeroPanel';
import Panel from '@/components/Panel';
import type { ExpenseClaim } from '@/actions/expenses';
import { formatMoney } from '@/lib/money';
import CreateClaimDialog from './CreateClaimDialog';
import ExpenseBadge from './ExpenseBadge';
import { EXPENSE_GROUPS, getConfirmDaysLeft, getExpenseState, type ExpenseGroup } from './expenseStatus';
import ReceiptActions from './ReceiptActions';

interface Props {
  claims: ExpenseClaim[];
  awaiting: ExpenseClaim[];
}

const kindLabel = (claim: ExpenseClaim) => (claim.claim_kind === 'corporate_card' ? '법인카드' : '개인 경비');
const sumOf = (claims: ExpenseClaim[]) => claims.reduce((sum, c) => sum + Number(c.total_amount), 0);

const columns: ColumnDef<ExpenseClaim, unknown>[] = [
  { accessorKey: 'title', header: '제목', cell: ({ row }) => <span className="font-medium text-gray-900">{row.original.title}</span> },
  { accessorKey: 'claim_kind', header: '구분', cell: ({ row }) => <span className="text-gray-600">{kindLabel(row.original)}</span> },
  { accessorKey: 'created_at', header: '작성일', cell: ({ row }) => <span className="text-gray-600 tabular-nums">{dayjs(row.original.created_at).format('YYYY.MM.DD')}</span> },
  { id: 'state', header: '상태', enableSorting: false, cell: ({ row }) => <ExpenseBadge claim={row.original} /> },
  {
    id: 'amount',
    accessorFn: (c) => Number(c.total_amount),
    header: () => <span className="block w-full text-right">금액</span>,
    cell: ({ row }) => <div className="text-right font-medium text-gray-900 tabular-nums">{formatMoney(Number(row.original.total_amount))}</div>,
  },
];

export default function ExpensesClient({ claims, awaiting }: Props) {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [group, setGroup] = useState<ExpenseGroup | null>(null);

  const groupOf = (claim: ExpenseClaim) => getExpenseState(claim).group;
  const visible = group ? claims.filter((c) => groupOf(c) === group) : claims;

  // 돌려받을 돈: 결재 중이거나 승인됐지만 아직 입금되지 않은 개인 경비
  const owed = claims.filter((c) => c.claim_kind === 'reimbursement' && ['pending', 'unpaid'].includes(groupOf(c)));
  const pendingSum = sumOf(owed.filter((c) => c.status === 'pending'));

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight text-gray-900 sm:text-2xl">내 경비</h1>
        <Button className="h-11 sm:h-9" onClick={() => setCreating(true)}><Plus size={16} /> 새 경비</Button>
      </div>

      <HeroPanel
        label="돌려받을 돈"
        headline={formatMoney(sumOf(owed))}
        note={pendingSum > 0 ? `이 중 ${formatMoney(pendingSum)}은 아직 결재 중입니다` : owed.length > 0 ? '모두 승인됐고 입금만 남았습니다' : '기다리는 경비가 없습니다'}
      >
        <HeroCounts
          label="경비 상태"
          value={group}
          onSelect={(next) => setGroup(next === group ? null : next)}
          items={EXPENSE_GROUPS.map((g) => ({ ...g, count: claims.filter((c) => groupOf(c) === g.key).length }))}
        />
      </HeroPanel>

      {awaiting.length > 0 && (
        <Panel title="입금을 확인해 주세요" caption={`${awaiting.length}건`}>
          <ul className="divide-y divide-gray-100">
            {awaiting.map((c) => {
              const daysLeft = getConfirmDaysLeft(c);
              return (
                <li key={c.id} className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="font-medium text-gray-900">{c.title} <span className="tabular-nums">{formatMoney(Number(c.total_amount))}</span></p>
                    <p className="mt-0.5 text-[13px] break-keep text-gray-500">
                      {c.paid_at && `${dayjs(c.paid_at).format('M월 D일')}에 이체했습니다. `}
                      {daysLeft !== null && `${daysLeft}일 안에 답하지 않으면 확인 없이 마감됩니다`}
                    </p>
                  </div>
                  <ReceiptActions claimId={c.id} />
                </li>
              );
            })}
          </ul>
        </Panel>
      )}

      <Panel
        title="신청 내역"
        caption={`${visible.length}건`}
        action={group && <Button variant="ghost" size="sm" className="h-11 text-blue-700 sm:h-8" onClick={() => setGroup(null)}>전체 보기</Button>}
        flush
      >
        <DataTable
          columns={columns}
          data={visible}
          onRowClick={(c) => router.push(`/expenses/${c.id}`)}
          emptyMessage={group ? '이 상태의 경비가 없습니다' : '아직 신청한 경비가 없습니다'}
          renderCard={(c) => (
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate font-medium text-gray-900">{c.title}</p>
                <p className="mt-0.5 text-[13px] text-gray-500">{dayjs(c.created_at).format('MM.DD')}, {kindLabel(c)}</p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <span className="text-sm font-medium text-gray-900 tabular-nums">{formatMoney(Number(c.total_amount))}</span>
                <ExpenseBadge claim={c} />
              </div>
            </div>
          )}
        />
      </Panel>

      {creating && <CreateClaimDialog onClose={() => setCreating(false)} />}
    </div>
  );
}
