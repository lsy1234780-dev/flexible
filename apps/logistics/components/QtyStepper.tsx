import { Minus, Plus } from 'lucide-react';

interface QtyStepperProps {
  label: string;
  value: number;
  min: number;
  max?: number;
  onChange: (value: number) => void;
}

const BUTTON = 'flex h-12 w-12 items-center justify-center rounded-lg bg-raised active:bg-line';

/** 장갑을 끼고도 누를 수 있는 수량 단추. */
export default function QtyStepper({ label, value, min, max = Infinity, onChange }: QtyStepperProps) {
  const set = (next: number) => onChange(Math.max(min, Math.min(next, max)));
  return (
    <div className="flex items-center gap-1.5">
      <button type="button" aria-label={`${label} 줄이기`} onClick={() => set(value - 1)} className={BUTTON}><Minus size={20} /></button>
      <input
        type="number"
        inputMode="numeric"
        aria-label={label}
        min={min}
        max={Number.isFinite(max) ? max : undefined}
        value={value}
        onChange={(e) => set(parseInt(e.target.value, 10) || min)}
        className="h-12 w-16 rounded-lg border border-line bg-ink text-center text-lg font-semibold tabular-nums focus:border-blue-400 focus:outline-none"
      />
      <button type="button" aria-label={`${label} 늘리기`} onClick={() => set(value + 1)} className={BUTTON}><Plus size={20} /></button>
    </div>
  );
}
