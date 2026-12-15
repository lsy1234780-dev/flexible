'use client';

import { Button } from '@/components/ui/button';

interface UnsavedBarProps {
  message?: string;
  saving: boolean;
  onSave: () => void;
}

/** 저장하지 않은 변경이 있을 때 화면 아래에 붙어 따라다니는 저장 띠. */
export default function UnsavedBar({ message = '저장하지 않은 변경이 있습니다', saving, onSave }: UnsavedBarProps) {
  return (
    <div role="status" className="sticky bottom-4 z-20 mx-auto flex w-fit max-w-full items-center gap-4 rounded-xl bg-primary py-2 pr-2 pl-4 text-sm text-white shadow-lg">
      <span>{message}</span>
      <Button size="sm" variant="secondary" className="h-10 bg-white text-primary hover:bg-blue-50 sm:h-8" onClick={onSave} disabled={saving}>
        {saving ? '저장 중...' : '저장'}
      </Button>
    </div>
  );
}
