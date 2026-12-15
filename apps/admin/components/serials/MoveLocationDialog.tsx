'use client';

import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import ModalBase from '@/components/ModalBase';
import WarehouseLocationPicker from '@/components/WarehouseLocationPicker';
import { moveInventoryItemsBatch } from '@/actions/warehouses';

interface Props {
  selectedIds: string[];
  onClose: () => void;
  onDone: () => void;
}

/** 고른 시리얼을 다른 창고나 위치로 옮긴다. */
export default function MoveLocationDialog({ selectedIds, onClose, onDone }: Props) {
  const [isPending, startTransition] = useTransition();
  const [warehouseId, setWarehouseId] = useState<string | null>(null);
  const [locationId, setLocationId] = useState<string | null>(null);

  function handleMove() {
    if (selectedIds.length === 0 || !warehouseId) return;
    startTransition(async () => {
      const result = await moveInventoryItemsBatch(selectedIds, warehouseId, locationId);
      if (result.error) {
        toast.error(result.error);
      } else {
        toast.success(`${selectedIds.length}건 위치 변경 완료`);
        onDone();
      }
    });
  }

  return (
    <ModalBase
      open
      onClose={onClose}
      title="위치 변경"
      maxWidth="sm:max-w-md"
      footer={
        <>
          <Button className="h-11 flex-1 sm:h-9" variant="outline" onClick={onClose}>취소</Button>
          <Button className="h-11 flex-1 sm:h-9" onClick={handleMove} disabled={isPending || !warehouseId}>{isPending ? '처리 중...' : '변경'}</Button>
        </>
      }
    >
      <p className="mb-4 text-sm text-gray-600">고른 {selectedIds.length}건을 옮길 곳을 정하세요.</p>
      <WarehouseLocationPicker
        warehouseId={warehouseId}
        locationId={locationId}
        onWarehouseChange={setWarehouseId}
        onLocationChange={setLocationId}
      />
    </ModalBase>
  );
}
