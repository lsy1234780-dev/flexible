'use client';

import { Plus } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import DetailHeader from '@/components/DetailHeader';
import EmptyState from '@/components/EmptyState';
import Panel from '@/components/Panel';
import RecordThread from '@/components/RecordThread';
import ShareToChat from '@/components/ShareToChat';
import type { Warehouse } from '@/types/database';
import LocationFormDialog from '../LocationFormDialog';
import LocationInfoPanel from '../LocationInfoPanel';
import LocationStockPanel from '../LocationStockPanel';
import LocationTree from '../LocationTree';
import { useLocationEditor } from '../useLocationEditor';
import WarehouseHero from '../WarehouseHero';
import { countLocations, type LocationNode } from '../warehouseTypes';

interface Props {
  warehouse: Warehouse;
  initialLocationTree: LocationNode[];
}

export default function WarehouseDetailClient({ warehouse, initialLocationTree }: Props) {
  const { isPending, tree, loadTree, removeLocation, selectedId, setSelectedId, selected, formTarget, setFormTarget } = useLocationEditor(initialLocationTree);
  const locationCount = countLocations(tree);

  return (
    <div className="space-y-5">
      <DetailHeader
        backHref="/warehouses"
        backLabel="창고 관리"
        title={warehouse.name}
        badges={<Badge variant={warehouse.is_active ? 'success' : 'secondary'}>{warehouse.is_active ? '운영중' : '비운영'}</Badge>}
        meta={warehouse.code}
      >
        <ShareToChat entityType="warehouse" entityId={warehouse.id} label={warehouse.name} />
      </DetailHeader>

      <WarehouseHero warehouse={warehouse} locationCount={locationCount} />

      <div className="grid gap-5 lg:grid-cols-[340px_minmax(0,1fr)]">
        <Panel
          title="위치"
          caption={locationCount > 0 ? `${locationCount}곳` : undefined}
          className="self-start"
          action={
            <Button variant="outline" size="sm" className="h-11 sm:h-8" onClick={() => setFormTarget({ parent: null })}>
              <Plus size={15} /> 구역 추가
            </Button>
          }
        >
          {tree.length === 0 ? (
            <EmptyState title="등록된 위치가 없습니다" description="구역을 먼저 추가하고, 그 아래에 통로와 랙을 만드세요" />
          ) : (
            <LocationTree nodes={tree} selectedId={selectedId} onSelect={setSelectedId} />
          )}
        </Panel>

        <div className="min-w-0 space-y-5">
          {selected && (
            <LocationInfoPanel
              location={selected}
              disabled={isPending}
              onAddChild={() => setFormTarget({ parent: selected })}
              onEdit={() => setFormTarget({ edit: selected })}
              onDelete={() => removeLocation(selected)}
            />
          )}
          <LocationStockPanel
            key={selectedId}
            warehouseId={warehouse.id}
            locationId={selectedId}
            placeName={selected ? selected.full_path ?? selected.name : warehouse.name}
          />
          <Panel>
            <RecordThread entityType="warehouse" entityId={warehouse.id} entityLabel={warehouse.name} />
          </Panel>
        </div>
      </div>

      {formTarget && (
        <LocationFormDialog warehouseId={warehouse.id} target={formTarget} onClose={() => setFormTarget(null)} onSaved={() => loadTree(warehouse.id)} />
      )}
    </div>
  );
}
