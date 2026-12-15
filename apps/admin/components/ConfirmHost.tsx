'use client';

import { useRef } from 'react';
import { AlertDialog } from 'radix-ui';
import { Button } from '@/components/ui/button';
import { useConfirmDialog } from '@/lib/confirmDialog';

/** confirmDialog()가 띄우는 확인창. 루트 레이아웃에 한 번만 둔다. */
export default function ConfirmHost() {
  const { open, request, settle } = useConfirmDialog();
  const confirmRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  return (
    <AlertDialog.Root open={open} onOpenChange={(next) => { if (!next) settle(false); }}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-[90] bg-[#0f1f42]/40 backdrop-blur-[2px] data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <AlertDialog.Content
          {...(request?.description ? {} : { 'aria-describedby': undefined })}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            (request?.danger ? closeRef : confirmRef).current?.focus();
          }}
          className="fixed top-1/2 left-1/2 z-[91] w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-white p-6 shadow-2xl outline-none data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
        >
          <AlertDialog.Title className="text-base leading-relaxed font-semibold tracking-tight break-keep text-gray-900">
            {request?.title}
          </AlertDialog.Title>
          {request?.description && (
            <AlertDialog.Description className="mt-2 max-h-[50vh] overflow-y-auto text-sm leading-relaxed break-keep whitespace-pre-line text-gray-600">
              {request.description}
            </AlertDialog.Description>
          )}
          <div className="mt-6 flex gap-2 sm:justify-end">
            <Button ref={closeRef} variant="outline" className="h-11 flex-1 px-5 sm:h-10 sm:flex-none" onClick={() => settle(false)}>
              닫기
            </Button>
            <Button
              ref={confirmRef}
              variant={request?.danger ? 'destructive' : 'default'}
              className="h-11 flex-1 px-5 sm:h-10 sm:flex-none"
              onClick={() => settle(true)}
            >
              {request?.confirmLabel}
            </Button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
