'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import dayjs from 'dayjs';
import { Pencil } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import Field from '@/components/Field';
import InfoRows from '@/components/InfoRows';
import Panel from '@/components/Panel';
import { updateAsRequest } from '@/actions/asRequests';
import { formatMoney } from '@/lib/money';
import { isAsOverdue } from '../asStatus';

interface Props {
  request: {
    id: string;
    assigned_to: string | null;
    estimated_completion_at: string | null;
    completed_at: string | null;
    repair_cost: number | null;
    memo: string | null;
  };
}

const input = 'h-11 sm:h-9';

/** 담당자, 예정일, 비용. 보다가 바로 고칠 수 있다. */
export default function AsProcessPanel({ request }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [editing, setEditing] = useState(false);
  const [assigned, setAssigned] = useState('');
  const [cost, setCost] = useState('');
  const [estimated, setEstimated] = useState('');
  const [memo, setMemo] = useState('');

  function startEdit() {
    setAssigned(request.assigned_to ?? '');
    setCost(request.repair_cost?.toString() ?? '');
    setEstimated(request.estimated_completion_at ?? '');
    setMemo(request.memo ?? '');
    setEditing(true);
  }

  function handleSave() {
    startTransition(async () => {
      const result = await updateAsRequest(request.id, {
        assigned_to: assigned || undefined,
        repair_cost: cost ? Number(cost) : null,
        estimated_completion_at: estimated || undefined,
        memo: memo || undefined,
      });
      if (result.error) { toast.error(result.error); return; }
      toast.success('저장 완료');
      setEditing(false);
      router.refresh();
    });
  }

  if (editing) {
    return (
      <Panel title="처리 정보">
        <div className="space-y-3">
          <Field label="담당자" htmlFor="edit-assigned"><Input id="edit-assigned" value={assigned} onChange={(e) => setAssigned(e.target.value)} className={input} /></Field>
          <Field label="완료 예정일" htmlFor="edit-due"><Input id="edit-due" type="date" value={estimated} onChange={(e) => setEstimated(e.target.value)} className={input} /></Field>
          <Field label="수리 비용 (원)" htmlFor="edit-cost"><Input id="edit-cost" type="number" min={0} value={cost} onChange={(e) => setCost(e.target.value)} className={input} /></Field>
          <Field label="메모" htmlFor="edit-memo"><Input id="edit-memo" value={memo} onChange={(e) => setMemo(e.target.value)} className={input} /></Field>
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="outline" className="h-11 sm:h-9" onClick={() => setEditing(false)}>취소</Button>
            <Button className="h-11 sm:h-9" onClick={handleSave} disabled={isPending}>{isPending ? '저장 중...' : '저장'}</Button>
          </div>
        </div>
      </Panel>
    );
  }

  const due = request.estimated_completion_at && dayjs(request.estimated_completion_at).format('YYYY.MM.DD');
  return (
    <Panel
      title="처리 정보"
      action={<Button variant="outline" size="sm" className="h-11 sm:h-8" onClick={startEdit}><Pencil size={14} /> 수정</Button>}
    >
      <InfoRows
        rows={[
          { label: '담당자', value: request.assigned_to },
          { label: '완료 예정', value: due && (isAsOverdue(request) ? <span className="font-medium text-red-700">{due} 지남</span> : due) },
          ...(request.completed_at ? [{ label: '수리 완료', value: dayjs(request.completed_at).format('YYYY.MM.DD HH:mm') }] : []),
          { label: '수리 비용', value: request.repair_cost !== null && formatMoney(request.repair_cost) },
          { label: '메모', value: request.memo },
        ]}
      />
    </Panel>
  );
}
