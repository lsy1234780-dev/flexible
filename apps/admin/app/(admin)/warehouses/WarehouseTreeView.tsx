'use client';

import { useEffect, useState, useTransition } from 'react';
import Link from 'next/link';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import EmptyState from '@/components/EmptyState';
import Panel from '@/components/Panel';
import { deleteWarehouse } from '@/actions/warehouses';
import { confirmDialog } from '@/lib/confirmDialog';
import { cn } from '@/lib/utils';
import type { Warehouse } from '@/types/database';
import LocationFormDialog from './LocationFormDialog';
import LocationInfoPanel from './LocationInfoPanel';
import LocationStockPanel from './LocationStockPanel';
import LocationTree from './LocationTree';
import StructureMap from './StructureMap';
import { useLocationEditor } from './useLocationEditor';
import WarehouseHero from './WarehouseHero';
import { countLocations, getWarehouseTypeLabel } from './warehouseTypes';

interface Props {
  warehouses: Warehouse[];
  onWarehousesChange: () => void;
  onEdit: (warehouse: Warehouse) => void;
}

/** 창고 하나를 골라 구조와 재고를 한 화면에서 본다. */
export default function WarehouseTreeView({ warehouses, onWarehousesChange, onEdit }: Props) {
  const [isDeleting, startTransition] = useTransition();
  const [pickedId, setPickedId] = useState<string | null>(null);
  const { isPending, tree, loadTree, removeLocation, selectedId, setSelectedId, selected, formTarget, setFormTarget } = useLocationEditor([]);

  // 고른 창고가 지워졌으면 첫 창고를 보여준다
  const warehouse = warehouses.find((w) => w.id === pickedId) ?? warehouses[0] ?? null;
  const warehouseId = warehouse?.id ?? null;

  useEffect(() => {
    if (warehouseId) loadTree(warehouseId);
  }, [warehouseId, loadTree]);

  async function handleDelete(wh: Warehouse) {
    if (!await confirmDialog(`"${wh.name}" 창고를 삭제하시겠습니까?`)) return;
    startTransition(async () => {
      const result = await deleteWarehouse(wh.id);
      if (result.error) { toast.error(result.error); return; }
      toast.success('삭제 완료');
      setPickedId(null);
      setSelectedId(null);
      onWarehousesChange();
    });
  }

  if (!warehouse) {
    return (
      <EmptyState
        title="등록된 창고가 없습니다"
        description="창고를 추가하면 구역과 랙까지 나눠서 재고 위치를 적을 수 있습니다"
        className="rounded-2xl bg-white shadow-sm"
      />
    );
  }

  const busy = isPending || isDeleting;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {warehouses.length > 1 ? (
          <div role="group" aria-label="창고 고르기" className="no-scrollbar -mx-4 flex max-w-[calc(100%+2rem)] gap-2 overflow-x-auto px-4 py-0.5 md:mx-0 md:max-w-full md:flex-wrap md:px-0.5">
            {warehouses.map((wh) => {
              const active = wh.id === warehouse.id;
              return (
                <button
                  key={wh.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => { setPickedId(wh.id); setSelectedId(null); }}
                  className={cn('min-w-40 shrink-0 rounded-xl px-4 py-2.5 text-left transition-colors', active ? 'bg-white shadow-sm ring-2 ring-blue-700' : 'bg-white/60 hover:bg-white')}
                >
                  <span className="block text-sm font-semibold text-gray-900">{wh.name}</span>
                  <span className="mt-0.5 block text-[13px] text-gray-500">
                    {getWarehouseTypeLabel(wh.warehouse_type)}, {wh.code}{!wh.is_active && ', 비운영'}
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="flex items-center gap-2.5">
            <h2 className="text-lg font-semibold tracking-tight text-gray-900">{warehouse.name}</h2>
            {!warehouse.is_active && <Badge variant="secondary">비운영</Badge>}
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm" className="h-11 sm:h-8"><Link href={`/warehouses/${warehouse.id}`}>상세와 대화</Link></Button>
          <Button variant="outline" size="sm" className="h-11 sm:h-8" onClick={() => onEdit(warehouse)} disabled={busy}><Pencil size={14} /> 수정</Button>
          <Button variant="outline" size="sm" className="h-11 text-red-700 hover:bg-red-50 hover:text-red-700 sm:h-8" onClick={() => handleDelete(warehouse)} disabled={busy}>
            <Trash2 size={14} /> 삭제
          </Button>
        </div>
      </div>

      <WarehouseHero warehouse={warehouse} locationCount={countLocations(tree)} />

      <Panel
        title="창고 구조"
        caption="위치를 누르면 거기 놓인 재고가 나옵니다"
        action={
          <Button variant="outline" size="sm" className="h-11 sm:h-8" onClick={() => setFormTarget({ parent: null })}>
            <Plus size={15} /> 구역 추가
          </Button>
        }
      >
        {tree.length === 0 ? (
          <EmptyState
            title={isPending ? '불러오는 중...' : '등록된 위치가 없습니다'}
            description={isPending ? undefined : '구역을 먼저 추가하고, 그 아래에 통로와 랙을 만드세요'}
          />
        ) : (
          <>
            <div className="hidden overflow-x-auto pb-1 md:block">
              <StructureMap warehouse={warehouse} nodes={tree} selectedId={selectedId} onSelect={setSelectedId} />
            </div>
            <div className="md:hidden"><LocationTree nodes={tree} selectedId={selectedId} onSelect={setSelectedId} /></div>
          </>
        )}
      </Panel>

      {selected && (
        <LocationInfoPanel
          location={selected}
          disabled={busy}
          onAddChild={() => setFormTarget({ parent: selected })}
          onEdit={() => setFormTarget({ edit: selected })}
          onDelete={() => removeLocation(selected)}
        />
      )}

      <LocationStockPanel
        key={`${warehouse.id}-${selectedId}`}
        warehouseId={warehouse.id}
        locationId={selectedId}
        placeName={selected ? selected.full_path ?? selected.name : warehouse.name}
      />

      {formTarget && (
        <LocationFormDialog warehouseId={warehouse.id} target={formTarget} onClose={() => setFormTarget(null)} onSaved={() => loadTree(warehouse.id)} />
      )}
    </div>
  );
}
