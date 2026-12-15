'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Pencil } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import Panel from '@/components/Panel';
import { updateAsRequest } from '@/actions/asRequests';

interface Props {
  requestId: string;
  content: string | null;
}

/** 수리한 내용. */
export default function AsRepairPanel({ requestId, content }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');

  function handleSave() {
    startTransition(async () => {
      const result = await updateAsRequest(requestId, { repair_content: draft });
      if (result.error) { toast.error(result.error); return; }
      toast.success('수리 내용 저장');
      setEditing(false);
      router.refresh();
    });
  }

  return (
    <Panel
      title="수리 내용"
      action={!editing && (
        <Button variant="outline" size="sm" className="h-11 sm:h-8" onClick={() => { setDraft(content ?? ''); setEditing(true); }}>
          <Pencil size={14} /> {content ? '수정' : '작성'}
        </Button>
      )}
    >
      {editing ? (
        <div className="space-y-3">
          <Textarea aria-label="수리 내용" autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} rows={5} placeholder="고친 내용, 바꾼 부품, 시험 결과를 적어 주세요" className="min-h-32" />
          <div className="flex justify-end gap-2">
            <Button variant="outline" className="h-11 sm:h-9" onClick={() => setEditing(false)}>취소</Button>
            <Button className="h-11 sm:h-9" onClick={handleSave} disabled={isPending}>{isPending ? '저장 중...' : '저장'}</Button>
          </div>
        </div>
      ) : content ? (
        <p className="text-sm leading-relaxed whitespace-pre-wrap text-gray-800">{content}</p>
      ) : (
        <p className="text-sm text-gray-500">아직 적은 내용이 없습니다</p>
      )}
    </Panel>
  );
}
