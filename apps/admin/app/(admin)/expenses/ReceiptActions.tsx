'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import NoteDialog from '@/components/NoteDialog';
import { confirmReceiptMoney, disputeReceipt } from '@/actions/expenses';

/** 입금된 돈을 받았는지 답하는 두 버튼. */
export default function ReceiptActions({ claimId }: { claimId: string }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [disputing, setDisputing] = useState(false);

  function handleConfirm() {
    startTransition(async () => {
      const res = await confirmReceiptMoney(claimId);
      if (res?.error) { toast.error(res.error); return; }
      toast.success('수령 확인되었습니다');
      router.refresh();
    });
  }

  function handleDispute(note: string) {
    startTransition(async () => {
      const res = await disputeReceipt(claimId, note);
      if (res?.error) { toast.error(res.error); return; }
      toast.success('이의제기가 접수되었습니다. 담당자에게 알림이 갑니다');
      setDisputing(false);
      router.refresh();
    });
  }

  return (
    <div className="flex gap-2">
      <Button className="h-11 flex-1 sm:h-9 sm:flex-none" disabled={isPending} onClick={handleConfirm}>받았습니다</Button>
      <Button variant="outline" className="h-11 flex-1 sm:h-9 sm:flex-none" disabled={isPending} onClick={() => setDisputing(true)}>이의제기</Button>
      {disputing && (
        <NoteDialog
          title="이의제기"
          description="입금이 안 됐거나 금액이 다르면 알려 주세요. 담당자가 확인하고 다시 처리합니다."
          placeholder="예) 아직 입금이 확인되지 않았습니다"
          submitLabel="보내기"
          required
          pending={isPending}
          onSubmit={handleDispute}
          onClose={() => setDisputing(false)}
        />
      )}
    </div>
  );
}
