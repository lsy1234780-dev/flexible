'use client';

// 팀 현황 (근태 관리자 전용) — 오늘 출근 보드 + 부재 현황판(팀 캘린더).
// 부재 현황판이 이 모듈의 킬러 기능: 이번달 누가 연차·반차인지 한 화면에.
// 감시 아님 — presence 수준의 상태와 휴가 일정만 보여준다.

import { useState, useTransition } from 'react';
import dayjs, { type Dayjs } from 'dayjs';
import { ChevronLeft, ChevronRight, Download } from 'lucide-react';
import { cn } from '@/lib/utils';
import MonthCalendar, { CALENDAR_TONE, DAY_LABELS } from '@/components/MonthCalendar';
import { Button } from '@/components/ui/button';
import { getHolidays, getTeamWorkTypeStats, type AttendancePolicy, type TeamMemberStatus, type WorkTypeStatRow } from '@/actions/attendance';
import { getTeamLeaves, type TeamLeaveItem } from '@/actions/leaves';
import { getTeamOvertimeStats, type TeamOvertimeRow } from '@/actions/overtime';

function fmtH(min: number): string {
  if (!min) return '-';
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h}시간 ${m}분` : `${h}시간`;
}

const WORK_TYPE_LABEL: Record<string, string> = { office: '사무실', remote: '재택', field: '외근' };

const STATUS_META: Record<TeamMemberStatus['status'], { label: string; dot: string }> = {
  working: { label: '근무 중', dot: 'bg-emerald-400' },
  done: { label: '퇴근', dot: 'bg-blue-200/60' },
  leave: { label: '휴가', dot: 'bg-sky-400' },
  not_in: { label: '출근 전', dot: 'bg-amber-400' },
  off: { label: '-', dot: 'bg-white/30' },
};

interface Props {
  todayStatus: TeamMemberStatus[];
  policy: AttendancePolicy;
  initialHolidays: { id: string; holiday_date: string; name: string }[];
  initialLeaves: TeamLeaveItem[];
  initialTypeStats: WorkTypeStatRow[];
  initialOtStats: TeamOvertimeRow[];
}

export default function TeamClient({ todayStatus, policy, initialHolidays, initialLeaves, initialTypeStats, initialOtStats }: Props) {
  const [, startTransition] = useTransition();
  const [month, setMonth] = useState(dayjs().startOf('month'));
  const [selectedDate, setSelectedDate] = useState(dayjs().format('YYYY-MM-DD'));
  const [leaves, setLeaves] = useState(initialLeaves);
  const [holidays, setHolidays] = useState(initialHolidays);
  const [typeStats, setTypeStats] = useState(initialTypeStats);
  const [otStats, setOtStats] = useState(initialOtStats);

  function showMonth(next: Dayjs) {
    setMonth(next);
    // 이번 달이면 오늘, 다른 달이면 1일을 선택해 둔다
    setSelectedDate((next.isSame(dayjs(), 'month') ? dayjs() : next).format('YYYY-MM-DD'));
    startTransition(async () => {
      const [lvs, hols, stats, ots] = await Promise.all([
        getTeamLeaves(next.format('YYYY-MM-DD'), next.endOf('month').format('YYYY-MM-DD')),
        getHolidays(next.year()),
        getTeamWorkTypeStats(next.year(), next.month() + 1),
        getTeamOvertimeStats(next.year(), next.month() + 1),
      ]);
      setLeaves(lvs);
      setHolidays(hols);
      setTypeStats(stats);
      setOtStats(ots);
    });
  }

  const otOf = (userId: string) => otStats.find((o) => o.user_id === userId)?.approved_minutes ?? 0;

  // 형태별 팀 합계 (상단 요약 바)
  const teamTotals = typeStats.reduce(
    (a, r) => ({ office: a.office + r.office, remote: a.remote + r.remote, field: a.field + r.field }),
    { office: 0, remote: 0, field: 0 },
  );
  const grandTotal = teamTotals.office + teamTotals.remote + teamTotals.field;
  const pct = (v: number) => (grandTotal ? Math.round((v / grandTotal) * 100) : 0);

  const holidayMap = new Map(holidays.map((h) => [h.holiday_date, h.name]));
  function leavesOn(date: string): TeamLeaveItem[] {
    return leaves.filter((l) => l.start_date <= date && date <= l.end_date && l.status === 'approved');
  }

  const selectedDay = dayjs(selectedDate);
  const selectedLeaves = leavesOn(selectedDate);
  const selectedHoliday = holidayMap.get(selectedDate);
  const typeShares = [
    { tone: 'office', label: '사무실', minutes: teamTotals.office },
    { tone: 'remote', label: '재택', minutes: teamTotals.remote },
    { tone: 'field', label: '외근', minutes: teamTotals.field },
  ] as const;

  const counts = {
    working: todayStatus.filter((m) => m.status === 'working').length,
    leave: todayStatus.filter((m) => m.status === 'leave').length,
    not_in: todayStatus.filter((m) => m.status === 'not_in').length,
  };

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-semibold tracking-tight text-gray-900 sm:text-2xl">팀 현황</h1>

      {/* 오늘 보드 */}
      <section className="panel-surface rounded-2xl px-5 py-5 text-white sm:px-7 sm:py-6">
        <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
          <div>
            <p className="text-sm text-blue-200">{dayjs().format('M월 D일')} {DAY_LABELS[dayjs().day()]}요일</p>
            <p className="mt-1 text-2xl font-semibold tracking-[-0.03em] sm:text-[34px] sm:leading-tight">지금 {counts.working}명 근무 중</p>
          </div>
          <dl className="flex gap-8 sm:gap-10">
            <div>
              <dt className="text-[13px] text-blue-200">휴가</dt>
              <dd className="text-lg font-medium">{counts.leave}명</dd>
            </div>
            <div>
              <dt className="text-[13px] text-blue-200">출근 전</dt>
              <dd className="text-lg font-medium">{counts.not_in}명</dd>
            </div>
          </dl>
        </div>
        {todayStatus.length > 0 && (
          <ul className="mt-5 grid gap-x-10 border-t border-white/15 pt-2 sm:grid-cols-2 lg:grid-cols-3">
            {todayStatus.map((m) => {
              const meta = STATUS_META[m.status];
              return (
                <li key={m.user_id} className="flex items-center gap-2.5 py-2 text-sm">
                  <span className={cn('h-2 w-2 flex-shrink-0 rounded-full', meta.dot)} />
                  <span className="truncate font-medium">{m.name}</span>
                  <span className="ml-auto flex-shrink-0 text-[13px] text-blue-200">
                    {m.status === 'leave' ? m.leave_label : meta.label}
                    {m.status === 'working' && m.work_type && m.work_type !== 'office' && ` (${WORK_TYPE_LABEL[m.work_type]})`}
                    {m.clock_in_at && ` ${dayjs(m.clock_in_at).format('HH:mm')}`}
                    {m.clock_in_at && m.clock_out_at && `~${dayjs(m.clock_out_at).format('HH:mm')}`}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* 부재 현황판 */}
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
        <MonthCalendar
          title={<p className="text-[13px] text-gray-500">부재 현황</p>}
          month={month}
          onMonthChange={showMonth}
          selected={selectedDate}
          onSelect={setSelectedDate}
          workDays={policy.work_days}
          holidays={holidayMap}
          itemsOn={(date) => leavesOn(date).map((l) => ({ id: l.id, tone: 'leave', label: `${l.user_name ?? '팀원'} ${l.type_name}` }))}
          legend={[{ tone: 'leave', label: '승인된 휴가' }]}
        />
        <section aria-live="polite" className="rounded-2xl bg-white p-5 shadow-sm">
          <h2 className="font-semibold tracking-tight text-gray-900">
            {selectedDay.format('M월 D일')} {DAY_LABELS[selectedDay.day()]}요일
          </h2>
          {selectedHoliday && <p className="mt-0.5 text-sm text-red-600">{selectedHoliday}</p>}
          {selectedLeaves.length === 0 ? (
            <p className="mt-3 text-sm text-gray-500">휴가인 팀원이 없습니다</p>
          ) : (
            <ul className="mt-2 divide-y divide-gray-100">
              {selectedLeaves.map((l) => (
                <li key={l.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-gray-900">{l.user_name ?? '팀원'}</p>
                    {l.start_date !== l.end_date && (
                      <p className="mt-0.5 text-[13px] text-gray-500">{dayjs(l.start_date).format('M/D')}~{dayjs(l.end_date).format('M/D')}</p>
                    )}
                  </div>
                  <span className="flex flex-shrink-0 items-center gap-1.5 text-gray-600">
                    <span className="h-2 w-2 rounded-full" style={{ background: CALENDAR_TONE.leave }} />
                    {l.type_name}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* 근무 형태별 집계 — 사무실/재택/외근 개별 수집 (경영진·인사팀 판단용) */}
      <section className="rounded-2xl bg-white p-5 shadow-sm">
        <div className="mb-5 flex items-center justify-between gap-3">
          <h2 className="font-semibold tracking-tight text-gray-900">{month.format('YYYY년 M월')} 근무 형태</h2>
          <div className="flex gap-1.5">
            <Button variant="outline" size="icon" className="size-11 md:size-9" aria-label="이전 달" onClick={() => showMonth(month.subtract(1, 'month'))}>
              <ChevronLeft size={16} />
            </Button>
            <Button variant="outline" size="icon" className="size-11 md:size-9" aria-label="다음 달" onClick={() => showMonth(month.add(1, 'month'))}>
              <ChevronRight size={16} />
            </Button>
          </div>
        </div>

        {grandTotal === 0 ? (
          <p className="py-6 text-center text-sm text-gray-400">이 달 집계된 근무 기록이 없습니다</p>
        ) : (
          <>
            {/* 팀 합계 비중 바 */}
            <div className="mb-5">
              <div className="flex gap-1">
                {typeShares.filter((t) => t.minutes > 0).map((t) => (
                  <div key={t.tone} className="h-2.5 rounded-full" style={{ flex: `${t.minutes} 1 0px`, background: CALENDAR_TONE[t.tone] }} />
                ))}
              </div>
              <dl className="mt-3 flex flex-wrap gap-x-8 gap-y-2">
                {typeShares.map((t) => (
                  <div key={t.tone}>
                    <dt className="flex items-center gap-1.5 text-[13px] text-gray-500">
                      <span className="h-2 w-2 rounded-full" style={{ background: CALENDAR_TONE[t.tone] }} />{t.label}
                    </dt>
                    <dd className="mt-0.5 text-gray-900">
                      <span className="text-lg font-semibold tracking-tight">{pct(t.minutes)}%</span>
                      <span className="ml-1.5 text-[13px] text-gray-500">{fmtH(t.minutes)}</span>
                    </dd>
                  </div>
                ))}
              </dl>
            </div>

            {/* 팀원별 표 */}
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm">
                <thead>
                  <tr className="border-b text-[13px] text-gray-500">
                    <th className="py-2 text-left font-medium">팀원</th>
                    <th className="py-2 text-right font-medium">사무실</th>
                    <th className="py-2 text-right font-medium">재택</th>
                    <th className="py-2 text-right font-medium">외근</th>
                    <th className="py-2 text-right font-medium">합계</th>
                    <th className="py-2 text-right font-medium">초과근무(승인)</th>
                  </tr>
                </thead>
                <tbody>
                  {typeStats.map((r) => (
                    <tr key={r.user_id} className="border-b border-gray-100 last:border-0 [&>td]:py-3">
                      <td className="py-2 font-medium text-gray-900">{r.name}</td>
                      <td className="py-2 text-right text-gray-600">{fmtH(r.office)}</td>
                      <td className="py-2 text-right text-gray-600">{fmtH(r.remote)}</td>
                      <td className="py-2 text-right text-gray-600">{fmtH(r.field)}</td>
                      <td className="py-2 text-right font-semibold text-gray-900">{fmtH(r.total)}</td>
                      <td className={cn('py-2 text-right', otOf(r.user_id) ? 'font-medium text-orange-600' : 'text-gray-400')}>
                        {fmtH(otOf(r.user_id))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-xs text-gray-500">
              출퇴근 기록의 근무 형태별 합계입니다. 재출근으로 형태가 바뀌면 세션별로 나눠 집계됩니다.
            </p>
          </>
        )}

        {/* CSV export — 급여SW(더존·이카운트 등) 임포트용. 기록·합계만, 수당 계산 없음 */}
        <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-gray-100 pt-4">
          <span className="flex items-center gap-1 text-xs font-medium text-gray-500 mr-1">
            <Download size={13} /> CSV 내보내기
          </span>
          {([
            ['daily', '일별 상세'],
            ['summary', '인별 요약'],
            ['leaves', '휴가 내역'],
            ['overtime', '초과근무'],
          ] as const).map(([type, label]) => (
            <a
              key={type}
              href={`/api/attendance/export?year=${month.year()}&month=${month.month() + 1}&type=${type}`}
              className="inline-flex min-h-11 items-center rounded-md border border-input px-3 text-[13px] font-medium text-gray-700 shadow-xs transition-colors hover:bg-gray-50 md:min-h-8"
            >
              {label}
            </a>
          ))}
          <span className="ml-1 text-xs text-gray-500">{month.format('YYYY년 M월')} 기준, 급여SW 임포트용 (수당 계산 없음)</span>
        </div>
      </section>
    </div>
  );
}
