'use client';

import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import ModalBase from '@/components/ModalBase';
import { assignManufacturerSerialsBatch } from '@/actions/products';
import { cn } from '@/lib/utils';

interface Props {
  /** 시리얼 번호가 작은 것부터. 입력한 줄과 순서대로 짝지어진다 */
  selectedIds: string[];
  onClose: () => void;
  onDone: () => void;
}

/** 고른 시리얼에 제조사 시리얼을 한 줄에 하나씩 붙인다. */
export default function MakerSerialAssignDialog({ selectedIds, onClose, onDone }: Props) {
  const [isPending, startTransition] = useTransition();
  const [input, setInput] = useState('');
  const lines = input.split('\n').map((line) => line.trim()).filter(Boolean);
  const matched = lines.length === selectedIds.length;

  function handleAssign() {
    if (selectedIds.length === 0) return;
    if (!matched) {
      toast.error(`선택 수(${selectedIds.length})와 입력 수(${lines.length})가 일치하지 않습니다`);
      return;
    }
    startTransition(async () => {
      const result = await assignManufacturerSerialsBatch(selectedIds, lines);
      if (result.error) {
        toast.error(result.error);
      } else {
        toast.success(`${result.updated}건 제조사 시리얼 부여 완료`);
        onDone();
      }
    });
  }

  return (
    <ModalBase
      open
      onClose={onClose}
      title="제조사 시리얼 부여"
      maxWidth="sm:max-w-md"
      footer={
        <>
          <Button className="h-11 flex-1 sm:h-9" variant="outline" onClick={onClose}>취소</Button>
          <Button className="h-11 flex-1 sm:h-9" onClick={handleAssign} disabled={isPending || !matched}>{isPending ? '처리 중...' : '부여'}</Button>
        </>
      }
    >
      <div className="space-y-1.5">
        <Label htmlFor="maker-serials">한 줄에 하나씩 입력하세요</Label>
        <Textarea
          id="maker-serials"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={'시리얼1\n시리얼2\n시리얼3'}
          className="max-h-72 min-h-40"
        />
        <p className={cn('text-[13px] tabular-nums', matched ? 'text-emerald-700' : 'text-gray-500')}>
          {selectedIds.length}건 중 {lines.length}건 입력함
        </p>
      </div>
    </ModalBase>
  );
}
