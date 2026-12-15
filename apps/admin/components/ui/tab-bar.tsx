import { cn } from '@/lib/utils';

interface TabItem<T extends string> {
  key: T;
  label: string;
  count?: number;
}

interface TabBarProps<T extends string> {
  value: T;
  onChange: (value: T) => void;
  tabs: readonly TabItem<T>[];
  label: string;
  /** 건수를 빨갛게 강조할 탭 (처리가 급한 것) */
  urgentKey?: T;
}

/** 한 페이지 안에서 내용을 갈아끼우는 탭. */
export function TabBar<T extends string>({ value, onChange, tabs, label, urgentKey }: TabBarProps<T>) {
  return (
    <div role="group" aria-label={label} className="no-scrollbar flex gap-5 overflow-x-auto border-b border-[#dde3ed]">
      {tabs.map((tab) => (
        <button
          key={tab.key}
          type="button"
          aria-pressed={value === tab.key}
          onClick={() => onChange(tab.key)}
          className={cn(
            'flex min-h-11 items-center gap-1.5 border-b-2 text-sm whitespace-nowrap transition-colors',
            value === tab.key
              ? 'border-primary font-semibold text-primary'
              : 'border-transparent font-medium text-gray-500 hover:text-gray-900',
          )}
        >
          {tab.label}
          {tab.count != null && tab.count > 0 && (
            <span
              className={cn(
                'rounded-full px-1.5 text-xs font-semibold tabular-nums',
                tab.key === urgentKey ? 'bg-red-50 text-red-700' : 'bg-[#e6eaf2] text-gray-700',
              )}
            >
              {tab.count}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
