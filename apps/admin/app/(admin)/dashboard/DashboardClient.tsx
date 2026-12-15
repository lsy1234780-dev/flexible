'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import dayjs from 'dayjs';
import { Settings2, X, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { DashboardStats, DashboardCharts } from '@/actions/dashboard';
import RankedBars from './RankedBars';
import TrendChart from './TrendChart';

const won = (n: number) => `₩${Math.round(n).toLocaleString('ko-KR')}`;
const count = (n: number) => `${n.toLocaleString('ko-KR')}건`;
// 축 눈금용: 12,000,000 → 1,200만
function shortWon(n: number): string {
  if (n >= 100000000) return `${Number((n / 100000000).toFixed(1))}억`;
  if (n >= 10000) return `${Math.round(n / 10000).toLocaleString('ko-KR')}만`;
  return n.toLocaleString('ko-KR');
}

// ── 위젯 정의 ──
// 대시보드는 "사업에 관한 사항과 데이터"만 다룬다 — 개인 할 일/멘션/알림성 위젯(긴급 처리·재고
// 알림·내 멘션)은 인박스가 전담하므로 여기 두지 않는다(중복 방지).
// 클라우드플레어처럼 지표를 직접 조합하는 건 아니고, 미리 만든 차트 중 골라서 추가/제거하는 방식.
type WidgetId =
  | 'orders' | 'quotations' | 'as' | 'receiving' | 'crm'
  | 'revenueTrend' | 'orderCountTrend' | 'topCompanies' | 'topProducts' | 'categoryBreakdown';

interface WidgetDef {
  id: WidgetId;
  label: string;
  href?: string;    // 제목 옆 바로가기
  caption?: string; // 집계 기준
  wide?: boolean;   // 막대·추이 차트는 더 넓게 차지
}

const WIDGET_DEFS: WidgetDef[] = [
  { id: 'orders', label: '수주', href: '/orders' },
  { id: 'quotations', label: '최근 견적', href: '/quotations' },
  { id: 'as', label: 'A/S', href: '/as' },
  { id: 'receiving', label: '입고 대기', href: '/receiving' },
  { id: 'crm', label: '영업 파이프라인', href: '/deals' },
  { id: 'revenueTrend', label: '매출 추이', wide: true },
  { id: 'orderCountTrend', label: '수주 건수 추이', wide: true },
  { id: 'topCompanies', label: '매출 상위 거래처', caption: '최근 12개월 확정 매출', wide: true },
  { id: 'topProducts', label: '매출 상위 제품', caption: '최근 12개월 확정 매출', wide: true },
  { id: 'categoryBreakdown', label: '카테고리별 매출 비중', caption: '최근 12개월 확정 매출', wide: true },
];

const COMPACT_WIDGETS: WidgetId[] = ['orders', 'as', 'receiving'];

// 부서별 기본 위젯 세트
const DEFAULT_WIDGETS: Record<string, WidgetId[]> = {
  sales:      ['crm', 'orders', 'quotations', 'revenueTrend'],
  logistics:  ['receiving', 'orders'],
  warehouse:  ['receiving', 'orders'],
  service:    ['as', 'orders'],
  management: ['orders', 'crm', 'as', 'revenueTrend', 'topCompanies'],
};
const FALLBACK_WIDGETS: WidgetId[] = ['orders', 'crm', 'as'];

function getDefaultWidgets(department: string): WidgetId[] {
  return DEFAULT_WIDGETS[department] ?? FALLBACK_WIDGETS;
}

const STORAGE_KEY = 'dashboard_widgets_v1';

function loadWidgets(department: string): WidgetId[] {
  const validIds = WIDGET_DEFS.map((w) => w.id);
  try {
    const raw = localStorage.getItem(`${STORAGE_KEY}_${department}`);
    // 이전 버전에 있다가 제거된 위젯 id(mentions/inventory)가 저장돼 있을 수 있어 걸러낸다
    if (raw) return (JSON.parse(raw) as WidgetId[]).filter((id) => validIds.includes(id));
  } catch { /* noop */ }
  return getDefaultWidgets(department);
}

function saveWidgets(department: string, widgets: WidgetId[]) {
  try {
    localStorage.setItem(`${STORAGE_KEY}_${department}`, JSON.stringify(widgets));
  } catch { /* noop */ }
}

// ── Props ──
interface Props {
  stats: DashboardStats;
  charts: DashboardCharts;
  department: string;
  departmentLabel: string;
}

export default function DashboardClient({ stats, charts, department, departmentLabel }: Props) {
  const [widgets, setWidgets] = useState<WidgetId[]>([]);
  const [editing, setEditing] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setWidgets(loadWidgets(department));
    setMounted(true);
  }, [department]);

  function removeWidget(id: WidgetId) {
    const next = widgets.filter((w) => w !== id);
    setWidgets(next);
    saveWidgets(department, next);
  }

  function addWidget(id: WidgetId) {
    if (widgets.includes(id)) return;
    const next = [...widgets, id];
    setWidgets(next);
    saveWidgets(department, next);
  }

  const available = WIDGET_DEFS.filter((w) => !widgets.includes(w.id));

  // 매출 추이는 이 화면의 주인공이라 순서와 상관없이 맨 위 패널로 올린다 (추가한 사람에게만 보인다)
  const showRevenue = widgets.includes('revenueTrend');
  // 숫자만 있는 낮은 카드는 따로 한 줄로 모은다 — 키 큰 카드 옆에서 아래가 비어 보이지 않게
  const cardRows = [
    widgets.filter((id) => COMPACT_WIDGETS.includes(id)),
    widgets.filter((id) => id !== 'revenueTrend' && !COMPACT_WIDGETS.includes(id)),
  ].filter((row) => row.length > 0);

  if (!mounted) return null;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-gray-900 sm:text-2xl">대시보드</h1>
          <p className="mt-0.5 text-sm text-gray-500">{departmentLabel} 화면</p>
        </div>
        <Button variant={editing ? 'default' : 'outline'} aria-pressed={editing} onClick={() => setEditing((v) => !v)} className="h-11 px-4 md:h-9">
          <Settings2 size={15} /> {editing ? '편집 완료' : '편집'}
        </Button>
      </div>

      {/* 위젯 추가 영역 (편집 모드) */}
      {editing && (
        <section className="rounded-2xl border border-dashed border-[#c5cfdf] p-4">
          <h2 className="text-sm font-medium text-gray-700">
            {available.length > 0 ? '추가할 위젯을 고르세요' : '모든 위젯이 추가되어 있습니다'}
          </h2>
          {available.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {available.map((w) => (
                <Button key={w.id} variant="outline" onClick={() => addWidget(w.id)} className="h-11 md:h-9">
                  <Plus size={14} /> {w.label}
                </Button>
              ))}
            </div>
          )}
        </section>
      )}

      {showRevenue && (
        <section className="panel-surface relative rounded-2xl px-5 py-5 text-white sm:px-7 sm:py-6">
          {editing && <RemoveButton label="매출 추이" onClick={() => removeWidget('revenueTrend')} />}
          <TrendChart
            dark
            title="확정 매출"
            daily={charts.revenueTrendDaily}
            monthly={charts.revenueTrendMonthly}
            formatValue={won}
            formatAxis={shortWon}
          />
        </section>
      )}

      {/* 카드 수가 몇 개든 줄마다 빈칸 없이 채워지도록 flex로 늘린다 */}
      {cardRows.map((row) => (
        <div key={COMPACT_WIDGETS.includes(row[0]) ? 'compact' : 'detail'} className="flex flex-wrap gap-5">
          {row.map((id) => (
            <WidgetCard key={id} id={id} stats={stats} charts={charts} editing={editing} onRemove={() => removeWidget(id)} />
          ))}
        </div>
      ))}

      {widgets.length === 0 && (
        <div className="rounded-2xl border border-dashed border-[#c5cfdf] py-16 text-center">
          <p className="text-sm text-gray-600">표시할 위젯이 없습니다</p>
          {!editing && (
            <Button variant="outline" onClick={() => setEditing(true)} className="mt-3 h-11 md:h-9">
              <Plus size={14} /> 위젯 추가
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${label} 위젯 제거`}
      className="absolute -right-2 -top-2 z-10 grid h-8 w-8 place-items-center rounded-full bg-white text-gray-600 shadow-md transition-colors hover:bg-red-600 hover:text-white"
    >
      <X size={15} />
    </button>
  );
}

// ── 위젯 카드 래퍼 ──
function WidgetCard({ id, stats, charts, editing, onRemove }: {
  id: WidgetId; stats: DashboardStats; charts: DashboardCharts; editing: boolean; onRemove: () => void;
}) {
  const def = WIDGET_DEFS.find((w) => w.id === id)!;
  const isTrend = id === 'orderCountTrend'; // 추이 차트는 자체 제목이 있다
  return (
    <section
      aria-label={def.label}
      className={cn(
        'relative min-w-0 rounded-2xl bg-white p-5 shadow-sm',
        def.wide ? 'grow-[3] basis-full lg:basis-[420px]' : 'grow-[2] basis-full sm:basis-[290px]',
      )}
    >
      {editing && <RemoveButton label={def.label} onClick={onRemove} />}
      {!isTrend && (
        <div className="mb-4 flex items-baseline justify-between gap-3">
          <h2 className="font-semibold tracking-tight text-gray-900">{def.label}</h2>
          {def.caption && <span className="flex-shrink-0 text-[13px] text-gray-500">{def.caption}</span>}
          {def.href && (
            <Link href={def.href} aria-label={`${def.label} 전체 보기`} className="-my-3 flex-shrink-0 py-3 text-[13px] text-gray-500 transition-colors hover:text-blue-700">
              전체 보기
            </Link>
          )}
        </div>
      )}
      {id === 'orders' && (
        <StatusCounts items={[
          { label: '대기', value: stats.orders.pending, href: '/orders?status=pending' },
          { label: '확정', value: stats.orders.confirmed, href: '/orders?status=confirmed' },
          { label: '출고·완료', value: stats.orders.shipped, href: '/orders?status=shipped' },
        ]} />
      )}
      {id === 'as' && (
        <StatusCounts items={[
          { label: '접수', value: stats.as.received, href: '/as?status=received' },
          { label: '점검 중', value: stats.as.inspecting, href: '/as?status=inspecting' },
          { label: '수리 중', value: stats.as.repairing, href: '/as?status=repairing' },
        ]} />
      )}
      {id === 'receiving' && (
        <StatusCounts items={[
          { label: '대기', value: stats.receiving.pending, href: '/receiving?status=pending' },
          { label: '부분 입고', value: stats.receiving.partial, href: '/receiving?status=partial' },
        ]} />
      )}
      {id === 'quotations' && <QuotationsWidget quotations={stats.quotations} />}
      {id === 'crm' && <CrmWidget stages={stats.crm} />}
      {isTrend && (
        <TrendChart
          title="확정 수주"
          daily={charts.orderCountTrendDaily}
          monthly={charts.orderCountTrendMonthly}
          formatValue={count}
          formatAxis={(n) => n.toLocaleString('ko-KR')}
        />
      )}
      {id === 'topCompanies' && <RankedBars data={charts.topCompanies} formatValue={won} />}
      {id === 'topProducts' && <RankedBars data={charts.topProducts} formatValue={won} />}
      {id === 'categoryBreakdown' && <RankedBars data={charts.categoryBreakdown} formatValue={won} showShare />}
    </section>
  );
}

// ── 개별 위젯 콘텐츠 ──

// 처리 단계 순서대로 나란히 — 숫자를 누르면 그 상태로 걸러진 목록으로 간다
function StatusCounts({ items }: { items: { label: string; value: number; href: string }[] }) {
  return (
    <div className="-mx-2 flex divide-x divide-gray-100">
      {items.map((item) => (
        <Link key={item.label} href={item.href} className="group flex-1 px-1 first:pl-0 last:pr-0">
          <span className="block rounded-lg px-2 py-2 transition-colors group-hover:bg-[#f1f4f9]">
            <span className="block text-[13px] text-gray-500">{item.label}</span>
            <span className={cn('mt-1 block text-[32px] font-semibold leading-none tracking-[-0.03em]', item.value ? 'text-gray-900' : 'text-gray-400')}>
              {item.value.toLocaleString('ko-KR')}
            </span>
          </span>
        </Link>
      ))}
    </div>
  );
}

function QuotationsWidget({ quotations }: { quotations: DashboardStats['quotations'] }) {
  if (quotations.length === 0) return <p className="text-sm text-gray-500">작성한 견적서가 없습니다</p>;
  return (
    <ul className="-my-2 divide-y divide-gray-100">
      {quotations.map((q) => (
        <li key={q.id}>
          <Link href="/quotations" className="group flex min-h-11 items-center justify-between gap-3 py-2.5">
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium text-gray-900 transition-colors group-hover:text-blue-700">{q.company_name}</span>
              <span className="block text-[13px] text-gray-500">{q.quote_number}, {dayjs(q.created_at).format('M월 D일')}</span>
            </span>
            <span className="flex-shrink-0 text-sm font-semibold text-gray-900">{won(q.total)}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function CrmWidget({ stages }: { stages: DashboardStats['crm'] }) {
  if (stages.length === 0) return <p className="text-sm text-gray-500">진행 중인 딜이 없습니다</p>;
  return <RankedBars data={stages.map((s) => ({ name: s.stage, value: s.count }))} formatValue={count} showShare />;
}
