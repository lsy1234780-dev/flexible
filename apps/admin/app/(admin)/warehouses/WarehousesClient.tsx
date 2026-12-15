'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { type ColumnDef } from '@tanstack/react-table';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/ui/data-table';
import { Segmented } from '@/components/ui/segmented';
import SearchInput from '@/components/SearchInput';
import { deleteWarehouse, getWarehouses } from '@/actions/warehouses';
import { confirmDialog } from '@/lib/confirmDialog';
import type { Warehouse } from '@/types/database';
import WarehouseFormDialog from './WarehouseFormDialog';
import WarehouseTreeView from './WarehouseTreeView';
import { getWarehouseTypeLabel } from './warehouseTypes';

interface Props {
  initialWarehouses: Warehouse[];
}

function ActiveBadge({ warehouse }: { warehouse: Warehouse }) {
  return <Badge variant={warehouse.is_active ? 'success' : 'secondary'}>{warehouse.is_active ? '운영중' : '비운영'}</Badge>;
}

export default function WarehousesClient({ initialWarehouses }: Props) {
  const router = useRouter();
  const [warehouses, setWarehouses] = useState<Warehouse[]>(initialWarehouses);
  const [isPending, startTransition] = useTransition();
  const [viewMode, setViewMode] = useState<'tree' | 'list'>('tree');
  const [searchQuery, setSearchQuery] = useState('');
  // 창고 창: undefined면 닫힘, null이면 새 창고
  const [formTarget, setFormTarget] = useState<Warehouse | null | undefined>(undefined);

  const q = searchQuery.toLowerCase();
  const filteredWarehouses = warehouses.filter((wh) => [wh.name, wh.code, wh.address].some((v) => v?.toLowerCase().includes(q)));

  function refreshWarehouses() {
    startTransition(async () => {
      const data = await getWarehouses();
      setWarehouses(data as unknown as Warehouse[]);
    });
  }

  async function handleDelete(wh: Warehouse) {
    if (!await confirmDialog(`"${wh.name}" 창고를 삭제하시겠습니까?`)) return;
    startTransition(async () => {
      const result = await deleteWarehouse(wh.id);
      if (result.error) {
        toast.error(result.error);
      } else {
        toast.success('삭제 완료');
        refreshWarehouses();
      }
    });
  }

  function renderActions(wh: Warehouse) {
    return (
      <div className="flex shrink-0 justify-end" onClick={(e) => e.stopPropagation()}>
        <Button variant="ghost" size="icon" aria-label={`${wh.name} 수정`} className="h-11 w-11 text-gray-500 hover:text-gray-900 sm:h-8 sm:w-8" onClick={() => setFormTarget(wh)} disabled={isPending}>
          <Pencil size={16} />
        </Button>
        <Button variant="ghost" size="icon" aria-label={`${wh.name} 삭제`} className="h-11 w-11 text-gray-500 hover:bg-red-50 hover:text-red-700 sm:h-8 sm:w-8" onClick={() => handleDelete(wh)} disabled={isPending}>
          <Trash2 size={16} />
        </Button>
      </div>
    );
  }

  const columns: ColumnDef<Warehouse, unknown>[] = [
    {
      accessorKey: 'name',
      header: '창고',
      cell: ({ row }) => (
        <div>
          <p className="font-medium text-gray-900">{row.original.name}</p>
          <p className="mt-0.5 text-[13px] text-gray-500">{row.original.code}</p>
        </div>
      ),
    },
    { accessorKey: 'warehouse_type', header: '유형', cell: ({ row }) => <span className="text-gray-600">{getWarehouseTypeLabel(row.original.warehouse_type)}</span> },
    { accessorKey: 'address', header: '주소', cell: ({ row }) => <span className="block max-w-56 truncate text-gray-600">{row.original.address ?? '-'}</span> },
    {
      accessorKey: 'total_area',
      header: '면적',
      cell: ({ row }) => {
        const { total_area, usable_area } = row.original;
        return (
          <div className="text-gray-600 tabular-nums">
            {total_area ? `${total_area.toLocaleString()}m²` : '-'}
            {total_area && usable_area ? <p className="mt-0.5 text-[13px] text-gray-500">사용 가능 {usable_area.toLocaleString()}m²</p> : null}
          </div>
        );
      },
    },
    { accessorKey: 'manager_name', header: '관리자', cell: ({ row }) => <span className="text-gray-600">{row.original.manager_name ?? '-'}</span> },
    { accessorKey: 'is_active', header: '상태', cell: ({ row }) => <ActiveBadge warehouse={row.original} /> },
    { id: 'actions', header: () => <span className="sr-only">수정과 삭제</span>, size: 96, enableSorting: false, cell: ({ row }) => renderActions(row.original) },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight text-gray-900 sm:text-2xl">창고 관리</h1>
        <div className="flex items-center gap-2">
          <Segmented label="보기 방식" value={viewMode} onChange={setViewMode} options={[['tree', '구조'], ['list', '목록']]} />
          <Button className="h-11 sm:h-9" onClick={() => setFormTarget(null)}><Plus size={16} /> 창고 추가</Button>
        </div>
      </div>

      {viewMode === 'tree' ? (
        <WarehouseTreeView warehouses={warehouses} onWarehousesChange={refreshWarehouses} onEdit={setFormTarget} />
      ) : (
        <>
          <SearchInput value={searchQuery} onChange={setSearchQuery} placeholder="코드, 이름, 주소 검색" />
          <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
            <DataTable
              columns={columns}
              data={filteredWarehouses}
              emptyMessage={searchQuery ? '검색 결과가 없습니다' : '등록된 창고가 없습니다'}
              onRowClick={(row) => router.push(`/warehouses/${row.id}`)}
              renderCard={(wh) => (
                <div className="flex items-center gap-2">
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate font-medium text-gray-900">{wh.name}</span>
                      <ActiveBadge warehouse={wh} />
                    </span>
                    <span className="mt-1 block truncate text-[13px] text-gray-500">
                      {[wh.code, getWarehouseTypeLabel(wh.warehouse_type), wh.address].filter(Boolean).join(', ')}
                    </span>
                  </span>
                  {renderActions(wh)}
                </div>
              )}
            />
          </div>
        </>
      )}

      {formTarget !== undefined && (
        <WarehouseFormDialog warehouse={formTarget} onClose={() => setFormTarget(undefined)} onSaved={refreshWarehouses} />
      )}
    </div>
  );
}
