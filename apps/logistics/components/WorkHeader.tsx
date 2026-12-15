import { ArrowLeft } from 'lucide-react';
import Progress, { type ProgressPart } from '@/components/Progress';

interface WorkHeaderProps {
  title: string;
  meta: string;
  onBack: () => void;
  action?: React.ReactNode;
  progress?: { total: number; parts: ProgressPart[] };
}

/** 스캔 작업 중 화면 위쪽: 무슨 건인지, 얼마나 했는지. */
export default function WorkHeader({ title, meta, onBack, action, progress }: WorkHeaderProps) {
  return (
    <div className="flex-none border-b border-line bg-deep px-4 pt-1 pb-4">
      <div className="flex items-center gap-1">
        <button type="button" onClick={onBack} aria-label="목록으로" className="-ml-3 flex h-12 w-12 flex-shrink-0 items-center justify-center text-soft active:text-white">
          <ArrowLeft size={24} />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-semibold">{title}</h1>
          <p className="truncate text-sm text-soft">{meta}</p>
        </div>
        {action}
      </div>
      {progress && <div className="mt-2"><Progress {...progress} /></div>}
    </div>
  );
}
