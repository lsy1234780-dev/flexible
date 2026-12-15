'use client';

import { useState } from 'react';
import Field from '@/components/Field';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { ALL_MENUS } from '@/lib/roles';
import ToggleChip from './ToggleChip';
import type { RoleGroup } from './settings.types';

interface GroupDialogProps {
  group: RoleGroup | null;
  pending: boolean;
  onSave: (name: string, description: string, menus: string[]) => void;
  onClose: () => void;
}

/** 권한 그룹을 만들거나 고치는 창. */
export default function GroupDialog({ group, pending, onSave, onClose }: GroupDialogProps) {
  const [name, setName] = useState(group?.name ?? '');
  const [description, setDescription] = useState(group?.description ?? '');
  const [menus, setMenus] = useState<string[]>(group?.allowed_menus ?? []);

  const toggle = (href: string) =>
    setMenus((prev) => (prev.includes(href) ? prev.filter((m) => m !== href) : [...prev, href]));

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md">
        <DialogHeader><DialogTitle>{group ? '권한 그룹 수정' : '새 권한 그룹'}</DialogTitle></DialogHeader>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); onSave(name.trim(), description.trim(), menus); }}>
          <Field label="이름" htmlFor="group-name">
            <Input id="group-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="예: 가을 행사 TF" className="h-11 sm:h-9" />
          </Field>
          <Field label="설명" htmlFor="group-desc" optional>
            <Input id="group-desc" value={description} onChange={(e) => setDescription(e.target.value)} className="h-11 sm:h-9" />
          </Field>
          <Field label="볼 수 있는 메뉴">
            <div className="flex flex-wrap gap-1.5">
              {ALL_MENUS.map((m) => <ToggleChip key={m.href} on={menus.includes(m.href)} onClick={() => toggle(m.href)}>{m.label}</ToggleChip>)}
            </div>
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" className="h-11 sm:h-9" onClick={onClose}>취소</Button>
            <Button type="submit" className="h-11 sm:h-9" disabled={pending || !name.trim()}>{pending ? '저장 중...' : '저장'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
