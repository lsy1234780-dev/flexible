import { cn } from '@/lib/utils';

/** 이익률. 10%가 안 되면 주황, 손해면 빨강. */
export default function MarginRate({ value }: { value: number }) {
  return <span className={cn('tabular-nums', value < 0 ? 'text-red-700' : value < 10 ? 'text-amber-800' : 'text-gray-700')}>{value.toFixed(1)}%</span>;
}
