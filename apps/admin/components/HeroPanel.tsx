import { cn } from '@/lib/utils';

interface HeroPanelProps {
  label: string;
  /** 이 화면에서 가장 중요한 숫자나 문장 */
  headline: React.ReactNode;
  note?: React.ReactNode;
  /** 오른쪽(좁은 화면에서는 아래)에 놓을 내용 */
  children?: React.ReactNode;
  className?: string;
}

/** 페이지마다 하나만 쓰는 남색 요약 판. */
export default function HeroPanel({ label, headline, note, children, className }: HeroPanelProps) {
  return (
    <section
      className={cn(
        'panel-surface flex flex-col gap-5 rounded-2xl px-5 py-5 text-white sm:px-7 lg:flex-row lg:items-center lg:justify-between lg:gap-10',
        className,
      )}
    >
      <div className="min-w-0 lg:flex-shrink-0">
        <p className="text-sm text-blue-200">{label}</p>
        <p className="mt-1 text-2xl leading-tight font-semibold tracking-[-0.03em] tabular-nums sm:text-[32px]">{headline}</p>
        {note && <p className="mt-1 text-[13px] text-blue-100">{note}</p>}
      </div>
      {children}
    </section>
  );
}
