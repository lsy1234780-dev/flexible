'use client';

import { useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import dayjs from 'dayjs';
import { Paperclip } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import AmountRows from '@/components/AmountRows';
import Field from '@/components/Field';
import { createSettlementBatch, uploadBatchProof, type ExpenseClaim } from '@/actions/expenses';
import { formatMoney } from '@/lib/money';

interface Props {
  claims: ExpenseClaim[];
  onClose: () => void;
  onDone: () => void;
}

const input = 'h-11 sm:h-9';

/** 은행에서 이체를 마친 경비를 지급한 것으로 적는다. */
export default function BatchDialog({ claims, onClose, onDone }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [title, setTitle] = useState(`${dayjs().format('YYYY년 M월')} 경비 정산`);
  const [transferDate, setTransferDate] = useState(dayjs().format('YYYY-MM-DD'));
  const [note, setNote] = useState('');
  const [proofFile, setProofFile] = useState<File | null>(null);
  const proofRef = useRef<HTMLInputElement>(null);

  const total = claims.reduce((sum, c) => sum + Number(c.total_amount), 0);

  function handleSubmit() {
    startTransition(async () => {
      let proofPath: string | null = null;
      let proofName: string | null = null;
      if (proofFile) {
        const fd = new FormData();
        fd.append('file', proofFile);
        const up = await uploadBatchProof(fd);
        if ('error' in up && up.error) { toast.error(up.error); return; }
        if ('path' in up) { proofPath = up.path ?? null; proofName = up.name ?? null; }
      }
      const res = await createSettlementBatch({ title, transferDate, note, claimIds: claims.map((c) => c.id), proofPath, proofName });
      if (res?.error) { toast.error(res.error); return; }
      toast.success(`${claims.length}건을 지급 처리했습니다. 직원에게 수령 확인을 요청합니다`);
      onDone();
      router.refresh();
    });
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md">
        <DialogHeader><DialogTitle>지급 처리</DialogTitle></DialogHeader>
        <div className="min-w-0 space-y-4">
          <div className="rounded-xl bg-[#f7f9fc] p-4">
            <AmountRows
              rows={[
                ...claims.map((c) => ({ label: `${c.user_name ?? '-'}, ${c.title}`, value: formatMoney(Number(c.total_amount)) })),
                { label: `합계 ${claims.length}건`, value: formatMoney(total), tone: 'total' as const },
              ]}
            />
          </div>
          <Field label="정산 이름" htmlFor="batch-title"><Input id="batch-title" value={title} onChange={(e) => setTitle(e.target.value)} className={input} /></Field>
          <Field label="이체일" htmlFor="batch-date"><Input id="batch-date" type="date" value={transferDate} onChange={(e) => setTransferDate(e.target.value)} className={input} /></Field>
          <Field label="이체 확인증" optional>
            <input ref={proofRef} type="file" aria-label="이체 확인증 파일" className="hidden" accept=".jpg,.jpeg,.png,.gif,.webp,.heic,.pdf" onChange={(e) => setProofFile(e.target.files?.[0] ?? null)} />
            <Button type="button" variant="outline" className="h-11 w-full min-w-0 justify-start font-normal sm:h-9" onClick={() => proofRef.current?.click()}>
              <Paperclip size={16} /> <span className="truncate">{proofFile ? proofFile.name : '이미지나 PDF 고르기'}</span>
            </Button>
          </Field>
          <Field label="메모" htmlFor="batch-note" optional><Textarea id="batch-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="예) 7월 1차 정산" /></Field>
          <p className="text-[13px] break-keep text-gray-500">직원마다 수령 확인 요청이 갑니다. 14일 동안 답이 없으면 확인 없이 마감됩니다.</p>
        </div>
        <DialogFooter>
          <Button variant="outline" className="h-11 sm:h-9" onClick={onClose}>취소</Button>
          <Button className="h-11 sm:h-9" onClick={handleSubmit} disabled={isPending || !title.trim() || !transferDate}>{isPending ? '처리 중...' : '지급 처리'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
