'use client';

import { useEffect, useRef, useState } from 'react';

interface ConfirmRequest {
  title: string;
  description?: string;
  confirmLabel: string;
  danger?: boolean;
}

/** 브라우저 confirm() 대신 아래에서 올라오는 확인 창. [묻는 함수, 화면에 넣을 창]을 준다. */
export function useConfirm(): [(request: ConfirmRequest) => Promise<boolean>, React.ReactNode] {
  const [request, setRequest] = useState<ConfirmRequest | null>(null);
  const answer = useRef<((ok: boolean) => void) | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  // 스캐너의 Enter가 그대로 '확인'을 누르지 않도록 닫기에 먼저 포커스를 둔다
  useEffect(() => { if (request) closeRef.current?.focus(); }, [request]);

  function settle(ok: boolean) {
    answer.current?.(ok);
    answer.current = null;
    setRequest(null);
  }

  function ask(next: ConfirmRequest): Promise<boolean> {
    answer.current?.(false);
    setRequest(next);
    return new Promise((resolve) => { answer.current = resolve; });
  }

  const sheet = request && (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60" onClick={() => settle(false)}>
      <div
        role="alertdialog"
        aria-modal="true"
        aria-label={request.title}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => { if (e.key === 'Escape') settle(false); }}
        className="w-full max-w-lg rounded-t-2xl bg-surface p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
      >
        <p className="text-lg font-semibold break-keep">{request.title}</p>
        {request.description && <p className="mt-1 text-base break-keep text-soft">{request.description}</p>}
        <div className="mt-5 grid grid-cols-2 gap-2">
          <button ref={closeRef} type="button" onClick={() => settle(false)} className="h-14 rounded-xl bg-raised text-base font-semibold active:bg-line">닫기</button>
          <button type="button" onClick={() => settle(true)} className={`h-14 rounded-xl text-base font-semibold ${request.danger ? 'bg-red-700 active:bg-red-800' : 'bg-blue-600 active:bg-blue-700'}`}>{request.confirmLabel}</button>
        </div>
      </div>
    </div>
  );

  return [ask, sheet];
}
