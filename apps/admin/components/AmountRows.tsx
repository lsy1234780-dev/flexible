import { cn } from '@/lib/utils';

interface AmountRow {
  label: string;
  value: string;
  tone?: 'total' | 'discount';
}

/** 공급가액·부가세·합계처럼 더해 내려가는 금액 목록. */
export default function AmountRows({ rows, className }: { rows: readonly AmountRow[]; className?: string }) {
  return (
    <dl className={cn('space-y-1.5 text-sm', className)}>
      {rows.map((row, i) => (
        <div
          key={`${i}-${row.label}`}
          className={cn('flex items-baseline justify-between gap-4', row.tone === 'total' && 'mt-2.5 border-t border-gray-100 pt-2.5 font-semibold text-gray-900')}
        >
          <dt className={cn(row.tone !== 'total' && 'text-gray-500')}>{row.label}</dt>
          <dd className={cn('tabular-nums', row.tone === 'total' ? 'text-lg tracking-tight' : row.tone === 'discount' ? 'text-red-700' : 'text-gray-900')}>
            {row.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
