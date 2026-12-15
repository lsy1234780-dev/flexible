'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import dayjs from 'dayjs';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import MemberSelect from '@/components/MemberSelect';
import Panel from '@/components/Panel';
import type { WorkspaceMember } from '@/actions/chat';
import { grantExpenseManager, revokeExpenseManager, type ExpenseManagerRow } from '@/actions/expenses';
import { confirmDialog } from '@/lib/confirmDialog';

interface Props {
  managers: ExpenseManagerRow[];
  members: WorkspaceMember[];
}

/** 정산 화면을 볼 수 있는 재무 담당자. */
export default function ManagersPanel({ managers, members }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [memberId, setMemberId] = useState('');
  const candidates = members.filter((m) => !managers.some((g) => g.user_id === m.user_id));

  function handleGrant() {
    startTransition(async () => {
      const res = await grantExpenseManager(memberId);
      if (res?.error) { toast.error(res.error); return; }
      toast.success('재무 담당 권한을 부여했습니다');
      setMemberId('');
      router.refresh();
    });
  }

  async function handleRevoke(manager: ExpenseManagerRow) {
    if (!await confirmDialog(`${manager.name} 님의 재무 담당 권한을 회수하시겠습니까?`)) return;
    startTransition(async () => {
      const res = await revokeExpenseManager(manager.user_id);
      if (res?.error) { toast.error(res.error); return; }
      toast.success('권한을 회수했습니다');
      router.refresh();
    });
  }

  return (
    <Panel title="재무 담당자" className="max-w-2xl">
      <p className="mb-4 text-[13px] break-keep text-gray-600">담당자만 이 화면과 팀원의 경비 금액, 사용처를 볼 수 있습니다. 워크스페이스 소유자는 언제든 담당자를 지정할 수 있습니다.</p>
      <div className="flex gap-2">
        <div className="min-w-0 flex-1"><MemberSelect label="담당자로 지정할 팀원" members={candidates} value={memberId} onChange={setMemberId} /></div>
        <Button className="h-11 sm:h-9" onClick={handleGrant} disabled={isPending || !memberId}>권한 주기</Button>
      </div>
      {managers.length === 0 ? (
        <p className="py-8 text-center text-sm text-gray-500">아직 지정된 담당자가 없습니다</p>
      ) : (
        <ul className="mt-3 divide-y divide-gray-100">
          {managers.map((m) => (
            <li key={m.user_id} className="flex items-center justify-between gap-3 py-2.5">
              <div className="min-w-0">
                <p className="text-sm font-medium text-gray-900">{m.name}</p>
                <p className="mt-0.5 text-[13px] text-gray-500">{dayjs(m.created_at).format('YYYY.MM.DD')}{m.granted_by_name && `, ${m.granted_by_name} 님이 지정`}</p>
              </div>
              <Button variant="ghost" size="sm" className="-mr-2 h-11 text-gray-600 hover:bg-red-50 hover:text-red-700 sm:h-8" disabled={isPending} onClick={() => handleRevoke(m)}>회수</Button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
