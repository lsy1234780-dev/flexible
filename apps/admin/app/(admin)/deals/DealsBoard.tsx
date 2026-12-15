'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Plus, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { createDeal, moveDealStage } from '@/actions/deals';
import CountUp from '@/components/CountUp';
import DealSheet from './DealSheet';
import StageShareBar from './StageShareBar';
import { stageTone } from './stageTone';
import type { DealCard } from './page';

interface Stage {
  id: string;
  name: string;
  kind: string;
  color: string | null;
  sort_order: number;
}

interface Forecast {
  byStage: { stageId: string; name: string; kind: string; total: number; count: number }[];
  openTotal: number;
  wonTotal: number;
  weightedForecast?: number;
}

interface Props {
  stages: Stage[];
  deals: DealCard[];
  forecast: Forecast;
  companies: { id: string; name: string }[];
}

const won = (n: number) => `₩${Math.round(n).toLocaleString('ko-KR')}`;
// '2026-08-15' → '26. 8. 15'
const shortDate = (date: string) => {
  const [year, month, day] = date.split('-');
  return `${year.slice(2)}. ${Number(month)}. ${Number(day)}`;
};

export default function DealsBoard({ stages, deals, forecast, companies }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [dragId, setDragId] = useState<string | null>(null);
  const [overStage, setOverStage] = useState<string | null>(null);
  const [openDeal, setOpenDeal] = useState<DealCard | null>(null);

  // 딜 추가 다이얼로그
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({ title: '', company_id: '', value: '', expected_close_date: '', source: '' });

  function handleCreate() {
    if (!form.title.trim()) { toast.error('딜 이름을 입력하세요'); return; }
    startTransition(async () => {
      const result = await createDeal({
        title: form.title,
        company_id: form.company_id || null,
        value: form.value ? Number(form.value) : 0,
        expected_close_date: form.expected_close_date || null,
        source: form.source || null,
      });
      if (result?.error) { toast.error(result.error); return; }
      toast.success('딜이 추가되었습니다');
      setCreateOpen(false);
      setForm({ title: '', company_id: '', value: '', expected_close_date: '', source: '' });
      router.refresh();
    });
  }

  function handleDrop(stageId: string) {
    setOverStage(null);
    const id = dragId;
    setDragId(null);
    if (id) moveDeal(id, stageId);
  }

  function moveDeal(id: string, stageId: string) {
    const deal = deals.find((d) => d.id === id);
    if (!deal || deal.stage_id === stageId) return;
    startTransition(async () => {
      const result = await moveDealStage(id, stageId);
      if (result?.error) { toast.error(result.error); return; }
      router.refresh();
    });
  }

  const dealsByStage = (stageId: string) => deals.filter((d) => d.stage_id === stageId);

  // '다음 단계로 옮기기'의 순서 — 실패 단계는 건너뛴다
  const flowStages = stages.filter((s) => s.kind !== 'lost');
  const stageTotal = (stageId: string) =>
    dealsByStage(stageId).reduce((sum, d) => sum + Number(d.value ?? 0), 0);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight text-gray-900 sm:text-2xl">영업 파이프라인</h1>
        <Button onClick={() => setCreateOpen(true)} className="h-11 px-4 md:h-10">
          <Plus size={16} /> 딜 추가
        </Button>
      </div>

      {/* 매출 예측 + 단계별 비중 */}
      <section className="panel-surface rounded-2xl px-5 py-5 text-white sm:px-7 sm:py-6">
        <div className="mb-7 flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
          <div>
            <p className="text-sm text-blue-200">진행 중 금액</p>
            <CountUp value={forecast.openTotal} format={won} className="mt-1 block whitespace-nowrap text-3xl font-semibold leading-none tracking-[-0.03em] sm:text-[40px]" />
          </div>
          <dl className="flex gap-8 sm:gap-10">
            {forecast.weightedForecast !== undefined && (
              <div>
                <dt className="text-[13px] text-blue-200">가중 예측</dt>
                <dd><CountUp value={forecast.weightedForecast} format={won} className="whitespace-nowrap text-base font-medium tracking-tight sm:text-lg" /></dd>
              </div>
            )}
            <div>
              <dt className="text-[13px] text-blue-200">계약 금액</dt>
              <dd><CountUp value={forecast.wonTotal} format={won} className="whitespace-nowrap text-base font-medium tracking-tight sm:text-lg" /></dd>
            </div>
          </dl>
        </div>
        <StageShareBar
          stages={stages
            .filter((s) => s.kind === 'open')
            .map((s) => ({ id: s.id, name: s.name, color: stageTone(stages, s), total: stageTotal(s.id) }))}
          formatAmount={won}
        />
      </section>

      {/* 칸반 */}
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-4">
        {stages.map((stage) => {
          const items = dealsByStage(stage.id);
          const tone = stageTone(stages, stage);
          const next = stage.kind === 'open' ? flowStages[flowStages.findIndex((s) => s.id === stage.id) + 1] : undefined;
          return (
            <div
              key={stage.id}
              data-stage={stage.id}
              onDragOver={(e) => { e.preventDefault(); setOverStage(stage.id); }}
              onDragLeave={(e) => {
                if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
                setOverStage((s) => (s === stage.id ? null : s));
              }}
              onDrop={() => handleDrop(stage.id)}
              className={cn(
                'flex min-h-[440px] w-64 flex-shrink-0 flex-col rounded-2xl p-2 transition-colors md:w-auto md:min-w-[212px] md:flex-1',
                overStage === stage.id ? 'bg-blue-100/70' : 'bg-[#e9edf4]/70',
              )}
            >
              <div className="flex items-baseline gap-2 px-2 pb-3 pt-2">
                <span className="h-2 w-2 flex-shrink-0 -translate-y-px rounded-full" style={{ background: tone }} />
                <span className="truncate text-sm font-semibold text-gray-900">{stage.name}</span>
                <span className="flex-shrink-0 text-[13px] text-gray-500">{items.length}</span>
                <CountUp value={stageTotal(stage.id)} format={won} className="ml-auto flex-shrink-0 text-[13px] text-gray-600" />
              </div>

              <div className="flex flex-1 flex-col gap-2">
                {items.map((deal) => (
                  <div
                    key={deal.id}
                    draggable
                    onDragStart={() => setDragId(deal.id)}
                    onDragEnd={() => { setDragId(null); setOverStage(null); }}
                    className={cn(
                      'group cursor-grab rounded-xl bg-white shadow-sm transition-shadow hover:shadow-md active:cursor-grabbing',
                      dragId === deal.id && 'opacity-40',
                    )}
                  >
                    <button
                      onClick={() => setOpenDeal(deal)}
                      className="block w-full rounded-xl px-4 pb-3 pt-3.5 text-left"
                    >
                      <span className="line-clamp-2 text-sm font-medium leading-snug text-gray-900">{deal.title}</span>
                      {deal.companies && (
                        <span className="mt-0.5 block truncate text-[13px] text-gray-500">{deal.companies.name}</span>
                      )}
                      <span className="mt-3 block text-[17px] font-semibold leading-none tracking-tight text-gray-900">{won(Number(deal.value ?? 0))}</span>
                    </button>
                    {(deal.expected_close_date || next) && (
                      <div className="mx-4 flex min-h-11 items-center justify-between gap-2 border-t border-gray-100 text-xs text-gray-500 md:min-h-9">
                        <span className="whitespace-nowrap">{deal.expected_close_date && `${shortDate(deal.expected_close_date)} 마감`}</span>
                        {next && (
                          <button
                            onClick={() => moveDeal(deal.id, next.id)}
                            disabled={isPending}
                            aria-label={`${deal.title}, ${next.name} 단계로 옮기기`}
                            className="-mr-1.5 flex min-h-11 min-w-0 items-center gap-0.5 rounded-md px-1.5 font-medium text-gray-600 transition-colors hover:text-blue-700 group-hover:text-blue-700 disabled:opacity-50 md:min-h-7"
                          >
                            <span className="truncate">{next.name} 단계로</span>
                            <ChevronRight size={13} className="flex-shrink-0" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
                {items.length === 0 && (
                  <p className="py-10 text-center text-[13px] text-gray-500">딜 없음</p>
                )}
              </div>
            </div>
          );
        })}
        {stages.length === 0 && (
          <p className="text-sm text-gray-500">파이프라인 단계가 없습니다. 새로고침하면 기본 단계가 생성됩니다.</p>
        )}
      </div>

      {/* 딜 추가 다이얼로그 */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>딜 추가</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>딜 이름 *</Label>
              <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="예: 정욱상사 로봇 납품" className="mt-1.5" autoFocus />
            </div>
            <div>
              <Label>거래처</Label>
              <Select value={form.company_id} onValueChange={(v) => setForm({ ...form, company_id: v })}>
                <SelectTrigger className="mt-1.5 w-full"><SelectValue placeholder="선택 안 함" /></SelectTrigger>
                <SelectContent>
                  {companies.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>예상 매출(₩)</Label>
                <Input type="number" value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} className="mt-1.5" />
              </div>
              <div>
                <Label>예상 마감일</Label>
                <Input type="date" value={form.expected_close_date} onChange={(e) => setForm({ ...form, expected_close_date: e.target.value })} className="mt-1.5" />
              </div>
            </div>
            <div>
              <Label>유입 경로</Label>
              <Input value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} placeholder="추천 / 인바운드 / 광고…" className="mt-1.5" />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="outline" onClick={() => setCreateOpen(false)}>취소</Button>
              <Button onClick={handleCreate} disabled={isPending}>추가</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* 딜 상세 + 통합 타임라인 */}
      {openDeal && (
        <DealSheet
          deal={openDeal}
          stages={stages}
          companies={companies}
          onClose={() => setOpenDeal(null)}
        />
      )}
    </div>
  );
}
