'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import DetailHeader from '@/components/DetailHeader';
import EmptyState from '@/components/EmptyState';
import InfoRows from '@/components/InfoRows';
import Panel from '@/components/Panel';
import { completeInspection, updateAsStatus } from '@/actions/asRequests';
import type { AsStatus } from '@/lib/asConstants';
import { AS_STATE_LABEL, AS_STATE_VARIANT } from '../../asStatus';
import PartPicker from '../../PartPicker';

interface AsRequest {
  id: string;
  number: string;
  status: AsStatus;
  customer_name: string | null;
  product_name: string;
  serial_number: string | null;
  symptom: string;
  defective_parts: string[];
  inspection_content: string | null;
  companies: { id: string; name: string } | null;
}

interface Props {
  request: AsRequest;
  currentUserName: string;
}

export default function InspectClient({ request, currentUserName }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [inspectionContent, setInspectionContent] = useState(request.inspection_content ?? '');
  const [selectedParts, setSelectedParts] = useState<string[]>(request.defective_parts ?? []);
  const [customPart, setCustomPart] = useState('');

  // 접수 상태로 들어왔으면 먼저 검수중으로 전환
  const [started, setStarted] = useState(request.status === 'inspecting');
  const status: AsStatus = started ? 'inspecting' : 'received';

  function togglePart(part: string) {
    setSelectedParts((prev) => (prev.includes(part) ? prev.filter((p) => p !== part) : [...prev, part]));
  }

  function addCustomPart() {
    const trimmed = customPart.trim();
    if (!trimmed) return;
    if (!selectedParts.includes(trimmed)) setSelectedParts((prev) => [...prev, trimmed]);
    setCustomPart('');
  }

  function handleStartInspection() {
    startTransition(async () => {
      const result = await updateAsStatus(request.id, 'inspecting', '검수 시작', currentUserName || '검수자');
      if (result.error) { toast.error(result.error); return; }
      setStarted(true);
    });
  }

  function handleComplete() {
    if (!inspectionContent.trim()) { toast.error('고장 진단 내용을 입력해주세요'); return; }
    startTransition(async () => {
      const result = await completeInspection(request.id, inspectionContent, selectedParts, currentUserName || '검수자');
      if (result.error) { toast.error(result.error); return; }
      toast.success('검수를 마치고 수리로 넘겼습니다');
      router.push(`/as/${request.id}`);
    });
  }

  return (
    <div className="space-y-5">
      <DetailHeader
        backHref={`/as/${request.id}`}
        backLabel="A/S 상세"
        title={request.product_name}
        badges={<Badge variant={AS_STATE_VARIANT[status]}>{AS_STATE_LABEL[status]}</Badge>}
        meta={[request.number, currentUserName && `검수자 ${currentUserName}`].filter(Boolean).join(', ')}
      />

      <div className="grid gap-5 lg:grid-cols-[320px_minmax(0,1fr)]">
        <Panel title="접수 내용" className="self-start">
          <p className="mb-4 text-sm leading-relaxed whitespace-pre-wrap text-gray-800">{request.symptom}</p>
          <div className="border-t border-gray-100 pt-4">
            <InfoRows
              rows={[
                { label: '거래처', value: request.companies?.name },
                { label: '이름', value: request.customer_name },
                { label: '시리얼', value: request.serial_number },
              ]}
            />
          </div>
        </Panel>

        {started ? (
          <div className="min-w-0 space-y-5">
            <Panel title="고장 진단" caption="꼭 적어야 합니다">
              <Textarea
                aria-label="고장 진단"
                value={inspectionContent}
                onChange={(e) => setInspectionContent(e.target.value)}
                rows={6}
                placeholder="예) 충전 포트 핀이 부식됨. 배터리 완전 방전. 외부 충격 흔적 없음."
                className="min-h-36"
              />
            </Panel>

            <Panel title="고장 부위" caption={selectedParts.length > 0 ? `${selectedParts.length}개 고름` : '여러 개 고를 수 있습니다'}>
              <PartPicker selected={selectedParts} onToggle={togglePart} />
              <div className="mt-3 flex max-w-sm gap-2">
                <Input
                  aria-label="목록에 없는 고장 부위"
                  value={customPart}
                  onChange={(e) => setCustomPart(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) addCustomPart(); }}
                  placeholder="목록에 없으면 직접 입력"
                  className="h-11 sm:h-9"
                />
                <Button variant="outline" className="h-11 sm:h-9" onClick={addCustomPart}>추가</Button>
              </div>
            </Panel>

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button asChild variant="outline" className="h-11 sm:h-10"><Link href={`/as/${request.id}`}>나중에 계속</Link></Button>
              <Button className="h-11 sm:h-10" onClick={handleComplete} disabled={isPending || !inspectionContent.trim()}>
                {isPending ? '처리 중...' : '검수 마치고 수리로 넘기기'}
              </Button>
            </div>
          </div>
        ) : (
          <Panel>
            <EmptyState
              title="아직 검수를 시작하지 않았습니다"
              description="시작하면 상태가 '검수 중'으로 바뀌고 진단 내용을 적을 수 있습니다"
              action={<Button className="h-11 sm:h-10" onClick={handleStartInspection} disabled={isPending}>{isPending ? '처리 중...' : '검수 시작'}</Button>}
            />
          </Panel>
        )}
      </div>
    </div>
  );
}
