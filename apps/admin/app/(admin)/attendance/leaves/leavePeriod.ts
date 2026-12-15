import dayjs from 'dayjs';

/** '12월 4일' 또는 '12월 25일~26일' */
export function formatLeavePeriod(start: string, end: string): string {
  const from = dayjs(start);
  const to = dayjs(end);
  if (from.isSame(to, 'day')) return from.format('M월 D일');
  return `${from.format('M월 D일')}~${to.format(from.isSame(to, 'month') ? 'D일' : 'M월 D일')}`;
}
