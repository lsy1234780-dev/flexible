'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Plus, ArrowRight } from 'lucide-react';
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
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight text-gray-900">영업 파이프라인</h1>
        <Button onClick={() => setCreateOpen(true)} className="h-11 rounded-xl px-4">
          <Plus size={16} /> 딜 추가
        </Button>
      </div>

      {/* 매출 예측 + 단계별 비중 */}
      <div className="grid grid-cols-2 items-center gap-x-6 gap-y-3 rounded-3xl bg-gradient-to-r from-sidebar to-[#1c3a7a] px-5 py-4 text-white sm:px-6 lg:grid-cols-[auto_minmax(0,1fr)_auto]">
        <div>
          <p className="text-[13px] text-blue-200">진행 중 금액</p>
          <CountUp value={forecast.openTotal} format={won} className="block whitespace-nowrap text-xl font-bold tracking-tight sm:text-3xl" />
          {forecast.weightedForecast !== undefined && (
            <p className="mt-0.5 text-[13px] text-blue-200">
              가중 예측 <CountUp value={forecast.weightedForecast} format={won} className="font-semibold text-white" />
            </p>
          )}
        </div>
        <div className="order-last col-span-2 lg:order-none lg:col-span-1">
          <StageShareBar
            stages={stages
              .filter((s) => s.kind === 'open')
              .map((s) => ({ id: s.id, name: s.name, color: s.color ?? '#94a3b8', total: stageTotal(s.id) }))}
            formatAmount={won}
          />
        </div>
        <div className="self-start text-right lg:self-center lg:text-left">
          <p className="text-[13px] text-blue-200">계약 금액</p>
          <CountUp value={forecast.wonTotal} format={won} className="block whitespace-nowrap text-xl font-bold tracking-tight sm:text-3xl" />
        </div>
      </div>

      {/* 칸반 — 칸 색은 워크스페이스가 저장한 단계 색을 옅게 깔아 쓴다 */}
      <div className="flex gap-3 overflow-x-auto pb-4">
        {stages.map((stage, index) => {
          const items = dealsByStage(stage.id);
          const color = stage.color ?? '#94a3b8';
          const next = stage.kind === 'open' ? flowStages[flowStages.findIndex((s) => s.id === stage.id) + 1] : undefined;
          return (
            <div
              key={stage.id}
              onDragOver={(e) => { e.preventDefault(); setOverStage(stage.id); }}
              onDragLeave={(e) => {
                if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
                setOverStage((s) => (s === stage.id ? null : s));
              }}
              onDrop={() => handleDrop(stage.id)}
              style={{
                background: `color-mix(in srgb, ${color} 17%, white)`,
                boxShadow: overStage === stage.id ? `inset 0 0 0 2px ${color}` : undefined,
                animationDelay: `${index * 60}ms`,
              }}
              className="mockup-in flex min-h-[420px] w-64 flex-shrink-0 flex-col rounded-3xl p-3 transition-shadow md:w-auto md:min-w-[208px] md:flex-1"
            >
              <div className="px-1.5 pb-3 pt-1">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 flex-shrink-0 rounded-full" style={{ background: color }} />
                  <span className="truncate text-[15px] font-bold text-gray-900">{stage.name}</span>
                  <span className="flex-shrink-0 text-[13px] text-gray-600">{items.length}건</span>
                </div>
                <CountUp value={stageTotal(stage.id)} format={won} className="mt-0.5 block text-sm text-gray-700" />
              </div>

              <div className="flex flex-1 flex-col gap-2.5">
                {items.map((deal) => (
                  <div
                    key={deal.id}
                    draggable
                    onDragStart={() => setDragId(deal.id)}
                    onDragEnd={() => { setDragId(null); setOverStage(null); }}
                    className={cn(
                      'cursor-grab rounded-2xl bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md active:cursor-grabbing',
                      dragId === deal.id && 'opacity-40',
                    )}
                  >
                    <button
                      onClick={() => setOpenDeal(deal)}
                      className={cn('block w-full rounded-2xl p-3.5 text-left', next && 'pb-1.5')}
                    >
                      <span className="line-clamp-2 text-sm font-semibold text-gray-900">{deal.title}</span>
                      {deal.companies && (
                        <span className="mt-0.5 block truncate text-[13px] text-gray-500">{deal.companies.name}</span>
                      )}
                      <span className="mt-2 block text-lg font-bold tracking-tight text-gray-900">{won(Number(deal.value ?? 0))}</span>
                      {deal.expected_close_date && (
                        <span className="block text-xs text-gray-500">마감 {deal.expected_close_date}</span>
                      )}
                    </button>
                    {next && (
                      <button
                        onClick={() => moveDeal(deal.id, next.id)}
                        disabled={isPending}
                        className="flex min-h-11 w-full items-center gap-1 rounded-b-2xl px-3.5 text-left text-[13px] font-medium text-blue-700 hover:underline disabled:opacity-50 md:min-h-9"
                      >
                        {next.name} 단계로 옮기기 <ArrowRight size={13} />
                      </button>
                    )}
                  </div>
                ))}
                {items.length === 0 && (
                  <p className="py-8 text-center text-[13px] text-gray-500">딜 없음</p>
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
          <div className="space-y-3">
            <div>
              <Label>딜 이름 *</Label>
              <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="예: 정욱상사 로봇 납품" className="mt-1" autoFocus />
            </div>
            <div>
              <Label>거래처</Label>
              <Select value={form.company_id} onValueChange={(v) => setForm({ ...form, company_id: v })}>
                <SelectTrigger className="mt-1"><SelectValue placeholder="선택 안 함" /></SelectTrigger>
                <SelectContent>
                  {companies.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>예상 매출(₩)</Label>
                <Input type="number" value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} className="mt-1" />
              </div>
              <div>
                <Label>예상 마감일</Label>
                <Input type="date" value={form.expected_close_date} onChange={(e) => setForm({ ...form, expected_close_date: e.target.value })} className="mt-1" />
              </div>
            </div>
            <div>
              <Label>유입 경로</Label>
              <Input value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} placeholder="추천 / 인바운드 / 광고…" className="mt-1" />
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
