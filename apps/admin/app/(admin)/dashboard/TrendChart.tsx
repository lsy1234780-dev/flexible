'use client';

// 추이 차트 — 일별/월별 토글. 매출(남색 패널)과 수주 건수(흰 카드)가 같이 쓴다.
// 하루·한 달 단위로 끊어지는 합계라서 선이 아니라 막대로 그린다 (0인 날이 선으로 이어져 보이지 않게).

import { useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { cn } from '@/lib/utils';
import type { TrendPoint } from '@/actions/dashboard';

interface Props {
  title: string;
  daily: TrendPoint[];
  monthly: TrendPoint[];
  formatValue: (value: number) => string;
  formatAxis: (value: number) => string;
  dark?: boolean;
}

const THEME = {
  dark: { bar: '#45bdf7', active: '#ffffff', axis: '#a9c1ee', grid: 'rgb(255 255 255 / 0.1)', cursor: 'rgb(255 255 255 / 0.07)' },
  light: { bar: '#3b74f2', active: '#17305f', axis: '#6b7280', grid: '#eef1f6', cursor: '#f1f4f9' },
};

// 'MM.DD' 또는 'YYYY.MM' → 화면용 날짜
function longLabel(date: string): string {
  const [first, second] = date.split('.');
  return first.length === 4 ? `${first}년 ${Number(second)}월` : `${Number(first)}월 ${Number(second)}일`;
}

function axisLabel(date: string): string {
  const [first, second] = date.split('.');
  return first.length === 4 ? `${Number(second)}월` : `${Number(first)}/${Number(second)}`;
}

export default function TrendChart({ title, daily, monthly, formatValue, formatAxis, dark = false }: Props) {
  const [granularity, setGranularity] = useState<'day' | 'month'>('day');
  const data = granularity === 'day' ? daily : monthly;
  const total = data.reduce((sum, point) => sum + point.value, 0);
  const theme = dark ? THEME.dark : THEME.light;
  const muted = dark ? 'text-blue-200' : 'text-gray-500';

  return (
    <div>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className={cn('text-sm', muted)}>{granularity === 'day' ? '최근 30일' : '최근 12개월'} {title}</p>
          <p className={cn(
            'mt-1 font-semibold leading-none tracking-[-0.03em]',
            dark ? 'text-3xl text-white sm:text-[40px]' : 'text-2xl text-gray-900',
          )}>
            {formatValue(total)}
          </p>
        </div>
        <div className={cn('flex flex-shrink-0 rounded-lg p-0.5 text-[13px]', dark ? 'bg-white/10' : 'bg-gray-100')}>
          {(['day', 'month'] as const).map((g) => (
            <button
              key={g}
              type="button"
              aria-pressed={granularity === g}
              onClick={() => setGranularity(g)}
              className={cn(
                'min-h-10 rounded-md px-3 font-medium transition-colors md:min-h-7',
                granularity === g
                  ? 'bg-white text-sidebar shadow-xs'
                  : dark ? 'text-blue-100 hover:text-white' : 'text-gray-500 hover:text-gray-900',
              )}
            >
              {g === 'day' ? '일별' : '월별'}
            </button>
          ))}
        </div>
      </div>

      {total === 0 ? (
        <p className={cn('grid place-items-center text-sm', muted, dark ? 'h-48' : 'h-44')}>이 기간에 확정된 수주가 없습니다</p>
      ) : (
        <div className={cn('mt-5', dark ? 'h-52' : 'h-40')}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 6, right: 0, left: 0, bottom: 0 }} barCategoryGap="28%" accessibilityLayer>
              <CartesianGrid vertical={false} stroke={theme.grid} />
              <XAxis
                dataKey="date" tickFormatter={axisLabel} tick={{ fontSize: 12, fill: theme.axis }}
                tickLine={false} axisLine={false} minTickGap={24} tickMargin={8}
              />
              <YAxis
                width={52} tickFormatter={formatAxis} tick={{ fontSize: 12, fill: theme.axis }}
                tickLine={false} axisLine={false} tickCount={4} allowDecimals={false}
              />
              <Tooltip
                cursor={{ fill: theme.cursor }}
                content={({ active, payload, label }) => active && payload?.length ? (
                  <div className="rounded-lg bg-white px-3 py-2 shadow-lg">
                    <p className="text-sm font-semibold text-gray-900">{formatValue(Number(payload[0].value))}</p>
                    <p className="text-xs text-gray-500">{longLabel(String(label))}</p>
                  </div>
                ) : null}
              />
              <Bar dataKey="value" fill={theme.bar} activeBar={{ fill: theme.active }} radius={[4, 4, 0, 0]} maxBarSize={26} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
