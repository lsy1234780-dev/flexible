'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import Field from '@/components/Field';
import MemberSelect from '@/components/MemberSelect';
import type { WorkspaceMember } from '@/actions/chat';
import { requestClaimApproval, type ExpenseClaim } from '@/actions/expenses';
import { formatMoney } from '@/lib/money';

interface Props {
  claim: ExpenseClaim;
  itemCount: number;
  missingReceipts: number;
  members: WorkspaceMember[];
  onClose: () => void;
}

export default function RequestApprovalDialog({ claim, itemCount, missingReceipts, members, onClose }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [approverId, setApproverId] = useState('');
  const [note, setNote] = useState('');

  function handleSubmit() {
    const approver = members.find((m) => m.user_id === approverId);
    if (!approver) { toast.error('승인자를 선택하세요'); return; }
    startTransition(async () => {
      const res = await requestClaimApproval(claim.id, approver.user_id, approver.name, note);
      if (res?.error) { toast.error(res.error); return; }
      toast.success('결재를 요청했습니다');
      onClose();
      router.refresh();
    });
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>결재 요청</DialogTitle></DialogHeader>
        <div className="min-w-0 space-y-4">
          <div>
            <p className="text-xl font-semibold tracking-tight text-gray-900 tabular-nums">{formatMoney(Number(claim.total_amount))}</p>
            <p className="mt-0.5 text-[13px] break-keep text-gray-500">내역 {itemCount}건. 요청한 뒤에는 내역을 고칠 수 없습니다</p>
            {missingReceipts > 0 && <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-[13px] text-amber-800">영수증이 없는 내역이 {missingReceipts}건 있습니다</p>}
          </div>
          <Field label="승인자" htmlFor="claim-approver"><MemberSelect id="claim-approver" members={members} value={approverId} onChange={setApproverId} placeholder="승인자 선택" /></Field>
          <Field label="메모" htmlFor="claim-note" optional><Textarea id="claim-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        </div>
        <DialogFooter>
          <Button variant="outline" className="h-11 sm:h-9" onClick={onClose}>취소</Button>
          <Button className="h-11 sm:h-9" onClick={handleSubmit} disabled={isPending || !approverId}>{isPending ? '요청 중...' : '요청'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
