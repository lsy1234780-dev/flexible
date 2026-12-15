import { cn } from '@/lib/utils';

interface SegmentedProps<T extends string> {
  value: T;
  onChange: (value: T) => void;
  options: readonly (readonly [T, string])[];
  /** 화면 낭독기용 이름 (예: '수주 상태') */
  label: string;
  className?: string;
}

/** 목록 화면의 상태 필터. 좁은 화면에서는 가로로 밀린다. */
export function Segmented<T extends string>({ value, onChange, options, label, className }: SegmentedProps<T>) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn('no-scrollbar flex max-w-full shrink-0 overflow-x-auto rounded-lg bg-[#e6eaf2] p-1', className)}
    >
      {options.map(([key, text]) => (
        <button
          key={key}
          type="button"
          aria-pressed={value === key}
          onClick={() => onChange(key)}
          className={cn(
            'min-h-10 flex-1 rounded-md px-3 text-[13px] font-medium whitespace-nowrap transition-colors sm:min-h-7 sm:flex-none',
            value === key ? 'bg-white text-primary shadow-xs' : 'text-gray-600 hover:text-gray-900',
          )}
        >
          {text}
        </button>
      ))}
    </div>
  );
}
