import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

interface DetailHeaderProps {
  backHref: string;
  /** 돌아갈 화면 이름 (예: '수주 관리') */
  backLabel: string;
  title: React.ReactNode;
  badges?: React.ReactNode;
  meta?: React.ReactNode;
  /** 오른쪽 버튼들 */
  children?: React.ReactNode;
}

/** 모든 상세 페이지가 같이 쓰는 머리 부분: 돌아가기, 이름, 상태, 할 일. */
export default function DetailHeader({ backHref, backLabel, title, badges, meta, children }: DetailHeaderProps) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <Link
          href={backHref}
          className="-ml-1 inline-flex min-h-11 items-center gap-1 rounded-md px-1 text-[13px] font-medium text-gray-500 hover:text-gray-900 sm:min-h-7"
        >
          <ArrowLeft size={14} />
          {backLabel}
        </Link>
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <h1 className="min-w-0 text-xl font-semibold tracking-tight break-keep text-gray-900 sm:text-2xl">{title}</h1>
          {badges}
        </div>
        {meta && <div className="mt-1 text-[13px] text-gray-500">{meta}</div>}
      </div>
      {children && <div className="flex shrink-0 flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}
