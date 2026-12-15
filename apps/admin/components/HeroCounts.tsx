'use client';

import { cn } from '@/lib/utils';

interface HeroCountsProps<T extends string> {
  /** 화면 낭독기용 이름 (예: '수주 상태') */
  label: string;
  items: readonly { key: T; label: string; count: number }[];
  value: T | null;
  onSelect: (key: T) => void;
}

/** 남색 판 위의 상태별 건수. 누르면 아래 목록이 그 상태로 걸러진다. */
export default function HeroCounts<T extends string>({ label, items, value, onSelect }: HeroCountsProps<T>) {
  return (
    <div role="group" aria-label={label} className="-mx-3 grid grid-cols-3 gap-1 sm:flex sm:flex-wrap">
      {items.map((item) => {
        const selected = value === item.key;
        return (
          <button
            key={item.key}
            type="button"
            aria-pressed={selected}
            onClick={() => onSelect(item.key)}
            className={cn('min-w-[72px] rounded-xl px-3 py-2 text-left transition-colors', selected ? 'bg-white text-primary' : 'hover:bg-white/10')}
          >
            <span className={cn('block text-[13px] whitespace-nowrap', selected ? 'text-gray-600' : 'text-blue-200')}>{item.label}</span>
            <span className={cn('block text-2xl leading-tight font-semibold tracking-tight tabular-nums', !selected && item.count === 0 && 'text-blue-200/60')}>
              {item.count}
            </span>
          </button>
        );
      })}
    </div>
  );
}
