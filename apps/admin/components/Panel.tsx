import { cn } from '@/lib/utils';

interface PanelProps {
  title?: React.ReactNode;
  /** 제목 옆 짧은 설명 */
  caption?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  /** 표처럼 좌우 끝까지 차는 내용이면 true */
  flush?: boolean;
  className?: string;
}

/** 상세 화면의 흰 칸. */
export default function Panel({ title, caption, action, children, flush = false, className }: PanelProps) {
  return (
    <section className={cn('min-w-0 overflow-hidden rounded-2xl bg-white shadow-sm', !flush && 'p-5', className)}>
      {(title || action) && (
        <div className={cn('flex flex-wrap items-center justify-between gap-x-3 gap-y-2', flush ? 'px-5 pt-5 pb-3' : 'mb-3')}>
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
            <h2 className="font-semibold tracking-tight text-gray-900">{title}</h2>
            {caption && <span className="text-[13px] text-gray-500">{caption}</span>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
