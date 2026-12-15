'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import dayjs from 'dayjs';
import { Check, Copy } from 'lucide-react';
import { toast } from 'sonner';
import { createInvite, revokeInvite, type WorkspaceInvite } from '@/actions/invites';
import EmptyState from '@/components/EmptyState';
import Panel from '@/components/Panel';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { confirmDialog } from '@/lib/confirmDialog';
import { cn } from '@/lib/utils';

// 워크스페이스 초대코드 관리 — 직원이 /join 에서 이 코드로 합류한다.
interface Props {
  invites: WorkspaceInvite[];
  joinUrl: string; // 예: https://app.example.com/join
}

function inviteStatus(inv: WorkspaceInvite): { label: string; active: boolean } {
  if (inv.revoked_at) return { label: '회수됨', active: false };
  if (dayjs(inv.expires_at).isBefore(dayjs())) return { label: '기한 지남', active: false };
  if (inv.max_uses !== null && inv.used_count >= inv.max_uses) return { label: '모두 사용', active: false };
  return { label: '사용 가능', active: true };
}

export default function InviteCodesCard({ invites, joinUrl }: Props) {
  const router = useRouter();
  const [expiresDays, setExpiresDays] = useState(7);
  const [copied, setCopied] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleCreate() {
    startTransition(async () => {
      const result = await createInvite({ expiresDays, maxUses: null });
      if (result.error) { toast.error(result.error); return; }
      toast.success('초대코드를 발급했습니다');
      router.refresh();
    });
  }

  async function handleRevoke(inv: WorkspaceInvite) {
    if (!await confirmDialog(`초대코드 ${inv.code}를 회수하시겠습니까?\n이 코드로는 더 이상 합류할 수 없습니다. 이미 합류한 직원은 그대로입니다.`)) return;
    startTransition(async () => {
      const result = await revokeInvite(inv.id);
      if (result.error) toast.error(result.error);
      router.refresh();
    });
  }

  async function handleCopy(code: string) {
    // 코드만이 아니라 "합류 링크 + 코드" 를 복사 — 받은 직원이 바로 따라할 수 있게
    await navigator.clipboard.writeText(`${joinUrl} 에 접속해서 초대코드 ${code} 를 입력하세요.`);
    setCopied(code);
    setTimeout(() => setCopied(null), 1500);
  }

  return (
    <Panel
      title="초대코드"
      action={(
        <div className="flex items-center gap-2">
          <select aria-label="초대코드 유효 기간" value={expiresDays} onChange={(e) => setExpiresDays(Number(e.target.value))} className="h-11 rounded-md border border-input bg-white px-3 text-sm sm:h-9">
            <option value={7}>7일 동안</option>
            <option value={30}>30일 동안</option>
          </select>
          <Button className="h-11 sm:h-9" onClick={handleCreate} disabled={isPending}>코드 발급</Button>
        </div>
      )}
    >
      <p className="text-sm break-words text-gray-600">직원이 {joinUrl} 에서 코드를 입력하면 이 회사에 합류합니다.</p>
      {invites.length === 0 ? (
        <EmptyState title="발급한 초대코드가 없습니다" />
      ) : (
        <ul className="mt-3 divide-y divide-gray-100 border-t border-gray-100">
          {invites.map((inv) => {
            const status = inviteStatus(inv);
            return (
              <li key={inv.id} className="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-1 py-2">
                <span className={cn('font-semibold tracking-wide tabular-nums', status.active ? 'text-gray-900' : 'text-gray-500')}>{inv.code}</span>
                <Badge variant={status.active ? 'success' : 'secondary'}>{status.label}</Badge>
                <span className="text-[13px] text-gray-500">{dayjs(inv.expires_at).format('YYYY.MM.DD')}까지, {inv.used_count}명 합류</span>
                {status.active && (
                  <span className="ml-auto flex items-center gap-1">
                    <Button variant="outline" className="h-11 sm:h-8" onClick={() => handleCopy(inv.code)}>
                      {copied === inv.code ? <Check size={15} /> : <Copy size={15} />}
                      {copied === inv.code ? '복사됨' : '안내문 복사'}
                    </Button>
                    <Button variant="ghost" className="h-11 text-gray-600 hover:bg-red-50 hover:text-red-700 sm:h-8" onClick={() => handleRevoke(inv)} disabled={isPending}>회수</Button>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
