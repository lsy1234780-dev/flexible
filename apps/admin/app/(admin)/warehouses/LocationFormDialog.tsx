'use client';

import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { createLocation, updateLocation } from '@/actions/warehouses';
import { getChildType, getLocationTypeLabel } from '@/lib/warehouseUtils';
import type { WarehouseLocation } from '@/types/database';

/** 고칠 위치, 또는 새 위치가 들어갈 자리(맨 위면 parent가 null) */
export type LocationFormTarget = { edit: WarehouseLocation } | { parent: WarehouseLocation | null };

interface Props {
  warehouseId: string;
  target: LocationFormTarget;
  onClose: () => void;
  onSaved: () => void;
}

/** 창고 안 위치(구역, 통로, 랙, 층, 칸) 추가와 수정. */
export default function LocationFormDialog({ warehouseId, target, onClose, onSaved }: Props) {
  const editing = 'edit' in target ? target.edit : null;
  const parent = 'parent' in target ? target.parent : null;
  const [isPending, startTransition] = useTransition();
  const [name, setName] = useState(editing?.name ?? '');
  const [code, setCode] = useState(editing?.code ?? '');
  const [description, setDescription] = useState(editing?.description ?? '');
  const typeLabel = getLocationTypeLabel(editing?.type ?? getChildType(parent?.type ?? null) ?? 'zone');

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) { toast.error('이름을 입력하세요'); return; }
    if (!code.trim()) { toast.error('코드를 입력하세요'); return; }

    startTransition(async () => {
      if (editing) {
        const result = await updateLocation(editing.id, { name, code, description: description || undefined });
        if (result.error) { toast.error(result.error); return; }
        toast.success('수정 완료');
      } else {
        const result = await createLocation({
          warehouse_id: warehouseId,
          parent_id: parent?.id ?? null,
          name,
          code,
          description: description || undefined,
        });
        if (result.error) { toast.error(result.error); return; }
        toast.success(`${getLocationTypeLabel(result.type!)} 생성 완료`);
      }
      onClose();
      onSaved();
    });
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>{typeLabel} {editing ? '수정' : '추가'}</DialogTitle></DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          {parent && <p className="text-sm text-gray-600">{parent.full_path ?? parent.name} 아래에 만듭니다.</p>}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="loc-name">이름</Label>
              <Input id="loc-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="냉장 구역" className="h-11 sm:h-9" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="loc-code">코드</Label>
              <Input id="loc-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Z01" className="h-11 sm:h-9" />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="loc-description">설명 <span className="font-normal text-gray-500">선택</span></Label>
            <Input id="loc-description" value={description} onChange={(e) => setDescription(e.target.value)} className="h-11 sm:h-9" />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" className="h-11 sm:h-9" onClick={onClose}>취소</Button>
            <Button type="submit" className="h-11 sm:h-9" disabled={isPending}>{isPending ? '저장 중...' : editing ? '저장' : '추가'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
