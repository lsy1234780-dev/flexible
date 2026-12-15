'use client';

import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';

interface Props {
  open: boolean;
  onClose: () => void;
  title: string;
  maxWidth?: string;
  headerBorder?: boolean;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export default function ModalBase({
  open,
  onClose,
  title,
  maxWidth = 'sm:max-w-sm',
  headerBorder = true,
  children,
  footer,
}: Props) {
  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className={`${maxWidth} max-h-[calc(100dvh-2rem)] grid-rows-[auto_minmax(0,1fr)_auto] gap-0 p-0`} showCloseButton>
        <DialogHeader className={`px-6 py-4${headerBorder ? ' border-b border-gray-100' : ''}`}>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>

        <div className="overflow-y-auto px-6 py-4">
          {children}
        </div>

        {footer && (
          <div className="flex items-center gap-2 px-6 pt-2 pb-5">
            {footer}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
