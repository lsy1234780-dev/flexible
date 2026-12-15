import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ToggleChipProps {
  on: boolean;
  onClick: () => void;
  children: React.ReactNode;
}

/** 여러 개를 켜고 끄며 고르는 단추. */
export default function ToggleChip({ on, onClick, children }: ToggleChipProps) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        'inline-flex h-11 items-center gap-1 rounded-full px-3.5 text-[13px] font-medium transition-colors sm:h-8 sm:px-3',
        on ? 'bg-primary text-white hover:bg-primary/90' : 'bg-gray-100 text-gray-700 hover:bg-gray-200',
      )}
    >
      {on && <Check size={14} />}
      {children}
    </button>
  );
}
