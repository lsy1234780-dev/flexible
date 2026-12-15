'use client';

import { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { Filter, X } from 'lucide-react';
import { type ColumnDef } from '@tanstack/react-table';
import { DataTable } from '@/components/ui/data-table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import dayjs from 'dayjs';
import type { OrderStatus } from '@/types/database';
import HeroCounts from '@/components/HeroCounts';
import HeroPanel from '@/components/HeroPanel';
import SearchInput from '@/components/SearchInput';
import { formatMoney } from '@/lib/money';
import { ORDER_STATUSES, ORDER_STATUS_LABEL, ORDER_STATUS_VARIANT } from './orderStatus';

interface OrderItem { quantity: number; unit_price: number; products: { name: string } | null; }
interface Order {
  id: string;
  order_number: string | null;
  status: OrderStatus;
  created_at: string;
  confirmed_at: string | null;
  confirmed_by: string | null;
  companies: { id: string; name: string } | null;
  order_items: OrderItem[];
}

interface ProductRef { id: string; name: string; }

interface Props {
  orders: Order[];
  products: ProductRef[];
  initialProductFilter: string[];
  initialStatus: OrderStatus | null;
}

const IN_PROGRESS: OrderStatus[] = ['pending', 'confirmed', 'shipped', 'packed'];

// 부가세 10% 포함
function orderTotal(order: Order): number {
  return Math.round(order.order_items.reduce((s, i) => s + i.quantity * i.unit_price, 0) * 1.1);
}

function itemSummary(items: OrderItem[]): string {
  const names = items.slice(0, 2).map((i) => `${i.products?.name ?? '?'} ${i.quantity}개`).join(', ');
  return items.length > 2 ? `${names} 외 ${items.length - 2}건` : names;
}

export default function OrdersClient({ orders, products, initialProductFilter, initialStatus }: Props) {
  const router = useRouter();
  const [filterOpen, setFilterOpen] = useState(false);
  const [selectedProducts, setSelectedProducts] = useState<Set<string>>(new Set(initialProductFilter));
  const [search, setSearch] = useState('');
  const [oStatusFilter, setOStatusFilter] = useState<OrderStatus | null>(initialStatus);

  // 제품 이름 → id 맵 (필터 매칭용)
  const productNameMap = useMemo(() => {
    const map = new Map<string, string>();
    products.forEach((p) => map.set(p.name, p.id));
    return map;
  }, [products]);

  const filteredOrders = useMemo(() => {
    let result = orders;
    if (search) {
      const q = search.toLowerCase();
      result = result.filter((order) =>
        (order.order_number ?? '').toLowerCase().includes(q) ||
        (order.companies?.name ?? '').toLowerCase().includes(q),
      );
    }
    if (oStatusFilter) {
      result = result.filter((order) => order.status === oStatusFilter);
    }
    if (selectedProducts.size > 0) {
      result = result.filter((order) =>
        order.order_items.some((item) => {
          const name = item.products?.name;
          if (!name) return false;
          const pid = productNameMap.get(name);
          return pid ? selectedProducts.has(pid) : false;
        }),
      );
    }
    return result;
  }, [orders, search, oStatusFilter, selectedProducts, productNameMap]);

  const inProgress = useMemo(() => orders.filter((o) => IN_PROGRESS.includes(o.status)), [orders]);

  const columns = useMemo<ColumnDef<Order, unknown>[]>(() => [
    {
      id: 'company',
      header: '거래처',
      accessorFn: (order) => order.companies?.name ?? '',
      cell: ({ row }) => (
        <span>
          <span className="block font-medium text-gray-900">{row.original.companies?.name ?? '-'}</span>
          <span className="block text-[13px] text-gray-500">{row.original.order_number ?? '-'}</span>
        </span>
      ),
    },
    {
      id: 'items',
      header: '품목',
      cell: ({ row }) => (
        <span className="block max-w-[260px] truncate text-gray-700 xl:max-w-[420px]">{itemSummary(row.original.order_items)}</span>
      ),
    },
    {
      accessorKey: 'status',
      header: '상태',
      cell: ({ row }) => (
        <Badge variant={ORDER_STATUS_VARIANT[row.original.status]}>{ORDER_STATUS_LABEL[row.original.status]}</Badge>
      ),
    },
    {
      accessorKey: 'created_at',
      header: '접수일',
      cell: ({ row }) => <span className="text-gray-600 tabular-nums">{dayjs(row.original.created_at).format('YYYY.MM.DD HH:mm')}</span>,
    },
    {
      id: 'confirmed_by',
      header: '수주자',
      cell: ({ row }) => (
        <span className="text-gray-600">{row.original.confirmed_by ? row.original.confirmed_by.split('@')[0] : '-'}</span>
      ),
    },
    {
      id: 'total',
      header: () => <span className="block w-full text-right">합계</span>,
      cell: ({ row }) => (
        <span className="block text-right font-semibold text-gray-900 tabular-nums">{formatMoney(orderTotal(row.original))}</span>
      ),
    },
  ], []);

  function toggleProduct(id: string) {
    setSelectedProducts((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function clearFilter() {
    setSelectedProducts(new Set());
    router.replace('/orders');
  }

  const filterNames = [...selectedProducts]
    .map((id) => products.find((p) => p.id === id)?.name)
    .filter(Boolean);

  const emptyMessage = search || oStatusFilter || selectedProducts.size > 0
    ? '조건에 맞는 수주가 없습니다'
    : '접수된 수주가 없습니다';

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-semibold tracking-tight text-gray-900 sm:text-2xl">수주 관리</h1>

      <HeroPanel
        label="진행 중인 수주"
        headline={formatMoney(inProgress.reduce((sum, o) => sum + orderTotal(o), 0))}
        note={`${inProgress.length}건, 부가세 포함`}
      >
        <HeroCounts
          label="수주 상태"
          value={oStatusFilter}
          onSelect={(status) => setOStatusFilter(status === oStatusFilter ? null : status)}
          items={ORDER_STATUSES.map((key) => ({ key, label: ORDER_STATUS_LABEL[key], count: orders.filter((o) => o.status === key).length }))}
        />
      </HeroPanel>

      <div className="flex items-center gap-2">
        <SearchInput value={search} onChange={setSearch} placeholder="수주번호 또는 거래처 검색" className="flex-1" />
        {oStatusFilter && (
          <Button variant="ghost" className="h-11 shrink-0 text-blue-700 sm:h-9" onClick={() => setOStatusFilter(null)}>전체 보기</Button>
        )}
        <Button variant="outline" className="h-11 shrink-0 sm:h-9" onClick={() => setFilterOpen(true)}>
          <Filter size={14} /> 제품
          {selectedProducts.size > 0 && <span className="font-semibold text-blue-700">{selectedProducts.size}</span>}
        </Button>
      </div>

      {/* 활성 필터 태그 */}
      {filterNames.length > 0 && (
        <div className="flex items-center gap-2 flex-wrap">
          {filterNames.map((name, i) => (
            <Badge key={i} variant="secondary" className="text-xs gap-1">
              {name}
              <button
                onClick={() => {
                  const id = [...selectedProducts][i];
                  toggleProduct(id);
                }}
                aria-label={`${name} 필터 해제`}
                className="hover:text-red-700"
              >
                <X size={12} />
              </button>
            </Badge>
          ))}
          <button onClick={clearFilter} className="text-[13px] text-gray-500 hover:text-gray-900">
            전체 해제
          </button>
        </div>
      )}

      <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
        <DataTable
          columns={columns}
          data={filteredOrders}
          onRowClick={(order) => router.push(`/orders/${order.order_number ?? order.id}`)}
          emptyMessage={emptyMessage}
          renderCard={(order) => (
            <>
              <span className="flex items-center justify-between gap-3">
                <span className="truncate font-medium text-gray-900">{order.companies?.name ?? '-'}</span>
                <Badge variant={ORDER_STATUS_VARIANT[order.status]}>{ORDER_STATUS_LABEL[order.status]}</Badge>
              </span>
              <span className="mt-1 block truncate text-[13px] text-gray-600">{itemSummary(order.order_items)}</span>
              <span className="mt-1.5 flex items-baseline justify-between gap-3">
                <span className="text-[13px] text-gray-500">{order.order_number ?? '-'}, {dayjs(order.created_at).format('M월 D일')}</span>
                <span className="text-sm font-semibold text-gray-900 tabular-nums">{formatMoney(orderTotal(order))}</span>
              </span>
            </>
          )}
        />
      </div>

      {/* 제품 필터 Dialog */}
      <Dialog open={filterOpen} onOpenChange={setFilterOpen}>
        <DialogContent className="max-w-sm max-h-[70vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>제품으로 필터링</DialogTitle>
          </DialogHeader>
          <div className="flex-1 overflow-y-auto space-y-1 py-2">
            {products.map((p) => (
              <label
                key={p.id}
                className="flex items-center gap-3 rounded-lg px-3 py-2 hover:bg-gray-50 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={selectedProducts.has(p.id)}
                  onChange={() => toggleProduct(p.id)}
                  className="rounded border-gray-300"
                />
                <span className="text-sm">{p.name}</span>
              </label>
            ))}
          </div>
          <div className="flex justify-between pt-2 border-t">
            <button onClick={clearFilter} className="text-sm text-gray-500 hover:text-gray-900">
              전체 해제
            </button>
            <Button size="sm" onClick={() => setFilterOpen(false)}>
              닫기
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
