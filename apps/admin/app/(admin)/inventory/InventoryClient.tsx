'use client';

import { useState } from 'react';
import Link from 'next/link';
import { type ColumnDef } from '@tanstack/react-table';
import { ScanBarcode, Truck } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/ui/data-table';
import HeroCounts from '@/components/HeroCounts';
import HeroPanel from '@/components/HeroPanel';
import Panel from '@/components/Panel';
import SearchInput from '@/components/SearchInput';
import ShareToChat from '@/components/ShareToChat';
import StockLogTable from '@/components/StockLogTable';
import ShipDialog from './ShipDialog';
import StockAdjustPanel from './StockAdjustPanel';
import { getAvailable, getStockLevel, STOCK_LEVELS, STOCK_LEVEL_LABEL, STOCK_LEVEL_VARIANT, type StockLevel, type StockProduct } from './stockLevel';

interface InventoryLog {
  id: string;
  quantity: number;
  type: 'in' | 'out';
  memo: string | null;
  created_at: string;
  products: { name: string; barcode: string } | null;
}

interface Props {
  products: StockProduct[];
  logs: InventoryLog[];
  companies: { id: string; name: string }[];
}

const shippedHref = (p: StockProduct) => `/warranty?product=${p.id}&productName=${encodeURIComponent(p.name)}`;

/** 0이면 '-', 아니면 관련 화면으로 가는 숫자 */
function CountLink({ count, href }: { count: number; href: string }) {
  if (count <= 0) return <div className="text-right text-gray-400">-</div>;
  return (
    <div className="text-right tabular-nums">
      <Link href={href} className="font-medium text-blue-700 hover:underline">{count.toLocaleString()}</Link>
    </div>
  );
}

const rightHeader = (text: string) => function RightHeader() {
  return <span className="block w-full text-right">{text}</span>;
};

