export interface ProgressPart { value: number; tone: 'done' | 'wait' }

interface ProgressProps {
  total: number;
  parts: ProgressPart[];
}

/** 얼마나 처리했는지 보여주는 가로 막대. 넘치면 100%에서 멈춘다. */
export default function Progress({ total, parts }: ProgressProps) {
  const widths = parts.map((p) => (total > 0 ? Math.min(100, (p.value / total) * 100) : 0));
  return (
    <div aria-hidden className="flex h-2 overflow-hidden rounded-full bg-raised">
      {parts.map((p, i) => {
        const before = widths.slice(0, i).reduce((s, w) => s + w, 0);
        return <div key={p.tone} className={`h-full transition-[width] ${p.tone === 'done' ? 'bg-emerald-400' : 'bg-amber-400'}`} style={{ width: `${Math.min(100 - before, widths[i])}%` }} />;
      })}
    </div>
  );
}
