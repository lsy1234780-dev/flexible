'use client';

import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { createWarehouse, updateWarehouse } from '@/actions/warehouses';
import type { Warehouse } from '@/types/database';
import { WAREHOUSE_TYPES } from './warehouseTypes';

interface Props {
  /** null이면 새 창고 */
  warehouse: Warehouse | null;
  onClose: () => void;
  onSaved: () => void;
}

type TextField = 'name' | 'code' | 'address' | 'total_area' | 'usable_area' | 'manager_name' | 'manager_contact';

/** 창고 추가와 수정. 열 때마다 새로 그려서 쓴다. */
export default function WarehouseFormDialog({ warehouse, onClose, onSaved }: Props) {
  const [isPending, startTransition] = useTransition();
  const [form, setForm] = useState({
    name: warehouse?.name ?? '',
    code: warehouse?.code ?? '',
    address: warehouse?.address ?? '',
    total_area: warehouse?.total_area?.toString() ?? '',
    usable_area: warehouse?.usable_area?.toString() ?? '',
    warehouse_type: warehouse?.warehouse_type ?? 'general',
    manager_name: warehouse?.manager_name ?? '',
    manager_contact: warehouse?.manager_contact ?? '',
    memo: warehouse?.memo ?? '',
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim()) { toast.error('창고명을 입력하세요'); return; }
    if (!form.code.trim()) { toast.error('창고 코드를 입력하세요'); return; }

    startTransition(async () => {
      const payload = {
        name: form.name,
        code: form.code,
        address: form.address || undefined,
        total_area: form.total_area ? parseFloat(form.total_area) : undefined,
        usable_area: form.usable_area ? parseFloat(form.usable_area) : undefined,
        warehouse_type: form.warehouse_type,
        manager_name: form.manager_name || undefined,
        manager_contact: form.manager_contact || undefined,
        memo: form.memo || undefined,
      };
      const result = warehouse ? await updateWarehouse(warehouse.id, payload) : await createWarehouse(payload);
      if (result.error) { toast.error(result.error); return; }
      toast.success(warehouse ? '수정 완료' : '창고 생성 완료');
      onClose();
      onSaved();
    });
  }

  function renderField(key: TextField, label: string, placeholder: string, type: 'text' | 'number' = 'text') {
    return (
      <div className="space-y-1.5">
        <Label htmlFor={`wh-${key}`}>{label}</Label>
        <Input
          id={`wh-${key}`}
          type={type}
          step={type === 'number' ? 'any' : undefined}
          value={form[key]}
          onChange={(e) => setForm({ ...form, [key]: e.target.value })}
          placeholder={placeholder}
          className="h-11 sm:h-9"
        />
      </div>
    );
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
        <DialogHeader><DialogTitle>{warehouse ? '창고 수정' : '새 창고'}</DialogTitle></DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            {renderField('name', '창고명', '인천 1창고')}
            {renderField('code', '코드', 'WH-001')}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="wh-type">유형</Label>
            <Select value={form.warehouse_type} onValueChange={(v) => setForm({ ...form, warehouse_type: v })}>
              <SelectTrigger id="wh-type" className="!h-11 w-full sm:!h-9"><SelectValue /></SelectTrigger>
              <SelectContent>
                {WAREHOUSE_TYPES.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          {renderField('address', '주소', '인천광역시')}
          <div className="grid grid-cols-2 gap-3">
            {renderField('total_area', '총 면적 (m²)', '500', 'number')}
            {renderField('usable_area', '사용 가능 면적 (m²)', '400', 'number')}
            {renderField('manager_name', '관리자', '홍길동')}
            {renderField('manager_contact', '연락처', '010-1234-5678')}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="wh-memo">메모</Label>
            <Textarea id="wh-memo" value={form.memo} onChange={(e) => setForm({ ...form, memo: e.target.value })} placeholder="특이사항" rows={2} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" className="h-11 sm:h-9" onClick={onClose}>취소</Button>
            <Button type="submit" className="h-11 sm:h-9" disabled={isPending}>{isPending ? '저장 중...' : warehouse ? '저장' : '추가'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
