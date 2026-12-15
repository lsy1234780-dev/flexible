// 내 것 챙기기 — 내 휴가(잔여 연차·다음 휴가·결재 대기)와 내 경비 진행. 표시·이동만.

import Link from 'next/link';
import dayjs from 'dayjs';
import { cn } from '@/lib/utils';
import type { MyExpenseFlowItem } from '@/actions/expenses';
import type { MyDayBriefing } from '@/actions/inbox';

interface Props {
  briefing: MyDayBriefing | null;
  expenses: MyExpenseFlowItem[];
}

const MORE_LINK = '-my-3 py-3 text-[13px] text-gray-500 transition-colors hover:text-blue-700';

export function hasMyLeaveInfo(briefing: MyDayBriefing | null): briefing is MyDayBriefing {
  if (!briefing) return false;
  return !!briefing.nextLeave || briefing.myPendingLeaves > 0 || (briefing.leaveBalance?.granted ?? 0) > 0;
}

export default function InboxMine({ briefing, expenses }: Props) {
  const showLeave = hasMyLeaveInfo(briefing);
  return (
    <section className="rounded-2xl bg-white p-5 shadow-sm">
      {showLeave && <MyLeave briefing={briefing} />}
      {expenses.length > 0 && (
        <div className={cn(showLeave && 'mt-5 border-t border-gray-100 pt-5')}>
          <MyExpenses expenses={expenses} />
        </div>
      )}
    </section>
  );
}

function MyLeave({ briefing }: { briefing: MyDayBriefing }) {
  const { leaveBalance: balance, nextLeave: next, myPendingLeaves } = briefing;
  const low = !!balance && balance.remaining <= 3;
  return (
    <>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-semibold tracking-tight text-gray-900">내 휴가</h2>
        <Link href="/attendance/leaves" className={MORE_LINK}>자세히</Link>
      </div>
      {balance && balance.granted > 0 && (
        <>
          <p className="mt-3 text-[13px] text-gray-500">
            <span className={cn('mr-1.5 text-2xl font-semibold tracking-tight', low ? 'text-amber-700' : 'text-gray-900')}>
              {balance.remaining}일
            </span>
            남음, 올해 {balance.granted}일 중
          </p>
          <div aria-hidden className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#eef1f6]">
            <div
              className={cn('h-full rounded-full', low ? 'bg-amber-500' : 'bg-blue-600')}
              style={{ width: `${Math.max(0, Math.min(100, (balance.remaining / balance.granted) * 100))}%` }}
            />
          </div>
        </>
      )}
      {next && (
        <p className="mt-3 text-sm text-gray-900">
          {next.onLeaveToday ? '오늘 휴가 중' : `다음 휴가까지 ${next.dday}일`}
          <span className="ml-2 text-[13px] text-gray-500">
            {dayjs(next.start_date).format('M/D')}
            {next.start_date !== next.end_date && `~${dayjs(next.end_date).format('M/D')}`} {next.label}
          </span>
        </p>
      )}
      {myPendingLeaves > 0 && (
        <p className="mt-1.5 text-[13px] text-amber-800">신청한 휴가 {myPendingLeaves}건 결재 대기 중</p>
      )}
    </>
  );
}

function MyExpenses({ expenses }: { expenses: MyExpenseFlowItem[] }) {
  return (
    <>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-semibold tracking-tight text-gray-900">내 경비</h2>
        <Link href="/expenses" className={MORE_LINK}>전체 보기</Link>
      </div>
      <ul className="mt-1.5">
        {expenses.map((e) => (
          <li key={e.id}>
            <Link href={`/expenses/${e.id}`} className="-mx-2 flex min-h-11 items-center justify-between gap-3 rounded-lg px-2 py-1.5 transition-colors hover:bg-[#f5f7fb]">
              <span className="min-w-0">
                <span className="block truncate text-sm text-gray-900">{e.title}</span>
                <span className={cn('block text-[13px]', e.stage === 'pending' ? 'text-amber-800' : 'text-emerald-700')}>{e.label}</span>
              </span>
              <span className="flex-shrink-0 text-sm font-semibold text-gray-900 tabular-nums">{e.total_amount.toLocaleString()}원</span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
