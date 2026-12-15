'use client';

// 인박스 상단 패널 안의 출퇴근 — 로그인 후 첫 화면에서 바로 찍는다.
// /attendance 페이지의 오늘 카드를 컴팩트하게 옮긴 것. 기록·산수만, 판정 없음.

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import dayjs from 'dayjs';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { clockIn, clockOut, type AttendancePolicy, type AttendanceRecord, type WeeklySummary } from '@/actions/attendance';
import { confirmDialog } from '@/lib/confirmDialog';

const WORK_TYPES = [['office', '사무실'], ['remote', '재택'], ['field', '외근']] as const;
type WorkType = (typeof WORK_TYPES)[number][0];
const WORK_TYPE_LABEL: Record<string, string> = Object.fromEntries(WORK_TYPES);

function fmtMinutes(min: number | null | undefined): string {
  if (min == null) return '-';
  const rest = min % 60;
  return `${Math.floor(min / 60)}시간${rest ? ` ${rest}분` : ''}`;
}

const fmtTime = (iso: string | null) => (iso ? dayjs(iso).format('HH:mm') : '-');

export interface InboxAttendanceData {
  policy: AttendancePolicy;
  today: AttendanceRecord | null;
  weekly: WeeklySummary;
}

export default function InboxAttendance({ data }: { data: InboxAttendanceData }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [workType, setWorkType] = useState<WorkType>('office');

  const { today, weekly } = data;
  const isWorking = !!today?.session_start_at;   // 현재 열린 세션 = 근무 중
  const hasStarted = !!today?.clock_in_at;        // 오늘 한 번이라도 출근함
  const limit = weekly.weeklyMaxMinutes;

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

  let status = '출근 전';
  let detail = '근무 장소를 고르고 출근을 누르세요';
  if (today && isWorking) {
    status = '근무 중';
    detail = `${fmtTime(today.clock_in_at)} 출근, ${WORK_TYPE_LABEL[today.work_type]}`;
  } else if (today && hasStarted) {
    status = '퇴근함';
    detail = `${fmtTime(today.clock_in_at)}~${fmtTime(today.clock_out_at)}, ${fmtMinutes(today.worked_minutes)} 근무`;
  }

  return (
    <section aria-label="내 근태" className="rounded-xl bg-white/10 p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold">{status}</p>
          <p className="mt-0.5 text-[13px] break-keep text-blue-100">{detail}</p>
        </div>
        <button
          type="button"
          onClick={isWorking ? handleClockOut : handleClockIn}
          disabled={isPending}
          className="h-11 flex-shrink-0 rounded-lg bg-white px-5 text-sm font-semibold text-primary transition-colors hover:bg-blue-50 disabled:opacity-60"
        >
          {isWorking ? '퇴근' : hasStarted ? '재출근' : '출근'}
        </button>
      </div>

      {!isWorking && (
        <div role="group" aria-label="근무 장소" className="mt-3 flex rounded-lg bg-black/20 p-1">
          {WORK_TYPES.map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={workType === key}
              onClick={() => setWorkType(key)}
              className={cn(
                'min-h-11 flex-1 rounded-md text-[13px] font-medium transition-colors md:min-h-8',
                workType === key ? 'bg-white text-primary' : 'text-blue-100 hover:text-white',
              )}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      <div className="mt-4 flex items-baseline justify-between gap-3 text-[13px] text-blue-100">
        <p>
          이번 주 <span className="font-semibold text-white">{fmtMinutes(weekly.totalMinutes)}</span>
          {limit != null && ` / ${fmtMinutes(limit)}`}
        </p>
        <Link href="/attendance" className="-my-3 flex-shrink-0 py-3 transition-colors hover:text-white">내 근태</Link>
      </div>
      {limit != null && limit > 0 && (
        <div aria-hidden className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/15">
          <div
            className={cn('h-full rounded-full', weekly.overLimit ? 'bg-amber-400' : 'bg-sky-400')}
            style={{ width: `${Math.min(100, (weekly.totalMinutes / limit) * 100)}%` }}
          />
        </div>
      )}
      {weekly.overLimit && <p className="mt-2 text-[13px] font-medium text-amber-300">설정한 주간 기준 시간을 넘었습니다</p>}
    </section>
  );
}
