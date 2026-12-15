'use client';

import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import dayjs from 'dayjs';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import Field from '@/components/Field';
import MemberSelect from '@/components/MemberSelect';
import type { WorkspaceMember } from '@/actions/chat';
import { getTeamLeaves, previewLeaveDays, requestLeave, type LeaveType, type TeamLeaveItem } from '@/actions/leaves';
import { formatLeavePeriod } from './leavePeriod';

interface Props {
  types: LeaveType[];
  members: WorkspaceMember[];
  onClose: () => void;
}

const input = 'h-11 sm:h-9';

/** 휴가 신청. 같은 기간에 이미 쉬는 팀원을 보여줘 다 같이 비는 날을 막는다. */
export default function RequestLeaveDialog({ types, members, onClose }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [typeId, setTypeId] = useState(types[0]?.id ?? '');
  const [startDate, setStartDate] = useState(dayjs().format('YYYY-MM-DD'));
  const [endDate, setEndDate] = useState(dayjs().format('YYYY-MM-DD'));
  const [reason, setReason] = useState('');
  const [approverId, setApproverId] = useState('');
  const [days, setDays] = useState<number | null>(null);
  const [conflicts, setConflicts] = useState<TeamLeaveItem[]>([]);

  const validRange = !!startDate && !!endDate && !dayjs(endDate).isBefore(dayjs(startDate));

  useEffect(() => {
    if (!typeId || !validRange) return;
    let stale = false;
    previewLeaveDays(startDate, endDate, typeId).then((d) => { if (!stale) setDays(d); }).catch(() => {});
    getTeamLeaves(startDate, endDate).then((items) => { if (!stale) setConflicts(items); }).catch(() => {});
    return () => { stale = true; };
  }, [typeId, startDate, endDate, validRange]);

  function handleSubmit() {
    const approver = members.find((m) => m.user_id === approverId);
    if (!typeId) { toast.error('휴가 종류를 선택하세요'); return; }
    if (!approver) { toast.error('승인자를 선택하세요'); return; }
    startTransition(async () => {
      const res = await requestLeave({ leaveTypeId: typeId, startDate, endDate, reason, approverId: approver.user_id, approverName: approver.name });
      if (res?.error) { toast.error(res.error); return; }
      toast.success('휴가를 신청했습니다. 승인자에게 알림이 갑니다');
      onClose();
      router.refresh();
    });
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md">
        <DialogHeader><DialogTitle>휴가 신청</DialogTitle></DialogHeader>
        <div className="min-w-0 space-y-4">
          <Field label="종류" htmlFor="leave-type">
            <Select value={typeId} onValueChange={setTypeId}>
              <SelectTrigger id="leave-type" className="!h-11 w-full sm:!h-9"><SelectValue placeholder="휴가 종류" /></SelectTrigger>
              <SelectContent>
                {types.map((t) => <SelectItem key={t.id} value={t.id}>{t.deducts_annual ? t.name : `${t.name} (연차에서 빠지지 않음)`}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="시작일" htmlFor="leave-start"><Input id="leave-start" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className={input} /></Field>
            <Field label="종료일" htmlFor="leave-end"><Input id="leave-end" type="date" min={startDate} value={endDate} onChange={(e) => setEndDate(e.target.value)} className={input} /></Field>
          </div>
          {!validRange ? (
            <p className="text-sm text-red-700">종료일이 시작일보다 빠릅니다</p>
          ) : days !== null && (
            <p className="text-sm text-gray-700"><span className="font-semibold text-gray-900">{days}일</span> 쉽니다. 주말과 공휴일은 뺐습니다</p>
          )}
          {validRange && conflicts.length > 0 && (
            <div className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
              <p className="font-medium">같은 기간에 쉬는 팀원이 있습니다</p>
              <ul className="mt-1 space-y-0.5 text-[13px]">
                {conflicts.map((c) => (
                  <li key={c.id}>{c.user_name ?? '팀원'}, {c.type_name} {formatLeavePeriod(c.start_date, c.end_date)}{c.status === 'pending' && ' (승인 대기)'}</li>
                ))}
              </ul>
            </div>
          )}
          <Field label="승인자" htmlFor="leave-approver"><MemberSelect id="leave-approver" members={members} value={approverId} onChange={setApproverId} placeholder="승인자 선택" /></Field>
          <Field label="사유" htmlFor="leave-reason" optional><Textarea id="leave-reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="예) 개인 사유" /></Field>
        </div>
        <DialogFooter>
          <Button variant="outline" className="h-11 sm:h-9" onClick={onClose}>취소</Button>
          <Button className="h-11 sm:h-9" onClick={handleSubmit} disabled={isPending || !validRange || !approverId}>{isPending ? '신청 중...' : '신청'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
