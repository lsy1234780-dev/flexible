import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

interface StepTrackProps {
  label: string;
  steps: readonly string[];
  /** 지금 단계 (0부터). -1이면 시작 전 */
  current: number;
}

/** 남색 판 위에 놓는 진행 단계 표시. */
export default function StepTrack({ label, steps, current }: StepTrackProps) {
  return (
    <ol aria-label={label} className="flex w-full max-w-xl">
      {steps.map((step, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <li key={step} aria-current={active ? 'step' : undefined} className="relative flex min-w-0 flex-1 flex-col items-center gap-1.5">
            {i > 0 && (
              <span aria-hidden className={cn('absolute top-[11px] right-1/2 h-0.5 w-full', i <= current ? 'bg-sky-400' : 'bg-white/20')} />
            )}
            <span
              aria-hidden
              className={cn(
                'relative z-[1] grid h-6 w-6 place-items-center rounded-full text-xs font-semibold',
                done && 'bg-sky-400 text-sidebar',
                active && 'bg-white text-primary ring-4 ring-white/20',
                !done && !active && 'bg-[#2c4377] text-blue-200',
              )}
            >
              {done ? <Check size={14} strokeWidth={3} /> : i + 1}
            </span>
            <span className={cn('text-center text-xs whitespace-nowrap sm:text-[13px]', active ? 'font-semibold text-white' : 'text-blue-200')}>{step}</span>
          </li>
        );
      })}
    </ol>
  );
}
