'use client';

// 월 캘린더 — 내 근태와 팀 현황이 같이 쓴다. 날짜를 누르면 선택만 하고, 상세는 각 화면이 그린다.

import type { ReactNode } from 'react';
import dayjs, { type Dayjs } from 'dayjs';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';

export const CALENDAR_TONE = {
  office: '#3b74f2',
  remote: '#45bdf7',
  field: '#8b7cf0',
  leave: '#22b58a',
  overtime: '#eda136',
} as const;

export const DAY_LABELS = ['일', '월', '화', '수', '목', '금', '토'];

const MAX_ITEMS = 2; // 칸에 다 안 들어가면 나머지는 +N, 전체는 선택한 날 상세에서 본다

export interface CalendarItem {
  id: string;
  tone: keyof typeof CALENDAR_TONE;
  label: string;
}

interface Props {
  month: Dayjs;
  onMonthChange: (next: Dayjs) => void;
  selected: string; // YYYY-MM-DD
  onSelect: (date: string) => void;
  workDays: number[]; // 0=일 ~ 6=토
  holidays: Map<string, string>;
  itemsOn: (date: string) => CalendarItem[];
  legend: { tone: keyof typeof CALENDAR_TONE; label: string }[];
  title?: ReactNode;
}

export default function MonthCalendar({
  month, onMonthChange, selected, onSelect, workDays, holidays, itemsOn, legend, title,
}: Props) {
  const today = dayjs();
  const todayKey = today.format('YYYY-MM-DD');
  const dates = Array.from({ length: month.daysInMonth() }, (_, i) => month.date(i + 1));

  return (
    <section className="rounded-2xl bg-white p-3 shadow-sm sm:p-5">
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 px-1">
        <div className="mr-auto">
          {title}
          <h2 className="text-lg font-semibold tracking-tight text-gray-900 sm:text-xl">{month.format('YYYY년 M월')}</h2>
        </div>
        <div className="flex items-center gap-1.5">
          <Button variant="outline" size="icon" className="size-11 md:size-9" aria-label="이전 달" onClick={() => onMonthChange(month.subtract(1, 'month'))}>
            <ChevronLeft size={16} />
          </Button>
          <Button variant="outline" className="h-11 px-3.5 md:h-9" onClick={() => onMonthChange(today.startOf('month'))}>오늘</Button>
          <Button variant="outline" size="icon" className="size-11 md:size-9" aria-label="다음 달" onClick={() => onMonthChange(month.add(1, 'month'))}>
            <ChevronRight size={16} />
          </Button>
        </div>
      </div>

      <div className="mb-1.5 grid grid-cols-7 gap-1 text-[13px] text-gray-500 sm:gap-1.5">
        {DAY_LABELS.map((label) => <div key={label} className="pl-2 sm:pl-2.5">{label}</div>)}
      </div>

      <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
        {dates.map((day, index) => {
          const date = day.format('YYYY-MM-DD');
          const holiday = holidays.get(date);
          const items = itemsOn(date);
          const isToday = date === todayKey;
          const isWorkDay = workDays.includes(day.day()) && !holiday;
          const summary = [holiday, ...items.map((item) => item.label)].filter(Boolean).join(', ');
          return (
            <button
              key={date}
              type="button"
              onClick={() => onSelect(date)}
              aria-pressed={selected === date}
              aria-current={isToday ? 'date' : undefined}
              aria-label={`${day.format('M월 D일')} ${DAY_LABELS[day.day()]}요일${summary ? `, ${summary}` : ''}`}
              style={{
                gridColumnStart: index === 0 ? day.day() + 1 : undefined,
                boxShadow: isToday ? 'none' : undefined, // 강조 패널의 넓은 그림자가 옆 칸에 번지지 않게
              }}
              className={cn(
                'flex h-[58px] min-w-0 flex-col rounded-xl p-1.5 text-left transition-colors sm:h-[104px] sm:p-2',
                'focus-visible:ring-[3px] focus-visible:ring-ring/50',
                isToday && 'panel-surface text-white',
                !isToday && (isWorkDay ? 'bg-[#f1f4f9] hover:bg-[#e7ecf5]' : 'border border-gray-100 hover:bg-gray-50'),
                selected === date ? 'outline-2 outline-offset-1 outline-blue-600' : 'outline-none',
              )}
            >
              <span className="flex w-full min-w-0 items-baseline gap-1.5 px-0.5">
                <span
                  className={cn(
                    'text-sm font-medium sm:text-[15px]',
                    !isToday && (day.day() === 0 || holiday ? 'text-red-600' : day.day() === 6 ? 'text-blue-600' : 'text-gray-900'),
                  )}
                >
                  {day.date()}
                </span>
                {holiday && (
                  <span className={cn('hidden truncate text-xs sm:block', isToday ? 'text-blue-100' : 'text-red-600')}>{holiday}</span>
                )}
              </span>

              {/* 모바일은 점, 넓은 화면은 이름표 */}
              <span className="mt-auto flex gap-1 px-0.5 pb-0.5 sm:hidden">
                {items.slice(0, 4).map((item) => (
                  <span key={item.id} className="h-1.5 w-1.5 rounded-full" style={{ background: CALENDAR_TONE[item.tone] }} />
                ))}
              </span>
              <span className="mt-1.5 hidden w-full min-w-0 flex-col gap-1 sm:flex">
                {items.slice(0, MAX_ITEMS).map((item, i) => (
                  <span
                    key={item.id}
                    className={cn(
                      'flex h-6 min-w-0 items-center gap-1.5 rounded-md px-1.5 text-xs',
                      isToday ? 'bg-white text-gray-900' : 'bg-white text-gray-700 shadow-xs',
                    )}
                  >
                    <span className="h-1.5 w-1.5 flex-shrink-0 rounded-full" style={{ background: CALENDAR_TONE[item.tone] }} />
                    <span className="truncate">{item.label}</span>
                    {i === MAX_ITEMS - 1 && items.length > MAX_ITEMS && (
                      <span className="ml-auto flex-shrink-0 font-medium">+{items.length - MAX_ITEMS}</span>
                    )}
                  </span>
                ))}
              </span>
            </button>
          );
        })}
      </div>

      <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1 px-1 text-[13px] text-gray-600">
        {legend.map((entry) => (
          <li key={entry.tone} className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ background: CALENDAR_TONE[entry.tone] }} />
            {entry.label}
          </li>
        ))}
      </ul>
    </section>
  );
}
