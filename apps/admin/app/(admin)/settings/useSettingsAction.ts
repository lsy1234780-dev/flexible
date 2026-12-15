'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';

/** 저장하고, 결과를 알리고, 화면을 새로 고치는 설정 화면 공통 흐름. */
export function useSettingsAction() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function run(action: () => Promise<{ error?: string }>, done: string, onDone?: () => void, onFail?: () => void) {
    startTransition(async () => {
      const result = await action();
      if (result?.error) {
        toast.error(result.error);
        onFail?.();
        return;
      }
      toast.success(done);
      onDone?.();
      router.refresh();
    });
  }

  return { isPending, run };
}