export default function InventoryClient({ products, logs, companies }: Props) {
  const [search, setSearch] = useState('');
  const [level, setLevel] = useState<StockLevel | null>(null);
  // null이면 닫힘, 빈 문자열이면 제품을 고르지 않은 채 열림
  const [shipProductId, setShipProductId] = useState<string | null>(null);

  const sum = (pick: (p: StockProduct) => number) => products.reduce((total, p) => total + pick(p), 0);
  const totalPending = sum((p) => p.pending_stock);
  const totalShipping = sum((p) => p.shipping_stock);
  const totalShipped = sum((p) => p.shipped_count ?? 0);

  const q = search.toLowerCase();
  const filteredProducts = products.filter((p) => (
    (p.name.toLowerCase().includes(q) || p.barcode.toLowerCase().includes(q)) && (!level || getStockLevel(p) === level)
  ));

  function renderActions(p: StockProduct) {
    return (
      <div className="flex shrink-0 items-center justify-end gap-1.5">
        <ShareToChat entityType="product" entityId={p.id} label={`${p.name} (재고)`} />
        <Button variant="outline" size="sm" className="h-11 sm:h-8" disabled={getAvailable(p) <= 0} onClick={() => setShipProductId(p.id)}>
          출고
        </Button>
      </div>
    );
  }

  const columns: ColumnDef<StockProduct, unknown>[] = [
    {
      accessorKey: 'name',
      header: '제품',
      cell: ({ row }) => (
        <div>
          <Link href={`/products/${row.original.id}`} className="font-medium text-gray-900 hover:underline">{row.original.name}</Link>
          <p className="mt-0.5 text-[13px] text-gray-500">{row.original.barcode}, {row.original.categories?.name ?? '미분류'}</p>
        </div>
      ),
    },
    {
      id: 'status',
      accessorFn: getAvailable,
      header: '상태',
      cell: ({ row }) => {
        const stockLevel = getStockLevel(row.original);
        return <Badge variant={STOCK_LEVEL_VARIANT[stockLevel]}>{STOCK_LEVEL_LABEL[stockLevel]}</Badge>;
      },
    },
    {
      id: 'available',
      accessorFn: getAvailable,
      header: rightHeader('가용재고'),
      cell: ({ row }) => <div className="text-right text-base font-semibold text-gray-900 tabular-nums">{getAvailable(row.original).toLocaleString()}</div>,
    },
    {
      accessorKey: 'real_stock',
      header: rightHeader('현재고'),
      cell: ({ row }) => {
        const { real_stock, base_stock } = row.original;
        return (
          <div className="text-right text-gray-700 tabular-nums">
            {real_stock.toLocaleString()}
            {real_stock !== base_stock && (
              <span
                className="block text-[13px] text-amber-800"
                title={`제품에 기록된 재고(${base_stock.toLocaleString()}개)와 실제 재고가 다릅니다`}
              >
                기록은 {base_stock.toLocaleString()}
              </span>
            )}
          </div>
        );
      },
    },
    {
      accessorKey: 'pending_stock',
      header: rightHeader('미확정 수주'),
      cell: ({ row }) => <CountLink count={row.original.pending_stock} href={`/orders?product=${row.original.id}`} />,
    },
    {
      accessorKey: 'shipping_stock',
      header: rightHeader('출고중'),
      cell: ({ row }) => <CountLink count={row.original.shipping_stock} href={`/orders?product=${row.original.id}`} />,
    },
    {
      accessorKey: 'shipped_count',
      header: rightHeader('출고완료'),
      cell: ({ row }) => <CountLink count={row.original.shipped_count} href={shippedHref(row.original)} />,
    },
    {
      id: 'actions',
      header: () => <span className="sr-only">할 일</span>,
      enableSorting: false,
      cell: ({ row }) => renderActions(row.original),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight text-gray-900 sm:text-2xl">재고 현황</h1>
        <div className="flex gap-2">
          <Button asChild variant="outline" className="h-11 sm:h-9">
            <Link href="/inventory/scan"><ScanBarcode size={16} /> 바코드 스캔</Link>
          </Button>
          <Button className="h-11 sm:h-9" onClick={() => setShipProductId('')}>
            <Truck size={16} /> 출고처리
          </Button>
        </div>
      </div>

      <HeroPanel
        label={`바로 내보낼 수 있는 재고, 제품 ${products.length}종`}
        headline={`${sum((p) => Math.max(0, getAvailable(p))).toLocaleString()}개`}
        note={
          <>
            미확정 수주 {totalPending.toLocaleString()}개, 출고중 {totalShipping.toLocaleString()}개,{' '}
            <Link href="/warranty" className="underline underline-offset-4 hover:text-white">출고완료 {totalShipped.toLocaleString()}개</Link>
          </>
        }
      >
        <HeroCounts
          label="재고 상태"
          value={level}
          onSelect={(next) => setLevel(next === level ? null : next)}
          items={STOCK_LEVELS.map((key) => ({
            key,
            label: key === 'low' ? '부족 (10개 이하)' : STOCK_LEVEL_LABEL[key],
            count: products.filter((p) => getStockLevel(p) === key).length,
          }))}
        />
      </HeroPanel>

      <div className="flex items-center gap-2">
        <SearchInput value={search} onChange={setSearch} placeholder="제품명 또는 바코드 검색" className="flex-1" />
        {level && <Button variant="ghost" className="h-11 shrink-0 text-blue-700 sm:h-9" onClick={() => setLevel(null)}>전체 보기</Button>}
      </div>

      <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
        <DataTable
          columns={columns}
          data={filteredProducts}
          emptyMessage={search || level ? '조건에 맞는 제품이 없습니다' : '등록된 제품이 없습니다'}
          renderCard={(p) => {
            const stockLevel = getStockLevel(p);
            return (
              <div>
                <div className="flex items-start justify-between gap-3">
                  <Link href={`/products/${p.id}`} className="flex min-h-11 min-w-0 flex-col justify-center">
                    <span className="truncate font-medium text-gray-900">{p.name}</span>
                    <span className="mt-0.5 truncate text-[13px] text-gray-500">{p.barcode}</span>
                  </Link>
                  <span className="shrink-0 text-right">
                    <span className="block text-lg leading-tight font-semibold text-gray-900 tabular-nums">{getAvailable(p).toLocaleString()}개</span>
                    <Badge variant={STOCK_LEVEL_VARIANT[stockLevel]} className="mt-1">{STOCK_LEVEL_LABEL[stockLevel]}</Badge>
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between gap-3">
                  <p className="text-[13px] break-keep text-gray-500 tabular-nums">
                    {[
                      `현재고 ${p.real_stock.toLocaleString()}`,
                      p.real_stock !== p.base_stock && `기록은 ${p.base_stock.toLocaleString()}`,
                      p.pending_stock > 0 && `미확정 수주 ${p.pending_stock.toLocaleString()}`,
                      p.shipping_stock > 0 && `출고중 ${p.shipping_stock.toLocaleString()}`,
                      p.shipped_count > 0 && `출고완료 ${p.shipped_count.toLocaleString()}`,
                    ].filter(Boolean).join(', ')}
                  </p>
                  {renderActions(p)}
                </div>
              </div>
            );
          }}
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-[340px_minmax(0,1fr)]">
        <StockAdjustPanel products={products} />
        <Panel title="최근 입출고" flush>
          <StockLogTable logs={logs} showProduct emptyMessage="입출고 기록이 없습니다" />
        </Panel>
      </div>

      {shipProductId !== null && (
        <ShipDialog products={products} companies={companies} initialProductId={shipProductId} onClose={() => setShipProductId(null)} />
      )}
    </div>
  );
}
