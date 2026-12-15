'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import dayjs from 'dayjs';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import Field from '@/components/Field';
import { addClaimItem, type ExpenseCategory, type ExpenseClaim, type ExpenseClaimItem } from '@/actions/expenses';

type Method = ExpenseClaimItem['payment_method'];

interface Props {
  claim: ExpenseClaim;
  categories: ExpenseCategory[];
  onClose: () => void;
}

const input = 'h-11 sm:h-9';
const trigger = '!h-11 w-full min-w-0 sm:!h-9';

export default function AddItemDialog({ claim, categories, onClose }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [categoryId, setCategoryId] = useState('');
  const [amount, setAmount] = useState('');
  const [vat, setVat] = useState('');
  const [spentAt, setSpentAt] = useState(dayjs().format('YYYY-MM-DD'));
  const [merchant, setMerchant] = useState('');
  const [method, setMethod] = useState<Method>(claim.claim_kind === 'corporate_card' ? 'corporate_card' : 'personal');
  const [memo, setMemo] = useState('');

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await addClaimItem(claim.id, {
        categoryId: categoryId || null,
        amount: parseFloat(amount) || 0,
        vatAmount: vat.trim() === '' ? null : parseFloat(vat),
        spentAt,
        merchant,
        paymentMethod: method,
        memo,
      });
      if (res?.error) { toast.error(res.error); return; }
      onClose();
      router.refresh();
    });
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md">
        <DialogHeader><DialogTitle>내역 추가</DialogTitle></DialogHeader>
        <form onSubmit={handleSubmit} className="min-w-0 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="금액 (원)" htmlFor="item-amount">
              <Input id="item-amount" type="number" min={0} autoFocus value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="15000" className={input} />
            </Field>
            <Field label="부가세" htmlFor="item-vat" optional>
              <Input id="item-vat" type="number" min={0} value={vat} onChange={(e) => setVat(e.target.value)} className={input} />
            </Field>
            <Field label="사용일" htmlFor="item-date">
              <Input id="item-date" type="date" value={spentAt} onChange={(e) => setSpentAt(e.target.value)} className={input} />
            </Field>
            <Field label="항목" htmlFor="item-category" optional>
              <Select value={categoryId} onValueChange={setCategoryId}>
                <SelectTrigger id="item-category" className={trigger}><SelectValue placeholder="선택" /></SelectTrigger>
                <SelectContent>{categories.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            <Field label="사용처" htmlFor="item-merchant" optional>
              <Input id="item-merchant" value={merchant} onChange={(e) => setMerchant(e.target.value)} placeholder="예) 카카오T" className={input} />
            </Field>
            <Field label="결제수단" htmlFor="item-method">
              <Select value={method} onValueChange={(v) => setMethod(v as Method)}>
                <SelectTrigger id="item-method" className={trigger}><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="personal">개인</SelectItem>
                  <SelectItem value="corporate_card">법인카드</SelectItem>
                </SelectContent>
              </Select>
            </Field>
          </div>
          <Field label="메모" htmlFor="item-memo" optional>
            <Input id="item-memo" value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="예) 고객사 미팅 이동" className={input} />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" className="h-11 sm:h-9" onClick={onClose}>취소</Button>
            <Button type="submit" className="h-11 sm:h-9" disabled={isPending || !amount}>{isPending ? '추가 중...' : '추가'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
