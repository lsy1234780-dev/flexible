'use client';

import { useState } from 'react';
import Field from '@/components/Field';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';

interface NewChannelDialogProps {
  onCreate: (name: string) => Promise<void>;
  onClose: () => void;
}

/** 새 채널 이름을 받는 창. */
export default function NewChannelDialog({ onCreate, onClose }: NewChannelDialogProps) {
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || saving) return;
    setSaving(true);
    await onCreate(name.trim());
    setSaving(false);
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader><DialogTitle>새 채널</DialogTitle></DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <Field label="채널 이름" htmlFor="channel-name">
            <Input id="channel-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="예: 영업팀" className="h-11 sm:h-9" />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" className="h-11 sm:h-9" onClick={onClose}>취소</Button>
            <Button type="submit" className="h-11 sm:h-9" disabled={!name.trim() || saving}>{saving ? '만드는 중...' : '만들기'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
