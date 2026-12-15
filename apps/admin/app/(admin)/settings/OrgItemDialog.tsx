'use client';

import { useState } from 'react';
import Field from '@/components/Field';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';

export interface OrgItem { id: string; label: string; order: number }

interface OrgItemDialogProps {
  kind: '부서' | '직급';
  orderLabel: string;
  initial: OrgItem;
  isNew: boolean;
  pending: boolean;
  onSave: (item: OrgItem) => void;
  onClose: () => void;
}

/** 부서나 직급 하나를 추가하거나 고치는 창. */
export default function OrgItemDialog({ kind, orderLabel, initial, isNew, pending, onSave, onClose }: OrgItemDialogProps) {
  const [item, setItem] = useState(initial);
  const validId = /^[a-z][a-z0-9_]*$/.test(item.id);

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader><DialogTitle>{kind} {isNew ? '추가' : '수정'}</DialogTitle></DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => { e.preventDefault(); onSave({ ...item, label: item.label.trim() }); }}
        >
          <Field label="이름" htmlFor="org-label">
            <Input id="org-label" autoFocus value={item.label} onChange={(e) => setItem({ ...item, label: e.target.value })} placeholder={kind === '부서' ? '예: 마케팅' : '예: 인턴'} className="h-11 sm:h-9" />
          </Field>
          <Field label="영문 ID" htmlFor="org-id">
            <Input
              id="org-id"
              value={item.id}
              disabled={!isNew}
              onChange={(e) => setItem({ ...item, id: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '') })}
              placeholder={kind === '부서' ? '예: marketing' : '예: intern'}
              className="h-11 sm:h-9"
            />
            <p className="text-[13px] break-keep text-gray-500">
              {isNew ? '영문 소문자로 시작하고, 숫자와 밑줄을 쓸 수 있습니다. 만든 뒤에는 바꿀 수 없습니다.' : '만든 뒤에는 바꿀 수 없습니다.'}
            </p>
          </Field>
          <Field label={orderLabel} htmlFor="org-order">
            <Input id="org-order" type="number" value={item.order} onChange={(e) => setItem({ ...item, order: Number(e.target.value) })} className="h-11 sm:h-9" />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" className="h-11 sm:h-9" onClick={onClose}>취소</Button>
            <Button type="submit" className="h-11 sm:h-9" disabled={pending || !item.label.trim() || !validId}>{pending ? '저장 중...' : '저장'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
