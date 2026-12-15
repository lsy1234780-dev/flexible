'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { type ColumnDef } from '@tanstack/react-table';
import dayjs from 'dayjs';
import { Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/ui/data-table';
import HeroCounts from '@/components/HeroCounts';
import HeroPanel from '@/components/HeroPanel';
import SearchInput from '@/components/SearchInput';
import { deleteReceivingOrder } from '@/actions/receiving';
import { confirmDialog } from '@/lib/confirmDialog';
import { cn } from '@/lib/utils';
import CreateReceivingOrderPanel, { type ReceivableProduct } from './CreateReceivingOrderPanel';
import {
  getReceivingProgress, getReceivingTitle, RECEIVING_STATUSES, RECEIVING_STATUS_LABEL, RECEIVING_STATUS_VARIANT, toReceivingStatus,
  type ReceivingStatus,
} from './receivingStatus';

interface ReceivingOrder {
  id: string;
  title: string | null;
  status: string;
  memo: string | null;
  created_at: string;
  completed_at: string | null;
  receiving_items: {
    id: string;
    product_id: string;
    expected_quantity: number;
    received_quantity: number;
    products: { name: string; barcode: string } | null;
  }[];
}

interface Props {
  orders: ReceivingOrder[];
  products: ReceivableProduct[];
}

function itemSummary(order: ReceivingOrder): string {
  const [first, ...rest] = order.receiving_items;
  if (!first) return '품목 없음';
  return `${first.products?.name ?? '이름 없는 제품'}${rest.length > 0 ? ` 외 ${rest.length}종` : ''}`;
}

function ProgressCell({ order }: { order: ReceivingOrder }) {
  const { expected, received, percent } = getReceivingProgress(order.receiving_items);
  return (
    <div className="flex items-center gap-3">
      <span aria-hidden className="h-1.5 w-24 shrink-0 overflow-hidden rounded-full bg-gray-100">
        <span className={cn('block h-full rounded-full', percent >= 100 ? 'bg-emerald-600' : 'bg-blue-600')} style={{ width: `${percent}%` }} />
      </span>
      <span className="text-[13px] text-gray-600 tabular-nums">{expected.toLocaleString()}개 중 {received.toLocaleString()}개</span>
    </div>
  );
}

function StatusBadge({ order }: { order: ReceivingOrder }) {
  const status = toReceivingStatus(order.status);
  return <Badge variant={RECEIVING_STATUS_VARIANT[status]}>{RECEIVING_STATUS_LABEL[status]}</Badge>;
}

export default function ReceivingOrdersClient({ orders, products }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<ReceivingStatus | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  const q = search.toLowerCase();
  const filteredOrders = orders.filter((o) => (
    (!q || (o.title ?? '').toLowerCase().includes(q) || o.receiving_items.some((i) => i.products?.name.toLowerCase().includes(q)))
    && (!statusFilter || o.status === statusFilter)
  ));

  // 아직 받는 중인 지시서에서 덜 들어온 수량
  const remaining = orders
    .filter((o) => o.status === 'pending' || o.status === 'in_progress')
    .flatMap((o) => o.receiving_items)
    .reduce((sum, i) => sum + Math.max(0, i.expected_quantity - i.received_quantity), 0);
  const awaiting = orders.filter((o) => o.status === 'awaiting_confirmation').length;

  // 삭제/취소 — 확정 완료건은 재고까지 복원되므로 상태에 맞춰 경고 문구를 다르게 보여준다.
  async function handleDelete(order: ReceivingOrder) {
    const isConfirmed = order.status === 'completed';
    const msg = isConfirmed
      ? `"${order.title ?? '입고지시서'}"를 취소하면 반영된 재고와 시리얼이 복원됩니다. 계속하시겠습니까?`
      : `"${order.title ?? '입고지시서'}"를 삭제하시겠습니까?`;
    if (!await confirmDialog(msg)) return;
    startTransition(async () => {
      const result = await deleteReceivingOrder(order.id);
      if (result.error) toast.error(result.error);
      else { toast.success(isConfirmed ? '취소 및 재고 복원 완료' : '삭제 완료'); router.refresh(); }
    });
  }

  function renderDelete(order: ReceivingOrder) {
    const label = order.status === 'completed' ? '취소 (재고 복원)' : '삭제';
    return (
      <Button
        variant="ghost"
        size="icon"
        className="h-11 w-11 shrink-0 text-gray-500 hover:bg-red-50 hover:text-red-700 sm:h-8 sm:w-8"
        aria-label={`${getReceivingTitle(order)} ${label}`}
        title={label}
        disabled={isPending}
        onClick={(e) => { e.stopPropagation(); handleDelete(order); }}
      >
        <Trash2 size={16} />
      </Button>
    );
  }

  const columns: ColumnDef<ReceivingOrder, unknown>[] = [
    {
      id: 'title',
      accessorFn: getReceivingTitle,
      header: '입고지시서',
      cell: ({ row }) => <span className="font-medium text-gray-900">{getReceivingTitle(row.original)}</span>,
    },
    {
      id: 'items',
      header: '품목',
      enableSorting: false,
      cell: ({ row }) => <span className="block max-w-72 truncate text-gray-600">{itemSummary(row.original)}</span>,
    },
    {
      id: 'progress',
      accessorFn: (o) => getReceivingProgress(o.receiving_items).percent,
      header: '받은 수량',
      cell: ({ row }) => <ProgressCell order={row.original} />,
    },
    { accessorKey: 'status', header: '상태', cell: ({ row }) => <StatusBadge order={row.original} /> },
    {
      accessorKey: 'created_at',
      header: '등록일',
      cell: ({ row }) => <span className="text-gray-600 tabular-nums">{dayjs(row.original.created_at).format('YYYY.MM.DD')}</span>,
    },
    {
      id: 'actions',
      header: () => <span className="sr-only">삭제</span>,
      size: 56,
      enableSorting: false,
      cell: ({ row }) => <div className="text-right">{renderDelete(row.original)}</div>,
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight text-gray-900 sm:text-2xl">입고 작업</h1>
        <Button className="h-11 sm:h-9" onClick={() => setShowCreate(true)}>
          <Plus size={16} /> 새 입고지시서
        </Button>
      </div>

      {showCreate && <CreateReceivingOrderPanel products={products} onClose={() => setShowCreate(false)} />}

      <HeroPanel
        label="앞으로 들어올 수량"
        headline={`${remaining.toLocaleString()}개`}
        note={awaiting > 0 ? `${awaiting}건은 다 받았고 확정만 하면 재고에 반영됩니다` : '확정을 기다리는 건은 없습니다'}
      >
        <HeroCounts
          label="입고 상태"
          value={statusFilter}
          onSelect={(next) => setStatusFilter(next === statusFilter ? null : next)}
          items={RECEIVING_STATUSES.map((key) => ({ key, label: RECEIVING_STATUS_LABEL[key], count: orders.filter((o) => o.status === key).length }))}
        />
      </HeroPanel>

      <div className="flex items-center gap-2">
        <SearchInput value={search} onChange={setSearch} placeholder="제목 또는 제품명 검색" className="flex-1" />
        {statusFilter && <Button variant="ghost" className="h-11 shrink-0 text-blue-700 sm:h-9" onClick={() => setStatusFilter(null)}>전체 보기</Button>}
      </div>

      <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
        <DataTable
          columns={columns}
          data={filteredOrders}
          onRowClick={(o) => router.push(`/receiving-orders/${o.id}`)}
          emptyMessage={search || statusFilter ? '조건에 맞는 입고지시서가 없습니다' : '입고지시서가 없습니다'}
          renderCard={(order) => (
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate font-medium text-gray-900">{getReceivingTitle(order)}</span>
                  <StatusBadge order={order} />
                </div>
                <p className="mt-1 mb-2 truncate text-[13px] text-gray-500">{itemSummary(order)}</p>
                <ProgressCell order={order} />
              </div>
              {renderDelete(order)}
            </div>
          )}
        />
      </div>
    </div>
  );
}
