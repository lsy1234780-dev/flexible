'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import dayjs from 'dayjs';
import { Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import DetailHeader from '@/components/DetailHeader';
import HeroPanel from '@/components/HeroPanel';
import InfoRows from '@/components/InfoRows';
import NoteDialog from '@/components/NoteDialog';
import Panel from '@/components/Panel';
import RecordThread from '@/components/RecordThread';
import ShareToChat from '@/components/ShareToChat';
import StepTrack from '@/components/StepTrack';
import { deleteAsRequest, updateAsStatus } from '@/actions/asRequests';
import { AS_STATUS_LABEL, type AsStatus } from '@/lib/asConstants';
import { confirmDialog } from '@/lib/confirmDialog';
import { AS_STATE_LABEL, AS_STATE_VARIANT, AS_STATUSES, isAsOverdue } from '../asStatus';
import AsProcessPanel from './AsProcessPanel';
import AsRepairPanel from './AsRepairPanel';
import SerialWarranty from './SerialWarranty';

interface AsLog {
  id: string;
  status: AsStatus;
  content: string | null;
  created_by_name: string | null;
  created_at: string;
}

interface AsRequest {
  id: string;
  number: string;
  status: AsStatus;
  customer_name: string | null;
  customer_phone: string | null;
  product_name: string;
  serial_number: string | null;
  symptom: string;
  defective_parts: string[];
  inspection_content: string | null;
  repair_content: string | null;
  assigned_to: string | null;
  estimated_completion_at: string | null;
  completed_at: string | null;
  repair_cost: number | null;
  memo: string | null;
  created_at: string;
  updated_at: string;
  companies: { id: string; name: string } | null;
  products: { id: string; name: string; barcode: string } | null;
  as_logs: AsLog[];
}

/** 이 화면에서 바로 넘길 수 있는 단계. 검수는 검수 화면에서 한다 */
const NEXT_STEP: Partial<Record<AsStatus, { status: AsStatus; label: string }>> = {
  repairing: { status: 'completed', label: '수리 완료' },
  completed: { status: 'returned', label: '반납 완료' },
};

const HEADLINE: Record<AsStatus, string> = {
  received: '검수를 기다리고 있습니다',
  inspecting: '검수하고 있습니다',
  repairing: '수리하고 있습니다',
  completed: '반납만 남았습니다',
  returned: '반납을 마쳤습니다',
};

export default function AsDetailClient({ request }: { request: AsRequest }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [nextOpen, setNextOpen] = useState(false);

  const next = NEXT_STEP[request.status];
  const canInspect = request.status === 'received' || request.status === 'inspecting';
  const step = AS_STATUSES.indexOf(request.status);
  const title = request.number ?? request.product_name ?? 'A/S';

  function handleNext(memo: string) {
    if (!next) return;
    startTransition(async () => {
      const result = await updateAsStatus(request.id, next.status, memo || undefined);
      if (result.error) { toast.error(result.error); return; }
      toast.success(`${next.label}로 바꿨습니다`);
      setNextOpen(false);
      router.refresh();
    });
  }

  async function handleDelete() {
    if (!await confirmDialog('이 A/S 접수를 삭제하시겠습니까?')) return;
    startTransition(async () => {
      const result = await deleteAsRequest(request.id);
      if (result.error) { toast.error(result.error); return; }
      toast.success('삭제 완료');
      router.push('/as');
    });
  }

  return (
    <div className="space-y-5">
      <DetailHeader
        backHref="/as"
        backLabel="A/S 관리"
        title={request.product_name}
        badges={
          <>
            <Badge variant={AS_STATE_VARIANT[request.status]}>{AS_STATE_LABEL[request.status]}</Badge>
            {isAsOverdue(request) && <Badge variant="destructive">예정일 지남</Badge>}
          </>
        }
        meta={`${request.number}, ${dayjs(request.created_at).format('YYYY.MM.DD HH:mm')} 접수`}
      >
        <ShareToChat entityType="as" entityId={request.id} label={title} />
        <Button variant="outline" className="h-11 text-red-700 hover:bg-red-50 hover:text-red-700 sm:h-9" onClick={handleDelete} disabled={isPending}>
          <Trash2 size={16} /> 삭제
        </Button>
        {canInspect && (
          <Button asChild className="h-11 sm:h-9">
            <Link href={`/as/${request.id}/inspect`}>{request.status === 'received' ? '검수 시작' : '검수 계속하기'}</Link>
          </Button>
        )}
        {next && <Button className="h-11 sm:h-9" onClick={() => setNextOpen(true)} disabled={isPending}>{next.label}</Button>}
      </DetailHeader>

      <HeroPanel
        label="지금 상태"
        headline={HEADLINE[request.status]}
        note={[
          request.assigned_to ? `담당 ${request.assigned_to}` : '담당자가 아직 없습니다',
          request.estimated_completion_at && !request.completed_at && `${dayjs(request.estimated_completion_at).format('M월 D일')} 완료 예정`,
        ].filter(Boolean).join(', ')}
      >
        <StepTrack label="A/S 진행 단계" steps={['접수', '검수', '수리', '수리 완료', '반납']} current={request.status === 'returned' ? AS_STATUSES.length : step} />
      </HeroPanel>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-5">
          <Panel title="증상" caption="고객이 말한 내용">
            <p className="text-sm leading-relaxed whitespace-pre-wrap text-gray-800">{request.symptom}</p>
          </Panel>

          <Panel
            title="검수 결과"
            action={canInspect && (
              <Button asChild variant="outline" size="sm" className="h-11 sm:h-8">
                <Link href={`/as/${request.id}/inspect`}>{request.inspection_content ? '검수 수정' : '검수 입력'}</Link>
              </Button>
            )}
          >
            {request.inspection_content
              ? <p className="text-sm leading-relaxed whitespace-pre-wrap text-gray-800">{request.inspection_content}</p>
              : <p className="text-sm text-gray-500">아직 적은 내용이 없습니다</p>}
            {request.defective_parts.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {request.defective_parts.map((part) => <Badge key={part} variant="secondary">{part}</Badge>)}
              </div>
            )}
          </Panel>

          <AsRepairPanel requestId={request.id} content={request.repair_content} />

          <Panel>
            <RecordThread entityType="as" entityId={request.id} entityLabel={title} />
          </Panel>
        </div>

        <div className="min-w-0 space-y-5">
          <AsProcessPanel request={request} />

          <Panel title="고객과 제품">
            <InfoRows
              rows={[
                { label: '거래처', value: request.companies && <Link href={`/companies/${request.companies.id}`} className="text-blue-700 hover:underline">{request.companies.name}</Link> },
                { label: '이름', value: request.customer_name },
                { label: '연락처', value: request.customer_phone && <a href={`tel:${request.customer_phone}`} className="text-blue-700 hover:underline">{request.customer_phone}</a> },
                { label: '제품', value: request.products ? <Link href={`/products/${request.products.id}`} className="text-blue-700 hover:underline">{request.product_name}</Link> : request.product_name },
                { label: '시리얼', value: request.serial_number && <SerialWarranty serial={request.serial_number} /> },
              ]}
            />
          </Panel>

          <Panel title="처리 이력">
            {request.as_logs.length === 0 ? (
              <p className="text-sm text-gray-500">이력이 없습니다</p>
            ) : (
              <ol>
                {[...request.as_logs].reverse().map((log, i, logs) => (
                  <li key={log.id} className="relative pb-4 pl-5 last:pb-0">
                    {i < logs.length - 1 && <span aria-hidden className="absolute top-3 bottom-[-6px] left-[3.5px] w-px bg-gray-200" />}
                    <span aria-hidden className={`absolute top-1.5 left-0 h-2 w-2 rounded-full ${i === 0 ? 'bg-blue-700' : 'bg-gray-300'}`} />
                    <p className="text-sm font-medium text-gray-900">{AS_STATUS_LABEL[log.status] ?? log.status}</p>
                    {log.content && log.content !== AS_STATUS_LABEL[log.status] && <p className="mt-0.5 text-sm break-keep text-gray-700">{log.content}</p>}
                    <p className="mt-0.5 text-[13px] text-gray-500 tabular-nums">
                      {[dayjs(log.created_at).format('MM.DD HH:mm'), log.created_by_name].filter(Boolean).join(', ')}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </Panel>
        </div>
      </div>

      {nextOpen && next && (
        <NoteDialog
          title={next.label}
          description={`${AS_STATE_LABEL[request.status]}에서 다음 단계로 넘깁니다. 남길 말이 있으면 적어 주세요.`}
          placeholder="메모 (선택)"
          submitLabel={next.label}
          pending={isPending}
          onSubmit={handleNext}
          onClose={() => setNextOpen(false)}
        />
      )}
    </div>
  );
}
