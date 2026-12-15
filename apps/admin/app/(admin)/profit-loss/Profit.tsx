import { formatMoney } from '@/lib/money';
import { cn } from '@/lib/utils';

/** 이익 금액. 손해면 빨갛게. */
export default function Profit({ value }: { value: number }) {
  return <span className={cn('font-medium whitespace-nowrap tabular-nums', value < 0 ? 'text-red-700' : 'text-gray-900')}>{formatMoney(value)}</span>;
}
