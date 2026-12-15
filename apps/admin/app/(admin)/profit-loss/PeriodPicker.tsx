'use client';

import { useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

interface Props {
  from?: string;
  to?: string;
  /** 기간을 바꿔도 보던 탭이 주소에 남게 한다 */
  tab: string;
}

const THIS_YEAR = new Date().getFullYear();
const YEARS = Array.from({ length: 5 }, (_, i) => THIS_YEAR - i);
const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);
const select = 'h-11 rounded-md border border-input bg-white px-3 text-sm sm:h-9';

const pad = (n: number) => String(n).padStart(2, '0');

function lastDayOf(year: string, month: number) {
  return `${year}-${pad(month)}-${pad(new Date(Number(year), month, 0).getDate())}`;
}

/** 연도 전체나 한 달이면 그 값을, 아니면 null(직접 입력한 기간)을 준다. month 0은 연도 전체 */
function readPicker(from?: string, to?: string): { year: string; month: number } | null {
  if (!from && !to) return { year: '', month: 0 };
  if (!from || !to || from.slice(0, 4) !== to.slice(0, 4)) return null;
  const year = from.slice(0, 4);
  if (from === `${year}-01-01` && to === `${year}-12-31`) return { year, month: 0 };
  const month = Number(from.slice(5, 7));
  return from === `${year}-${pad(month)}-01` && to === lastDayOf(year, month) ? { year, month } : null;
}

/** 손익을 볼 기간. 연도와 월은 고르는 즉시 바뀐다. */
export default function PeriodPicker({ from, to, tab }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const picked = readPicker(from, to);
  const [custom, setCustom] = useState(picked === null);
  const [customFrom, setCustomFrom] = useState(from ?? '');
  const [customTo, setCustomTo] = useState(to ?? '');

  function apply(nextFrom: string, nextTo: string) {
    const params = new URLSearchParams();
    if (nextFrom) params.set('from', nextFrom);
    if (nextTo) params.set('to', nextTo);
    params.set('tab', tab);
    router.push(`${pathname}?${params.toString()}`);
  }

  function pick(year: string, month: number) {
    if (!year) apply('', '');
    else if (month === 0) apply(`${year}-01-01`, `${year}-12-31`);
    else apply(`${year}-${pad(month)}-01`, lastDayOf(year, month));
  }

  if (custom) {
    return (
      <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); apply(customFrom, customTo); }}>
        <Input type="date" aria-label="시작일" value={customFrom} max={customTo || undefined} onChange={(e) => setCustomFrom(e.target.value)} className="h-11 w-36 bg-white sm:h-9" />
        <span className="text-sm text-gray-500">~</span>
        <Input type="date" aria-label="종료일" value={customTo} min={customFrom || undefined} onChange={(e) => setCustomTo(e.target.value)} className="h-11 w-36 bg-white sm:h-9" />
        <Button type="submit" className="h-11 sm:h-9">조회</Button>
        <Button type="button" variant="ghost" className="h-11 text-blue-700 sm:h-9" onClick={() => { setCustom(false); if (!picked) apply('', ''); }}>연도와 월로 고르기</Button>
      </form>
    );
  }

  const year = picked?.year ?? '';
  const years = year && !YEARS.includes(Number(year)) ? [...YEARS, Number(year)] : YEARS;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <select aria-label="연도" value={year} onChange={(e) => pick(e.target.value, picked?.month ?? 0)} className={select}>
        <option value="">전체 기간</option>
        {years.map((y) => <option key={y} value={y}>{y}년</option>)}
      </select>
      {year && (
        <select aria-label="월" value={picked?.month ?? 0} onChange={(e) => pick(year, Number(e.target.value))} className={select}>
          <option value={0}>1년 전체</option>
          {MONTHS.map((m) => <option key={m} value={m}>{m}월</option>)}
        </select>
      )}
      <Button variant="ghost" className="h-11 text-blue-700 sm:h-9" onClick={() => setCustom(true)}>날짜 직접 입력</Button>
    </div>
  );
}
