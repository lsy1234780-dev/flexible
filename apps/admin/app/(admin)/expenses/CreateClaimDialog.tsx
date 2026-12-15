'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import Field from '@/components/Field';
import { createClaim, type ExpenseClaim } from '@/actions/expenses';
import { cn } from '@/lib/utils';

type ClaimKind = ExpenseClaim['claim_kind'];

const KINDS: { key: ClaimKind; label: string; description: string }[] = [
  { key: 'reimbursement', label: '개인 경비', description: '내 돈으로 냈고 돌려받습니다' },
  { key: 'corporate_card', label: '법인카드', description: '영수증만 올립니다' },
];

export default function CreateClaimDialog({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<ClaimKind>('reimbursement');

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await createClaim(title, kind);
      if ('error' in res && res.error) { toast.error(res.error); return; }
      toast.success('만들었습니다. 이제 쓴 내역을 추가하세요');
      onClose();
      if ('id' in res) router.push(`/expenses/${res.id}`);
    });
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>새 경비</DialogTitle></DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <Field label="제목" htmlFor="claim-title">
            <Input id="claim-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="예) 7월 출장 경비" className="h-11 sm:h-9" />
          </Field>
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium">구분</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {KINDS.map((k) => (
                <label key={k.key} className={cn('flex cursor-pointer gap-2.5 rounded-xl border p-3', kind === k.key ? 'border-blue-700 bg-blue-50' : 'border-gray-200 hover:bg-[#f5f7fb]')}>
                  <input type="radio" name="claim-kind" checked={kind === k.key} onChange={() => setKind(k.key)} className="mt-0.5 h-4 w-4 accent-primary" />
                  <span>
                    <span className="block text-sm font-medium text-gray-900">{k.label}</span>
                    <span className="block text-[13px] break-keep text-gray-600">{k.description}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <DialogFooter>
            <Button type="button" variant="outline" className="h-11 sm:h-9" onClick={onClose}>취소</Button>
            <Button type="submit" className="h-11 sm:h-9" disabled={isPending || !title.trim()}>{isPending ? '만드는 중...' : '만들기'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
