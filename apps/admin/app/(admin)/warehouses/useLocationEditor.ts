'use client';

import { useCallback, useState, useTransition } from 'react';
import { toast } from 'sonner';
import { deleteLocation, getLocationTree } from '@/actions/warehouses';
import { confirmDialog } from '@/lib/confirmDialog';
import type { WarehouseLocation } from '@/types/database';
import type { LocationFormTarget } from './LocationFormDialog';
import { findLocation, type LocationNode } from './warehouseTypes';

/** 위치 구조를 불러오고, 고르고, 지우는 일을 구조 화면과 상세 화면이 같이 쓴다. */
export function useLocationEditor(initialTree: LocationNode[]) {
  const [isPending, startTransition] = useTransition();
  const [tree, setTree] = useState<LocationNode[]>(initialTree);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [formTarget, setFormTarget] = useState<LocationFormTarget | null>(null);

  const loadTree = useCallback((warehouseId: string) => {
    startTransition(async () => {
      const data = await getLocationTree(warehouseId);
      setTree(data as unknown as LocationNode[]);
    });
  }, []);

  async function removeLocation(loc: WarehouseLocation) {
    if (!await confirmDialog(`"${loc.name}" (${loc.code})을 삭제하시겠습니까?`)) return;
    startTransition(async () => {
      const result = await deleteLocation(loc.id);
      if (result.error) { toast.error(result.error); return; }
      toast.success('삭제 완료');
      setSelectedId(null);
      loadTree(loc.warehouse_id);
    });
  }

  return {
    isPending, tree, loadTree, removeLocation,
    selectedId, setSelectedId, selected: findLocation(tree, selectedId),
    formTarget, setFormTarget,
  };
}
