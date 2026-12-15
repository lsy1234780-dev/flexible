'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface PagerProps {
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
  disabled?: boolean;
}

/** 표 아래 쪽 넘김. 한 쪽뿐이면 나오지 않는다. */
export default function Pager({ page, totalPages, onChange, disabled = false }: PagerProps) {
  if (totalPages <= 1) return null;
  return (
    <div className="flex items-center justify-between border-t border-gray-100 px-5 py-3 text-[13px] text-gray-500">
      <span className="tabular-nums">{totalPages}쪽 중 {page}쪽</span>
      <div className="flex gap-1">
        <Button variant="outline" size="icon" aria-label="이전 쪽" className="h-11 w-11 sm:h-8 sm:w-8" disabled={page <= 1 || disabled} onClick={() => onChange(page - 1)}>
          <ChevronLeft size={16} />
        </Button>
        <Button variant="outline" size="icon" aria-label="다음 쪽" className="h-11 w-11 sm:h-8 sm:w-8" disabled={page >= totalPages || disabled} onClick={() => onChange(page + 1)}>
          <ChevronRight size={16} />
        </Button>
      </div>
    </div>
  );
}
