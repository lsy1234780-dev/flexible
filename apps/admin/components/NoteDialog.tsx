'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';

interface NoteDialogProps {
  title: string;
  description?: string;
  placeholder?: string;
  submitLabel: string;
  destructive?: boolean;
  /** 내용을 적어야만 보낼 수 있으면 true */
  required?: boolean;
  pending: boolean;
  onSubmit: (note: string) => void;
  onClose: () => void;
}

/** 반려 사유, 이의제기, 처리 메모처럼 글 하나를 받고 진행하는 창. */
export default function NoteDialog({ title, description, placeholder, submitLabel, destructive = false, required = false, pending, onSubmit, onClose }: NoteDialogProps) {
  const [note, setNote] = useState('');
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>{title}</DialogTitle></DialogHeader>
        {description && <p className="text-sm break-keep text-gray-600">{description}</p>}
        <Textarea aria-label={title} rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder={placeholder} className="min-h-24" />
        <DialogFooter>
          <Button variant="outline" className="h-11 sm:h-9" onClick={onClose}>닫기</Button>
          <Button variant={destructive ? 'destructive' : 'default'} className="h-11 sm:h-9" onClick={() => onSubmit(note)} disabled={pending || (required && !note.trim())}>
            {pending ? '처리 중...' : submitLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
