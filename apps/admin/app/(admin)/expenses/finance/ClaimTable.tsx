'use client';

import { useRouter } from 'next/navigation';
import { type ColumnDef, type RowSelectionState } from '@tanstack/react-table';
import dayjs from 'dayjs';
import { DataTable, selectColumn } from '@/components/ui/data-table';
import { Checkbox } from '@/components/ui/checkbox';
import type { ExpenseClaim } from '@/actions/expenses';
import { formatMoney } from '@/lib/money';
import ExpenseBadge from '../ExpenseBadge';

interface Props {
  claims: ExpenseClaim[];
  emptyMessage: string;
  /** 지급이 끝난 목록이면 이체일과 수령 상태를 같이 보여준다 */
  showPayment?: boolean;
  selection?: RowSelectionState;
  onSelectionChange?: (selection: RowSelectionState) => void;
}

const nameCell: ColumnDef<ExpenseClaim, unknown>[] = [
  { accessorKey: 'user_name', header: '신청자', cell: ({ row }) => <span className="font-medium text-gray-900">{row.original.user_name ?? '-'}</span> },
  { accessorKey: 'title', header: '제목', cell: ({ row }) => <span className="text-gray-700">{row.original.title}</span> },
  { accessorKey: 'created_at', header: '신청일', cell: ({ row }) => <span className="text-gray-600 tabular-nums">{dayjs(row.original.created_at).format('YYYY.MM.DD')}</span> },
];

const paymentCells: ColumnDef<ExpenseClaim, unknown>[] = [
  { accessorKey: 'paid_at', header: '이체일', cell: ({ row }) => <span className="text-gray-600 tabular-nums">{row.original.paid_at ? dayjs(row.original.paid_at).format('YYYY.MM.DD') : '-'}</span> },
  { id: 'state', header: '수령 확인', enableSorting: false, cell: ({ row }) => <ExpenseBadge claim={row.original} /> },
];

const amountCell: ColumnDef<ExpenseClaim, unknown> = {
  id: 'amount',
  accessorFn: (c) => Number(c.total_amount),
  header: () => <span className="block w-full text-right">금액</span>,
  cell: ({ row }) => <div className="text-right font-medium text-gray-900 tabular-nums">{formatMoney(Number(row.original.total_amount))}</div>,
};

const plainColumns = [...nameCell, amountCell];
const paidColumns = [...nameCell, ...paymentCells, amountCell];
const selectColumns = [selectColumn<ExpenseClaim>(), ...plainColumns];

/** 정산 화면의 경비 목록. 누르면 경비 상세로 간다. */
export default function ClaimTable({ claims, emptyMessage, showPayment = false, selection, onSelectionChange }: Props) {
  const router = useRouter();
  return (
    <DataTable
      columns={onSelectionChange ? selectColumns : showPayment ? paidColumns : plainColumns}
      data={claims}
      rowSelection={selection}
      onRowSelectionChange={onSelectionChange}
      onRowClick={(c) => router.push(`/expenses/${c.id}`)}
      emptyMessage={emptyMessage}
      renderCard={(c) => (
        <div className="flex items-center gap-1">
          {onSelectionChange && (
            <label className="-ml-3 flex h-11 w-11 shrink-0 items-center justify-center" onClick={(e) => e.stopPropagation()}>
              <Checkbox aria-label={`${c.user_name ?? ''} ${c.title} 선택`} checked={!!selection?.[c.id]} onCheckedChange={(v) => onSelectionChange({ ...selection, [c.id]: !!v })} />
            </label>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium text-gray-900">{c.title}</p>
            <p className="mt-0.5 text-[13px] text-gray-500">{c.user_name ?? '-'}, {c.paid_at ? `${dayjs(c.paid_at).format('MM.DD')} 이체` : `${dayjs(c.created_at).format('MM.DD')} 신청`}</p>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1">
            <span className="text-sm font-medium text-gray-900 tabular-nums">{formatMoney(Number(c.total_amount))}</span>
            {showPayment && <ExpenseBadge claim={c} />}
          </div>
        </div>
      )}
    />
  );
}
