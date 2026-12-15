'use client';

import { useCallback, useEffect, useState } from 'react';
import { type ColumnDef } from '@tanstack/react-table';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/ui/data-table';
import Panel from '@/components/Panel';
import SearchInput from '@/components/SearchInput';
import { getInventoryAtLocation, getWarehouseInventory } from '@/actions/warehouses';
import AddStockDialog from './AddStockDialog';

interface Props {
  warehouseId: string;
  /** null이면 창고에 바로 놓인(위치를 정하지 않은) 재고 */
  locationId: string | null;
  placeName: string;
}

interface StockRow {
  id: string;
  productName: string;
  barcode: string;
  quantity: number;
  tracked: boolean;
}

type ProductRef = { id: string; name: string; barcode: string } | null;

const columns: ColumnDef<StockRow, unknown>[] = [
  {
    accessorKey: 'productName',
    header: '제품',
    cell: ({ row }) => <span className="font-medium text-gray-900">{row.original.productName}</span>,
  },
  {
    accessorKey: 'barcode',
    header: '바코드',
    cell: ({ row }) => <span className="text-gray-600 tabular-nums">{row.original.barcode}</span>,
  },
  {
    accessorKey: 'tracked',
    header: '관리 방식',
    cell: ({ row }) => <span className="text-gray-600">{row.original.tracked ? '시리얼' : '수량만'}</span>,
  },
  {
    accessorKey: 'quantity',
    header: () => <span className="block w-full text-right">수량</span>,
    cell: ({ row }) => <div className="text-right font-medium text-gray-900 tabular-nums">{row.original.quantity.toLocaleString()}개</div>,
  },
];

/** 고른 위치에 놓인 물건. 시리얼 제품은 제품별로 세어서 보여준다. */
export default function LocationStockPanel({ warehouseId, locationId, placeName }: Props) {
  const [search, setSearch] = useState('');
  const [rows, setRows] = useState<StockRow[] | null>(null);
  const [addOpen, setAddOpen] = useState(false);

  const fetchRows = useCallback(async (): Promise<StockRow[]> => {
    const [serialItems, bulkItems] = await Promise.all([
      getInventoryAtLocation(warehouseId, locationId),
      getWarehouseInventory(warehouseId, locationId),
    ]);
    const serialRows = new Map<string, StockRow>();
    for (const item of serialItems) {
      const product = item.products as ProductRef;
      if (!product) continue;
      const row = serialRows.get(product.id);
      if (row) row.quantity += 1;
      else serialRows.set(product.id, { id: `serial-${product.id}`, productName: product.name, barcode: product.barcode, quantity: 1, tracked: true });
    }
    const bulkRows = bulkItems.map((item) => {
      const product = item.products as ProductRef;
      return { id: `bulk-${item.id}`, productName: product?.name ?? '-', barcode: product?.barcode ?? '-', quantity: item.quantity, tracked: false };
    });
    return [...serialRows.values(), ...bulkRows];
  }, [warehouseId, locationId]);

  // 위치를 빠르게 바꿔 눌러도 늦게 온 이전 결과가 덮어쓰지 않게 한다
  useEffect(() => {
    let stale = false;
    fetchRows().then((next) => { if (!stale) setRows(next); });
    return () => { stale = true; };
  }, [fetchRows]);

  const q = search.toLowerCase();
  const filtered = (rows ?? []).filter((r) => r.productName.toLowerCase().includes(q) || r.barcode.toLowerCase().includes(q));
  const total = (rows ?? []).reduce((sum, r) => sum + r.quantity, 0);

  return (
    <Panel
      title={locationId ? '이 위치의 재고' : '위치를 정하지 않은 재고'}
      caption={rows && rows.length > 0 ? `${rows.length}종 ${total.toLocaleString()}개` : undefined}
      flush
      action={
        <div className="flex w-full gap-2 sm:w-auto">
          <SearchInput value={search} onChange={setSearch} placeholder="제품명, 바코드 검색" className="flex-1 sm:w-52" />
          <Button variant="outline" className="h-11 shrink-0 sm:h-9" onClick={() => setAddOpen(true)}><Plus size={16} /> 재고 추가</Button>
        </div>
      }
    >
      <DataTable
        columns={columns}
        data={filtered}
        emptyMessage={rows === null ? '불러오는 중...' : search ? '검색 결과가 없습니다' : '여기에 놓인 재고가 없습니다'}
        renderCard={(r) => (
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="min-w-0">
              <span className="block truncate font-medium text-gray-900">{r.productName}</span>
              <span className="mt-0.5 block text-[13px] text-gray-500 tabular-nums">{r.barcode}, {r.tracked ? '시리얼' : '수량만'}</span>
            </span>
            <span className="shrink-0 font-medium text-gray-900 tabular-nums">{r.quantity.toLocaleString()}개</span>
          </div>
        )}
      />
      {addOpen && (
        <AddStockDialog
          warehouseId={warehouseId}
          locationId={locationId}
          placeName={placeName}
          onClose={() => setAddOpen(false)}
          onSaved={() => { fetchRows().then(setRows); }}
        />
      )}
    </Panel>
  );
}
