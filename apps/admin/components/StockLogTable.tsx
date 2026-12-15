'use client';

import { type ColumnDef } from '@tanstack/react-table';
import dayjs from 'dayjs';
import { Badge } from '@/components/ui/badge';
import { DataTable } from '@/components/ui/data-table';

interface StockLog {
  id: string;
  type: 'in' | 'out';
  quantity: number;
  memo: string | null;
  created_at: string;
  products?: { name: string; barcode: string } | null;
}

interface Props {
  logs: StockLog[];
  /** 여러 제품의 기록이 섞여 있으면 true */
  showProduct?: boolean;
  emptyMessage: string;
}

const signed = (log: StockLog) => `${log.type === 'in' ? '+' : '-'}${log.quantity.toLocaleString()}개`;

function TypeBadge({ type }: { type: StockLog['type'] }) {
  return <Badge variant={type === 'in' ? 'success' : 'default'}>{type === 'in' ? '입고' : '출고'}</Badge>;
}

const typeColumn: ColumnDef<StockLog, unknown> = {
  accessorKey: 'type',
  header: '구분',
  size: 80,
  cell: ({ row }) => <TypeBadge type={row.original.type} />,
};

const productColumn: ColumnDef<StockLog, unknown> = {
  id: 'product',
  header: '제품',
  cell: ({ row }) => <span className="font-medium text-gray-900">{row.original.products?.name ?? '-'}</span>,
};

const restColumns: ColumnDef<StockLog, unknown>[] = [
  {
    accessorKey: 'quantity',
    header: () => <span className="block w-full text-right">수량</span>,
    cell: ({ row }) => <div className="text-right font-medium text-gray-900 tabular-nums">{signed(row.original)}</div>,
  },
  {
    accessorKey: 'memo',
    header: '비고',
    enableSorting: false,
    cell: ({ row }) => <span className="block max-w-56 truncate text-gray-600" title={row.original.memo ?? undefined}>{row.original.memo || '-'}</span>,
  },
  {
    accessorKey: 'created_at',
    header: '일시',
    cell: ({ row }) => <span className="text-gray-600 tabular-nums">{dayjs(row.original.created_at).format('YYYY.MM.DD HH:mm')}</span>,
  },
];

/** 입고와 출고 기록 표. */
export default function StockLogTable({ logs, showProduct = false, emptyMessage }: Props) {
  return (
    <DataTable
      columns={showProduct ? [typeColumn, productColumn, ...restColumns] : [typeColumn, ...restColumns]}
      data={logs}
      emptyMessage={emptyMessage}
      renderCard={(log) => (
        <div className="flex items-center gap-3 text-sm">
          <TypeBadge type={log.type} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-gray-900">{showProduct ? log.products?.name ?? '-' : log.memo || '비고 없음'}</span>
            <span className="mt-0.5 block truncate text-[13px] text-gray-500">
              {dayjs(log.created_at).format('YYYY.MM.DD HH:mm')}{showProduct && log.memo && `, ${log.memo}`}
            </span>
          </span>
          <span className="shrink-0 font-medium text-gray-900 tabular-nums">{signed(log)}</span>
        </div>
      )}
    />
  );
}
