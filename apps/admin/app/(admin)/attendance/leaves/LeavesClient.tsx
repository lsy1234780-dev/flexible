'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { type ColumnDef } from '@tanstack/react-table';
import dayjs from 'dayjs';
import { Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/ui/data-table';
import HeroPanel from '@/components/HeroPanel';
import NoteDialog from '@/components/NoteDialog';
import Panel from '@/components/Panel';
import { decideApproval, type Approval } from '@/actions/approvals';
import type { WorkspaceMember } from '@/actions/chat';
import { cancelLeaveRequest, type LeaveBalance, type LeaveRequest, type LeaveType } from '@/actions/leaves';
import { confirmDialog } from '@/lib/confirmDialog';
import { formatLeavePeriod } from './leavePeriod';
import RequestLeaveDialog from './RequestLeaveDialog';

interface Props {
  types: LeaveType[];
  balance: LeaveBalance;
  requests: LeaveRequest[];
  leaveApprovals: Approval[];
  members: WorkspaceMember[];
}

const STATUS: Record<LeaveRequest['status'], { label: string; variant: 'warning' | 'success' | 'destructive' | 'secondary' }> = {
  pending: { label: '승인 대기', variant: 'warning' },
  approved: { label: '승인', variant: 'success' },
  rejected: { label: '반려', variant: 'destructive' },
  cancelled: { label: '취소', variant: 'secondary' },
};

function StatusBadge({ request }: { request: LeaveRequest }) {
  return <Badge variant={STATUS[request.status].variant}>{STATUS[request.status].label}</Badge>;
}

/** 부여는 관리자가 입력한 값이다. 법정 연차를 계산한 것처럼 보이지 않게 이름에 밝힌다. */
function BalanceBar({ balance }: { balance: LeaveBalance }) {
  const usedPercent = balance.granted > 0 ? Math.min(100, (balance.used / balance.granted) * 100) : 0;
  return (
    <div className="w-full lg:max-w-md">
      <span aria-hidden className="block h-2.5 overflow-hidden rounded-full bg-white/15">
        <span className="block h-full rounded-full bg-white" style={{ width: `${usedPercent}%` }} />
      </span>
      <div className="mt-2.5 flex justify-between gap-4 text-[13px] text-blue-100 tabular-nums">
        <span>사용 {balance.used}일 (승인 기준)</span>
        <span>부여 {balance.granted}일 (관리자 입력)</span>
      </div>
    </div>
  );
}

export default function LeavesClient({ types, balance, requests, leaveApprovals, members }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [requesting, setRequesting] = useState(false);
  const [rejecting, setRejecting] = useState<Approval | null>(null);

  async function handleCancel(id: string) {
    if (!await confirmDialog('이 신청을 취소하시겠습니까?')) return;
    startTransition(async () => {
      const res = await cancelLeaveRequest(id);
      if (res?.error) { toast.error(res.error); return; }
      toast.success('취소되었습니다');
      router.refresh();
    });
  }

  function decide(approval: Approval, decision: 'approved' | 'rejected', note: string) {
    startTransition(async () => {
      const res = await decideApproval(approval.id, decision, note);
      if (res?.error) { toast.error(res.error); return; }
      toast.success(decision === 'approved' ? '승인했습니다' : '반려했습니다');
      setRejecting(null);
      router.refresh();
    });
  }

  function renderCancel(request: LeaveRequest) {
    if (request.status !== 'pending') return null;
    return (
      <Button variant="ghost" size="sm" className="h-11 text-gray-600 hover:bg-red-50 hover:text-red-700 sm:h-8" disabled={isPending} onClick={() => handleCancel(request.id)}>
        신청 취소
      </Button>
    );
  }

  const columns: ColumnDef<LeaveRequest, unknown>[] = [
    { id: 'type', accessorFn: (r) => r.leave_types?.name ?? '휴가', header: '종류', cell: ({ row }) => <span className="font-medium text-gray-900">{row.original.leave_types?.name ?? '휴가'}</span> },
    { accessorKey: 'start_date', header: '기간', cell: ({ row }) => <span className="text-gray-700 tabular-nums">{formatLeavePeriod(row.original.start_date, row.original.end_date)}</span> },
    { accessorKey: 'days', header: '일수', cell: ({ row }) => <span className="text-gray-600 tabular-nums">{row.original.days}일</span> },
    { accessorKey: 'reason', header: '사유', enableSorting: false, cell: ({ row }) => <span className="block max-w-72 truncate text-gray-600">{row.original.reason || '-'}</span> },
    { accessorKey: 'status', header: '상태', cell: ({ row }) => <StatusBadge request={row.original} /> },
    { id: 'cancel', header: () => <span className="sr-only">취소</span>, enableSorting: false, cell: ({ row }) => <div className="flex h-8 items-center justify-end">{renderCancel(row.original)}</div> },
  ];

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight text-gray-900 sm:text-2xl">휴가</h1>
        <Button className="h-11 sm:h-9" onClick={() => setRequesting(true)}><Plus size={16} /> 휴가 신청</Button>
      </div>

      <HeroPanel
        label={balance.remaining < 0 ? '부여보다 더 쓴 휴가' : '남은 휴가'}
        headline={`${Math.abs(balance.remaining)}일`}
        note={balance.granted > 0 ? `${balance.year}년 기준` : '아직 부여된 휴가가 없습니다. 관리자에게 문의하세요'}
      >
        {balance.granted > 0 && <BalanceBar balance={balance} />}
      </HeroPanel>

      {leaveApprovals.length > 0 && (
        <Panel title="내가 승인할 휴가" caption={`${leaveApprovals.length}건`}>
          <ul className="divide-y divide-gray-100">
            {leaveApprovals.map((a) => (
              <li key={a.id} className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="font-medium text-gray-900">{a.entity_label}</p>
                  {a.note && <p className="mt-0.5 text-sm break-keep text-gray-700">{a.note}</p>}
                  <p className="mt-0.5 text-[13px] text-gray-500 tabular-nums">{a.requested_by_name}, {dayjs(a.created_at).format('MM.DD HH:mm')} 요청</p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <Button variant="outline" className="h-11 flex-1 sm:h-9 sm:flex-none" disabled={isPending} onClick={() => setRejecting(a)}>반려</Button>
                  <Button className="h-11 flex-1 sm:h-9 sm:flex-none" disabled={isPending} onClick={() => decide(a, 'approved', '')}>승인</Button>
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <Panel title="내 신청" caption={`${balance.year}년, ${requests.length}건`} flush>
        <DataTable
          columns={columns}
          data={requests}
          emptyMessage="아직 신청한 휴가가 없습니다"
          renderCard={(r) => (
            <div>
              <div className="flex items-center justify-between gap-3">
                <span className="font-medium text-gray-900">{r.leave_types?.name ?? '휴가'} {r.days}일</span>
                <StatusBadge request={r} />
              </div>
              <div className="flex items-center justify-between gap-3">
                <p className="mt-0.5 min-w-0 truncate text-[13px] text-gray-500">{[formatLeavePeriod(r.start_date, r.end_date), r.reason].filter(Boolean).join(', ')}</p>
                <div className="-mr-3 shrink-0">{renderCancel(r)}</div>
              </div>
            </div>
          )}
        />
      </Panel>

      {requesting && <RequestLeaveDialog types={types} members={members} onClose={() => setRequesting(false)} />}
      {rejecting && (
        <NoteDialog title="반려 사유" description={rejecting.entity_label ?? undefined} placeholder="반려하는 이유를 적어 주세요" submitLabel="반려" destructive pending={isPending} onSubmit={(note) => decide(rejecting, 'rejected', note)} onClose={() => setRejecting(null)} />
      )}
    </div>
  );
}
