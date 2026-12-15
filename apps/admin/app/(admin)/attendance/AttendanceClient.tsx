'use client';

// 내 근태 — 출퇴근 버튼 + 이번주 집계 + 월 캘린더.
// 원칙: 기록과 산수만 보여준다. "초과"는 회사 설정 임계에 대한 알림이지 위반 판정이 아니다.

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import dayjs, { type Dayjs } from 'dayjs';
import { toast } from 'sonner';
import { LogIn, LogOut, RotateCcw, AlertTriangle, Plus, CheckCircle2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import MonthCalendar, { CALENDAR_TONE, DAY_LABELS, type CalendarItem } from '@/components/MonthCalendar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  clockIn, clockOut, getMyMonthRecords, getHolidays,
  type AttendancePolicy, type AttendanceRecord, type WeeklySummary,
} from '@/actions/attendance';
import { getMyLeaveRequests, type LeaveRequest } from '@/actions/leaves';
import { requestOvertime, cancelOvertime, type OvertimeRequest } from '@/actions/overtime';
import { decideApproval, type Approval } from '@/actions/approvals';
import type { WorkspaceMember } from '@/actions/chat';
import { confirmDialog } from '@/lib/confirmDialog';

const OT_STATUS_BADGE: Record<OvertimeRequest['status'], { label: string; cls: string }> = {
  pending: { label: '대기', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  approved: { label: '승인', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  rejected: { label: '반려', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  cancelled: { label: '취소', cls: 'bg-gray-50 text-gray-500 border-gray-200' },
};

const WORK_TYPE_LABEL: Record<string, string> = { office: '사무실', remote: '재택', field: '외근' };

function fmtMinutes(min: number | null | undefined): string {
  if (min == null) return '-';
  const hours = Math.floor(min / 60);
  const minutes = min % 60;
  if (!hours) return `${minutes}분`;
  return minutes ? `${hours}시간 ${minutes}분` : `${hours}시간`;
}

interface Props {
  policy: AttendancePolicy;
  initialToday: AttendanceRecord | null;
  initialMonthRecords: AttendanceRecord[];
  initialWeekly: WeeklySummary;
  initialHolidays: { id: string; holiday_date: string; name: string }[];
  initialLeaves: LeaveRequest[];
  myOvertime: OvertimeRequest[];
  overtimeApprovals: Approval[];
  members: WorkspaceMember[];
}

export default function AttendanceClient({
  policy, initialToday, initialMonthRecords, initialWeekly, initialHolidays, initialLeaves,
  myOvertime, overtimeApprovals, members,
}: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [workType, setWorkType] = useState<'office' | 'remote' | 'field'>('office');
  const [month, setMonth] = useState(dayjs().startOf('month'));
  const [selectedDate, setSelectedDate] = useState(dayjs().format('YYYY-MM-DD'));
  const [records, setRecords] = useState(initialMonthRecords);
  const [holidays, setHolidays] = useState(initialHolidays);
  const [leaves, setLeaves] = useState(initialLeaves);

  // 초과근무 신청 폼
  const [otOpen, setOtOpen] = useState(false);
  const [otDate, setOtDate] = useState(dayjs().format('YYYY-MM-DD'));
  const [otStart, setOtStart] = useState(policy.standard_end.slice(0, 5));
  const [otEnd, setOtEnd] = useState('21:00');
  const [otReason, setOtReason] = useState('');
  const [otApproverId, setOtApproverId] = useState('');

  // 반려 다이얼로그 (초과근무 승인용)
  const [decideTarget, setDecideTarget] = useState<Approval | null>(null);
  const [decisionNote, setDecisionNote] = useState('');

  function submitOvertime() {
    const approver = members.find((m) => m.user_id === otApproverId);
    if (!approver) { toast.error('승인자를 선택하세요'); return; }
    startTransition(async () => {
      const res = await requestOvertime({
        workDate: otDate,
        startTime: otStart,
        endTime: otEnd,
        reason: otReason,
        approverId: approver.user_id,
        approverName: approver.name,
      });
      if (res?.error) { toast.error(res.error); return; }
      toast.success('초과근무를 신청했습니다 — 승인자에게 알림이 전송되었습니다');
      setOtOpen(false);
      router.refresh();
    });
  }

  async function cancelOt(id: string) {
    if (!await confirmDialog('이 신청을 취소하시겠습니까?')) return;
    startTransition(async () => {
      const res = await cancelOvertime(id);
      if (res?.error) { toast.error(res.error); return; }
      toast.success('취소되었습니다');
      router.refresh();
    });
  }

  function decideOt(approval: Approval, decision: 'approved' | 'rejected', note: string) {
    startTransition(async () => {
      const res = await decideApproval(approval.id, decision, note);
      if (res?.error) { toast.error(res.error); return; }
      toast.success(decision === 'approved' ? '승인했습니다' : '반려했습니다');
      setDecideTarget(null);
      setDecisionNote('');
      router.refresh();
    });
  }

  const today = initialToday;
  const weekly = initialWeekly;

  function handleClockIn() {
    startTransition(async () => {
      const res = await clockIn(workType);
      if (res?.error) { toast.error(res.error); return; }
      toast.success(hasStarted ? '재출근 처리되었습니다' : '출근 처리되었습니다');
      router.refresh();
    });
  }

  async function handleClockOut() {
    if (!await confirmDialog('퇴근 처리하시겠습니까? (필요하면 재출근할 수 있습니다)')) return;
    startTransition(async () => {
      const res = await clockOut();
      if (res?.error) { toast.error(res.error); return; }
      toast.success('퇴근 처리되었습니다');
      router.refresh();
    });
  }

  function showMonth(next: Dayjs) {
    setMonth(next);
    // 이번 달이면 오늘, 다른 달이면 1일을 선택해 둔다
    setSelectedDate((next.isSame(dayjs(), 'month') ? dayjs() : next).format('YYYY-MM-DD'));
    startTransition(async () => {
      const [recs, hols, lvs] = await Promise.all([
        getMyMonthRecords(next.year(), next.month() + 1),
        getHolidays(next.year()),
        getMyLeaveRequests(next.year()),
      ]);
      setRecords(recs);
      setHolidays(hols);
      setLeaves(lvs.filter((l) => l.status === 'approved'));
    });
  }

  function openOvertimeForm() {
    setOtDate(dayjs().format('YYYY-MM-DD'));
    setOtStart(policy.standard_end.slice(0, 5));
    setOtEnd('21:00');
    setOtReason('');
    setOtApproverId('');
    setOtOpen(true);
  }

  // ─── 캘린더 데이터 ───
  const holidayMap = new Map(holidays.map((h) => [h.holiday_date, h.name]));
  const recordMap = new Map(records.map((r) => [r.work_date, r]));
  if (today) recordMap.set(today.work_date, today); // 방금 누른 출퇴근이 캘린더에도 바로 보이도록
  function leaveOn(date: string): LeaveRequest | undefined {
    return leaves.find((l) => l.start_date <= date && date <= l.end_date);
  }

  // 반려·취소된 초과근무는 캘린더에 올리지 않는다 (신청 목록에서는 보인다)
  const overtimeOn = (date: string) =>
    myOvertime.filter((o) => o.work_date === date && (o.status === 'pending' || o.status === 'approved'));
  const workedLabel = (record: AttendanceRecord) =>
    record.session_start_at || record.worked_minutes == null ? '근무 중' : fmtMinutes(record.worked_minutes);

  function itemsOn(date: string): CalendarItem[] {
    const items: CalendarItem[] = [];
    const leave = leaveOn(date);
    const record = recordMap.get(date);
    if (leave) items.push({ id: leave.id, tone: 'leave', label: leave.leave_types?.name ?? '휴가' });
    if (record?.clock_in_at) items.push({ id: record.id, tone: record.work_type, label: workedLabel(record) });
    for (const o of overtimeOn(date)) {
      items.push({ id: o.id, tone: 'overtime', label: o.status === 'pending' ? '초과 대기' : '초과근무' });
    }
    return items;
  }

  const selectedDay = dayjs(selectedDate);
  const selectedRecord = recordMap.get(selectedDate);
  const selectedLeave = leaveOn(selectedDate);
  const selectedOvertime = overtimeOn(selectedDate);
  const selectedHoliday = holidayMap.get(selectedDate);
  const weeklyRatio = weekly.weeklyMaxMinutes ? Math.min(1, weekly.totalMinutes / weekly.weeklyMaxMinutes) : null;

  const isWorkingToday = !!today?.session_start_at; // 현재 열린 세션 = 근무 중
  const hasStarted = !!today?.clock_in_at;           // 오늘 한 번이라도 출근함

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-semibold tracking-tight text-gray-900 sm:text-2xl">내 근태</h1>

      {/* 오늘 상태 + 이번 주 집계 */}
      <section className="panel-surface rounded-2xl px-5 py-5 text-white sm:px-7 sm:py-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm text-blue-200">{dayjs().format('M월 D일')} {DAY_LABELS[dayjs().day()]}요일</p>
            <p className="mt-1 text-2xl font-semibold tracking-[-0.03em] sm:text-[34px] sm:leading-tight">
              {!hasStarted && '아직 출근 전입니다'}
              {hasStarted && isWorkingToday && `${dayjs(today!.session_start_at!).format('HH:mm')}부터 근무 중`}
              {hasStarted && !isWorkingToday && `오늘 ${fmtMinutes(today!.worked_minutes)} 근무했습니다`}
            </p>
            <p className="mt-1.5 text-[13px] text-blue-200">
              {isWorkingToday && `${WORK_TYPE_LABEL[today!.work_type]} 근무, `}
              {hasStarted && !isWorkingToday && `출근 ${dayjs(today!.clock_in_at!).format('HH:mm')}, 퇴근 ${dayjs(today!.clock_out_at!).format('HH:mm')}, `}
              기준 근무 {policy.standard_start.slice(0, 5)}~{policy.standard_end.slice(0, 5)} (휴게 {policy.break_minutes}분)
            </p>
          </div>

          <div className="flex items-center gap-2">
            {isWorkingToday ? (
              <Button onClick={handleClockOut} disabled={isPending} className="h-12 flex-1 bg-white text-base has-[>svg]:px-7 text-sidebar shadow-none hover:bg-blue-50 sm:flex-none">
                <LogOut size={17} /> 퇴근
              </Button>
            ) : (
              <>
                <Select value={workType} onValueChange={(v) => setWorkType(v as typeof workType)}>
                  <SelectTrigger aria-label="근무 형태" className="w-[112px] border-white/20 bg-white/10 text-white data-[size=default]:h-12 [&_svg:not([class*='text-'])]:text-white"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="office">사무실</SelectItem>
                    <SelectItem value="remote">재택</SelectItem>
                    <SelectItem value="field">외근</SelectItem>
                  </SelectContent>
                </Select>
                <Button onClick={handleClockIn} disabled={isPending} className="h-12 flex-1 bg-white text-base has-[>svg]:px-7 text-sidebar shadow-none hover:bg-blue-50 sm:flex-none">
                  {hasStarted ? <><RotateCcw size={17} /> 재출근</> : <><LogIn size={17} /> 출근</>}
                </Button>
              </>
            )}
          </div>
        </div>

        <div className="mt-6">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-[13px] text-blue-200">
            <p>
              이번 주 근무 <span className="ml-1 text-lg font-semibold tracking-tight text-white">{fmtMinutes(weekly.totalMinutes)}</span>
            </p>
            {weekly.weeklyMaxMinutes != null && (weekly.overLimit ? (
              <p className="flex items-center gap-1 font-medium text-amber-300">
                <AlertTriangle size={14} /> 회사 설정 {fmtMinutes(weekly.weeklyMaxMinutes)} 초과, 확인 필요
              </p>
            ) : (
              <p>회사 설정 {fmtMinutes(weekly.weeklyMaxMinutes)}</p>
            ))}
          </div>
          {weeklyRatio != null && (
            <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-white/10">
              <div
                className={cn('h-full rounded-full transition-[width] duration-700 ease-out', weekly.overLimit ? 'bg-amber-400' : 'bg-[#45bdf7]')}
                style={{ width: `${weeklyRatio * 100}%` }}
              />
            </div>
          )}
        </div>
      </section>

      {/* 내가 승인할 초과근무 */}
      {overtimeApprovals.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4">
          <h2 className="flex items-center gap-1.5 font-semibold text-gray-900 text-sm mb-2">
            <CheckCircle2 size={15} className="text-amber-600" /> 내가 승인할 초과근무 ({overtimeApprovals.length})
          </h2>
          <div className="space-y-2">
            {overtimeApprovals.map((a) => (
              <div key={a.id} className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-lg border bg-white p-3">
                <div>
                  <p className="text-sm font-medium text-gray-900">{a.entity_label}</p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {a.requested_by_name} · {dayjs(a.created_at).format('M/D HH:mm')} 요청
                    {a.note && <> · &quot;{a.note}&quot;</>}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" disabled={isPending} onClick={() => decideOt(a, 'approved', '')}>승인</Button>
                  <Button size="sm" variant="outline" disabled={isPending}
                    onClick={() => { setDecideTarget(a); setDecisionNote(''); }}>
                    반려
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
        <MonthCalendar
          month={month}
          onMonthChange={showMonth}
          selected={selectedDate}
          onSelect={setSelectedDate}
          workDays={policy.work_days}
          holidays={holidayMap}
          itemsOn={itemsOn}
          legend={[
            { tone: 'office', label: '사무실' },
            { tone: 'remote', label: '재택' },
            { tone: 'field', label: '외근' },
            { tone: 'leave', label: '휴가' },
            { tone: 'overtime', label: '초과근무' },
          ]}
        />

        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-1">
          {/* 선택한 날 */}
          <section aria-live="polite" className="rounded-2xl bg-white p-5 shadow-sm">
            <h2 className="font-semibold tracking-tight text-gray-900">
              {selectedDay.format('M월 D일')} {DAY_LABELS[selectedDay.day()]}요일
            </h2>
            {selectedHoliday && <p className="mt-0.5 text-sm text-red-600">{selectedHoliday}</p>}

            {selectedRecord?.clock_in_at && (
              <>
                <p className="mt-4 text-2xl font-semibold tracking-tight text-gray-900">{workedLabel(selectedRecord)}</p>
                <dl className="mt-3 space-y-2 text-sm">
                  <div className="flex justify-between">
                    <dt className="text-gray-500">출근</dt>
                    <dd className="text-gray-900">{dayjs(selectedRecord.clock_in_at).format('HH:mm')}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-gray-500">퇴근</dt>
                    <dd className="text-gray-900">{selectedRecord.clock_out_at ? dayjs(selectedRecord.clock_out_at).format('HH:mm') : '-'}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-gray-500">근무 형태</dt>
                    <dd className="flex items-center gap-1.5 text-gray-900">
                      <span className="h-2 w-2 rounded-full" style={{ background: CALENDAR_TONE[selectedRecord.work_type] }} />
                      {WORK_TYPE_LABEL[selectedRecord.work_type]}
                    </dd>
                  </div>
                </dl>
              </>
            )}
            {selectedLeave && (
              <p className="mt-4 flex items-center gap-2 text-sm text-gray-900">
                <span className="h-2 w-2 rounded-full" style={{ background: CALENDAR_TONE.leave }} />
                {selectedLeave.leave_types?.name ?? '휴가'}
              </p>
            )}
            {selectedOvertime.map((o) => (
              <p key={o.id} className="mt-4 flex items-center gap-2 text-sm text-gray-900">
                <span className="h-2 w-2 rounded-full" style={{ background: CALENDAR_TONE.overtime }} />
                초과근무 {dayjs(o.start_at).format('HH:mm')}~{dayjs(o.end_at).format('HH:mm')}
                <span className="ml-auto text-gray-500">{OT_STATUS_BADGE[o.status].label}</span>
              </p>
            ))}
            {!selectedRecord?.clock_in_at && !selectedLeave && selectedOvertime.length === 0 && (
              <p className="mt-3 text-sm text-gray-500">근무 기록이나 일정이 없습니다</p>
            )}
          </section>

          {/* 초과근무 사전 신청 */}
          <section className="rounded-2xl bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold tracking-tight text-gray-900">{dayjs().year()}년 초과근무</h2>
              <Button variant="outline" className="h-11 px-3 md:h-8" onClick={openOvertimeForm}>
                <Plus size={14} /> 신청
              </Button>
            </div>
            {myOvertime.length === 0 ? (
              <p className="mt-3 text-sm leading-relaxed text-gray-500">
                신청한 초과근무가 없습니다. 미리 신청하면 승인 기록이 남고 월 집계와 CSV에 포함됩니다.
              </p>
            ) : (
              <ul className="mt-2 max-h-[340px] divide-y divide-gray-100 overflow-y-auto">
                {myOvertime.map((o) => (
                  <li key={o.id} className="flex items-center justify-between gap-2 py-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-gray-900">
                        {dayjs(o.work_date).format('M/D')} ({DAY_LABELS[dayjs(o.work_date).day()]}){' '}
                        {dayjs(o.start_at).format('HH:mm')}~{dayjs(o.end_at).format('HH:mm')}
                      </p>
                      <p className="mt-0.5 truncate text-[13px] text-gray-500">
                        {fmtMinutes(o.planned_minutes)}{o.reason && `, ${o.reason}`}
                      </p>
                    </div>
                    <div className="flex flex-shrink-0 items-center">
                      {o.status === 'pending' && (
                        <Button size="sm" variant="ghost" className="h-11 px-2 text-gray-500 md:h-8" disabled={isPending} onClick={() => cancelOt(o.id)}>
                          취소
                        </Button>
                      )}
                      <span className={cn('rounded-full border px-2 py-0.5 text-xs font-medium', OT_STATUS_BADGE[o.status].cls)}>
                        {OT_STATUS_BADGE[o.status].label}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      {/* 초과근무 신청 다이얼로그 */}
      <Dialog open={otOpen} onOpenChange={setOtOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader><DialogTitle>초과근무 사전 신청</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>날짜</Label>
              <Input type="date" value={otDate} onChange={(e) => setOtDate(e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>시작</Label>
                <Input type="time" value={otStart} onChange={(e) => setOtStart(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>종료</Label>
                <Input type="time" value={otEnd} onChange={(e) => setOtEnd(e.target.value)} />
              </div>
            </div>
            <p className="text-[11px] text-gray-400">
              종료가 시작보다 이르면 다음날 새벽으로 처리됩니다 (예: 22:00~01:00)
            </p>
            <div className="space-y-1.5">
              <Label>사유</Label>
              <Textarea rows={2} value={otReason} onChange={(e) => setOtReason(e.target.value)} placeholder="예: 월말 마감 대응" />
            </div>
            <div className="space-y-1.5">
              <Label>승인자</Label>
              <Select value={otApproverId} onValueChange={setOtApproverId}>
                <SelectTrigger><SelectValue placeholder="승인자 선택" /></SelectTrigger>
                <SelectContent>
                  {members.map((m) => (
                    <SelectItem key={m.user_id} value={m.user_id}>
                      {m.name}{m.department && ` · ${m.department}`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOtOpen(false)}>닫기</Button>
            <Button onClick={submitOvertime} disabled={isPending || !otApproverId}>신청</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 초과근무 반려 다이얼로그 */}
      <Dialog open={!!decideTarget} onOpenChange={(v) => !v && setDecideTarget(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader><DialogTitle>반려 사유</DialogTitle></DialogHeader>
          <Textarea rows={3} value={decisionNote} onChange={(e) => setDecisionNote(e.target.value)} placeholder="반려 사유를 입력하세요" />
          <DialogFooter>
            <Button variant="outline" onClick={() => setDecideTarget(null)}>닫기</Button>
            <Button variant="destructive" disabled={isPending}
              onClick={() => decideTarget && decideOt(decideTarget, 'rejected', decisionNote)}>
              반려
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
