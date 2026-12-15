'use client';

import dayjs from 'dayjs';
import { cn } from '@/lib/utils';
import type { MyDayBriefing } from '@/actions/inbox';
import InboxAttendance, { type InboxAttendanceData } from './InboxAttendance';
import { countByKind, WORK_KIND_LABEL, type WorkItem, type WorkKind } from './inboxWork';

const DAY_LABELS = ['일', '월', '화', '수', '목', '금', '토'];

interface Props {
  briefing: MyDayBriefing | null;
  attendance: InboxAttendanceData | null;
  work: WorkItem[];
  selectedKind: WorkKind | null;
  onSelectKind: (kind: WorkKind) => void;
}

function greeting(hour: number): string {
  if (hour < 6) return '아직 이른 시간이네요';
  if (hour < 12) return '좋은 아침이에요';
  if (hour < 18) return '좋은 오후예요';
  return '오늘 하루도 수고 많으셨어요';
}

/** 열자마자 보는 패널: 오늘 처리할 일이 몇 건인지 + 출퇴근 */
export default function InboxHero({ briefing, attendance, work, selectedKind, onSelectKind }: Props) {
  const now = dayjs();
  const urgentCount = work.filter((w) => w.level === 'high').length;
  const prefix = briefing ? `${briefing.name}님, ` : '';

  return (
    <section className="panel-surface flex flex-col gap-6 rounded-2xl px-5 py-5 text-white sm:px-7 sm:py-6 lg:flex-row lg:items-center lg:justify-between lg:gap-10">
      <div className="min-w-0 flex-1">
        <p className="text-sm text-blue-200">
          {now.format('M월 D일')} {DAY_LABELS[now.day()]}요일
          {briefing?.holidayName && <span className="ml-2 font-medium text-amber-300">{briefing.holidayName}</span>}
        </p>
        <p className="mt-1.5 text-2xl font-semibold tracking-[-0.03em] break-keep sm:text-[34px] sm:leading-tight">
          {prefix}{work.length > 0 ? `처리할 일 ${work.length}건` : greeting(now.hour())}
        </p>
        <p className="mt-1 text-sm text-blue-100">
          {work.length === 0 && '지금 처리할 일이 없습니다'}
          {work.length > 0 && (urgentCount > 0 ? `급한 일 ${urgentCount}건부터 확인하세요` : '급한 일은 없습니다')}
        </p>

        {work.length > 0 && (
          <div role="group" aria-label="종류별 처리할 일" className="-mx-3 mt-4 grid grid-cols-3 gap-1 sm:flex sm:flex-wrap">
            {countByKind(work).map(({ kind, count }) => (
              <button
                key={kind}
                type="button"
                aria-pressed={selectedKind === kind}
                onClick={() => onSelectKind(kind)}
                className={cn(
                  'min-w-[68px] rounded-xl px-3 py-2 text-left transition-colors',
                  selectedKind === kind ? 'bg-white text-primary' : 'hover:bg-white/10',
                )}
              >
                <span className={cn('block text-[13px]', selectedKind === kind ? 'text-gray-600' : 'text-blue-200')}>
                  {WORK_KIND_LABEL[kind]}
                </span>
                <span className="block text-2xl leading-tight font-semibold tracking-tight tabular-nums">{count}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {attendance && (
        <div className="lg:w-80 lg:flex-shrink-0">
          <InboxAttendance data={attendance} />
        </div>
      )}
    </section>
  );
}
