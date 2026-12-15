import { Check } from 'lucide-react';
import { DEFECTIVE_PART_OPTIONS } from '@/lib/asConstants';
import { cn } from '@/lib/utils';

interface PartPickerProps {
  selected: string[];
  onToggle: (part: string) => void;
}

/** 고장 부위를 여러 개 고르는 칸. 직접 적어 넣은 것도 뒤에 같이 보인다. */
export default function PartPicker({ selected, onToggle }: PartPickerProps) {
  const custom = selected.filter((part) => !DEFECTIVE_PART_OPTIONS.includes(part));
  return (
    <div role="group" aria-label="고장 부위" className="flex flex-wrap gap-2">
      {[...DEFECTIVE_PART_OPTIONS, ...custom].map((part) => {
        const active = selected.includes(part);
        return (
          <button
            key={part}
            type="button"
            aria-pressed={active}
            onClick={() => onToggle(part)}
            className={cn(
              'inline-flex h-11 items-center gap-1 rounded-lg border px-3 text-sm transition-colors sm:h-9',
              active ? 'border-blue-700 bg-blue-50 font-medium text-blue-800' : 'border-gray-200 bg-white text-gray-700 hover:bg-[#f5f7fb]',
            )}
          >
            {active && <Check size={14} />}
            {part}
          </button>
        );
      })}
    </div>
  );
}
