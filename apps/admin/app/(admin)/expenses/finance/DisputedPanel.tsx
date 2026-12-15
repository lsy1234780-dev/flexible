'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import dayjs from 'dayjs';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import EmptyState from '@/components/EmptyState';
import Panel from '@/components/Panel';
import { renotifyAfterDispute, rollbackPayment, type ExpenseClaim } from '@/actions/expenses';
import { confirmDialog } from '@/lib/confirmDialog';
import { formatMoney } from '@/lib/money';

/** 직원이 입금에 문제가 있다고 알린 경비. */
export default function DisputedPanel({ claims }: { claims: ExpenseClaim[] }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function handleRenotify(claim: ExpenseClaim) {
    startTransition(async () => {
      const res = await renotifyAfterDispute(claim.id);
      if (res?.error) { toast.error(res.error); return; }
      toast.success('다시 알렸습니다. 확인 기한이 새로 시작됩니다');
      router.refresh();
    });
  }

  async function handleRollback(claim: ExpenseClaim) {
    if (!await confirmDialog(`「${claim.title}」 지급 처리를 취소하고 지급 대기로 되돌리시겠습니까?`)) return;
    startTransition(async () => {
      const res = await rollbackPayment(claim.id);
      if (res?.error) { toast.error(res.error); return; }
      toast.success('지급 대기로 되돌렸습니다');
      router.refresh();
    });
  }

  if (claims.length === 0) return <Panel><EmptyState title="이의제기된 경비가 없습니다" /></Panel>;

  return (
    <Panel>
      <p className="mb-4 text-[13px] break-keep text-gray-600">다시 이체했으면 재통지를, 이체 기록이 잘못됐으면 지급 취소를 누르세요.</p>
      <ul className="divide-y divide-gray-100">
        {claims.map((c) => (
          <li key={c.id} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <Link href={`/expenses/${c.id}`} className="font-medium text-gray-900 hover:underline">{c.title} <span className="tabular-nums">{formatMoney(Number(c.total_amount))}</span></Link>
              <p className="mt-0.5 text-[13px] text-gray-500">{c.user_name ?? '-'}{c.paid_at && `, ${dayjs(c.paid_at).format('M월 D일')} 이체`}</p>
              {c.dispute_note && <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm break-keep text-red-800">{c.dispute_note}</p>}
            </div>
            <div className="flex shrink-0 gap-2">
              <Button variant="outline" className="h-11 flex-1 sm:h-9 sm:flex-none" disabled={isPending} onClick={() => handleRollback(c)}>지급 취소</Button>
              <Button className="h-11 flex-1 sm:h-9 sm:flex-none" disabled={isPending} onClick={() => handleRenotify(c)}>재통지</Button>
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
