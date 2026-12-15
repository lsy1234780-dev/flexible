'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { type ColumnDef } from '@tanstack/react-table';
import dayjs from 'dayjs';
import { ChevronDown } from 'lucide-react';
import { DataTable } from '@/components/ui/data-table';
import EmptyState from '@/components/EmptyState';
import Panel from '@/components/Panel';
import type { MonthlyRow, TransactionRow } from '@/actions/profitLoss';
import { formatMoney } from '@/lib/money';
import { cn } from '@/lib/utils';
import MarginRate from './MarginRate';
import Profit from './Profit';

interface Props {
  monthly: MonthlyRow[];
  transactions: Record<string, TransactionRow[]>;
}

type Transaction = TransactionRow & { id: string };

const right = (text: string) => function RightHeader() { return <span className="block w-full text-right">{text}</span>; };

const columns: ColumnDef<Transaction, unknown>[] = [
  { accessorKey: 'date', header: '날짜', cell: ({ row }) => <span className="text-gray-600 tabular-nums">{dayjs(row.original.date).format('MM.DD')}</span> },
  { accessorKey: 'company_name', header: '거래처', cell: ({ row }) => <span className="text-gray-700">{row.original.company_name}</span> },
  { accessorKey: 'product_name', header: '제품', cell: ({ row }) => <span className="font-medium text-gray-900">{row.original.product_name}</span> },
  { accessorKey: 'qty', header: right('수량'), cell: ({ row }) => <div className="text-right text-gray-600 tabular-nums">{row.original.qty.toLocaleString()}개</div> },
  { accessorKey: 'unit_price', header: right('판매단가'), cell: ({ row }) => <div className="text-right text-gray-600 tabular-nums">{formatMoney(row.original.unit_price)}</div> },
  { accessorKey: 'cost_price', header: right('원가'), cell: ({ row }) => <div className="text-right text-gray-600 tabular-nums">{formatMoney(row.original.cost_price)}</div> },
  { accessorKey: 'revenue', header: right('매출'), cell: ({ row }) => <div className="text-right text-gray-900 tabular-nums">{formatMoney(row.original.revenue)}</div> },
  { accessorKey: 'profit', header: right('이익'), cell: ({ row }) => <div className="text-right"><Profit value={row.original.profit} /></div> },
  { accessorKey: 'margin_rate', header: right('이익률'), cell: ({ row }) => <div className="text-right"><MarginRate value={row.original.margin_rate} /></div> },
];

/** 매출 막대 하나를 원가와 이익으로 나눠 칠한다. 손해면 전부 원가로 본다. */
function SplitBar({ month, max }: { month: MonthlyRow; max: number }) {
  const width = max > 0 ? (month.revenue / max) * 100 : 0;
  const profitShare = month.revenue > 0 ? Math.max(0, (month.profit / month.revenue) * 100) : 0;
  return (
    <span aria-hidden className="block h-2.5 w-full">
      <span className="flex h-full gap-0.5" style={{ width: `${width}%` }}>
        <span className="h-full min-w-0 rounded-l-sm bg-[#b9c6e0]" style={{ width: `${100 - profitShare}%` }} />
        {profitShare > 0 && <span className="h-full min-w-0 rounded-r-sm bg-blue-600" style={{ width: `${profitShare}%` }} />}
      </span>
    </span>
  );
}

function Legend() {
  return (
    <div className="flex gap-4 text-[13px] text-gray-600">
      <span className="flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-2.5 rounded-sm bg-[#b9c6e0]" />원가</span>
      <span className="flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-2.5 rounded-sm bg-blue-600" />이익</span>
    </div>
  );
}

/** 넓은 화면에서는 표의 한 칸, 좁은 화면에서는 이름이 붙은 한 줄 */
function Amount({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <span className="mt-1 flex justify-between text-gray-600 tabular-nums md:mt-0 md:block md:text-right">
      <span className="text-gray-500 md:hidden">{label}</span>{children}
    </span>
  );
}

const grid = 'md:grid md:grid-cols-[72px_minmax(80px,1fr)_112px_112px_112px_56px_16px] md:items-center md:gap-4';

/** 달마다 매출이 원가와 이익으로 어떻게 나뉘었는지. 누르면 그 달 거래가 펼쳐진다. */
export default function MonthlyPanel({ monthly, transactions }: Props) {
  const router = useRouter();
  const [openMonth, setOpenMonth] = useState<string | null>(null);

  if (monthly.length === 0) {
    return <Panel><EmptyState title="이 기간에 확정된 수주가 없습니다" description="기간을 넓혀 보세요" /></Panel>;
  }

  const max = Math.max(...monthly.map((m) => m.revenue));
  return (
    <Panel title="월별 손익" caption="달을 누르면 거래가 나옵니다" action={<Legend />} flush>
      <div className={cn('hidden bg-[#f7f9fc] px-5 py-2.5 text-[13px] text-gray-600', grid)}>
        <span>월</span><span>매출 크기</span><span className="text-right">매출</span><span className="text-right">원가</span><span className="text-right">이익</span><span className="text-right">이익률</span><span />
      </div>
      <ul className="divide-y divide-gray-100 border-t border-gray-100 md:border-t-0">
        {monthly.map((m) => {
          const open = openMonth === m.month;
          return (
            <li key={m.month}>
              <button type="button" aria-expanded={open} onClick={() => setOpenMonth(open ? null : m.month)} className={cn('block w-full px-5 py-3.5 text-left text-sm hover:bg-[#f5f7fb]', grid, open && 'bg-[#f5f7fb]')}>
                <span className="flex items-center justify-between font-medium whitespace-nowrap text-gray-900 tabular-nums">
                  {m.month.replace('-', '.')}
                  <ChevronDown size={16} className={cn('text-gray-500 transition-transform md:hidden', open && 'rotate-180')} />
                </span>
                <span className="my-2.5 block md:my-0"><SplitBar month={m} max={max} /></span>
                <Amount label="매출"><span className="text-gray-900">{formatMoney(m.revenue)}</span></Amount>
                <Amount label="원가">{formatMoney(m.cost)}</Amount>
                <Amount label="이익"><Profit value={m.profit} /></Amount>
                <Amount label="이익률"><MarginRate value={m.margin_rate} /></Amount>
                <ChevronDown size={16} className={cn('hidden text-gray-500 transition-transform md:block', open && 'rotate-180')} />
              </button>
              {open && (
                <div className="border-t border-gray-100">
                  <DataTable
                    columns={columns}
                    data={(transactions[m.month] ?? []).map((tx, i): Transaction => ({ ...tx, id: `${m.month}-${i}` }))}
                    onRowClick={(tx) => { if (tx.order_id) router.push(`/orders/${tx.order_id}`); }}
                    emptyMessage="거래가 없습니다"
                    renderCard={(tx) => (
                      <div className="text-sm">
                        <div className="flex justify-between gap-3">
                          <span className="min-w-0 truncate font-medium text-gray-900">{tx.product_name}</span>
                          <Profit value={tx.profit} />
                        </div>
                        <p className="mt-0.5 text-[13px] text-gray-500 tabular-nums">
                          {dayjs(tx.date).format('MM.DD')}, {tx.company_name}, {tx.qty.toLocaleString()}개, 매출 {formatMoney(tx.revenue)}
                        </p>
                      </div>
                    )}
                  />
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
