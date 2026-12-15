'use client';

import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import ModalBase from '@/components/ModalBase';
import { assignUnitBarcodes } from '@/actions/products';

interface Props {
  selectedIds: string[];
  defaultBarcode: string;
  onClose: () => void;
  onDone: () => void;
}

/** 고른 시리얼에 개별 바코드를 차례로 붙인다. */
export default function UnitBarcodeAssignDialog({ selectedIds, defaultBarcode, onClose, onDone }: Props) {
  const [isPending, startTransition] = useTransition();
  const [parentBarcode, setParentBarcode] = useState(defaultBarcode);

  function handleAssign() {
    if (selectedIds.length === 0) return;
    startTransition(async () => {
      const result = await assignUnitBarcodes(selectedIds, parentBarcode);
      if (result.error) {
        toast.error(result.error);
      } else {
        toast.success(`${result.updated}건 개별 바코드 부여 완료`);
        onDone();
      }
    });
  }

  return (
    <ModalBase
      open
      onClose={onClose}
      title="개별 바코드 부여"
      maxWidth="sm:max-w-md"
      footer={
        <>
          <Button className="h-11 flex-1 sm:h-9" variant="outline" onClick={onClose}>취소</Button>
          <Button className="h-11 flex-1 sm:h-9" onClick={handleAssign} disabled={isPending}>{isPending ? '처리 중...' : '부여'}</Button>
        </>
      }
    >
      <p className="mb-4 text-sm text-gray-600">고른 {selectedIds.length}건에 번호를 차례로 붙입니다.</p>
      <div className="space-y-1.5">
        <Label htmlFor="parent-barcode">앞에 붙일 바코드</Label>
        <Input id="parent-barcode" className="h-11 sm:h-9" value={parentBarcode} onChange={(e) => setParentBarcode(e.target.value)} placeholder="비워두면 자동 생성" />
        <p className="text-[13px] text-gray-500">{parentBarcode.trim() || 'UB...'}-0001, -0002 순서로 만들어집니다</p>
      </div>
    </ModalBase>
  );
}
