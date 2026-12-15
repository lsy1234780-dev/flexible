'use client';

// 정산 관리 (재무 담당 전용). HR.md §5 B안 구현.
// 이체는 은행에서 사람이 한다. 여기서는 "이체했다"는 사실과 이체증만 기록한다.

import { useState } from 'react';
import type { RowSelectionState } from '@tanstack/react-table';
import dayjs from 'dayjs';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { TabBar } from '@/components/ui/tab-bar';
import HeroPanel from '@/components/HeroPanel';
import Panel from '@/components/Panel';
import type { WorkspaceMember } from '@/actions/chat';
import type { ExpenseCategory, ExpenseManagerRow, FinanceData } from '@/actions/expenses';
import { formatMoney } from '@/lib/money';
import BatchDialog from './BatchDialog';
import CategoriesPanel from './CategoriesPanel';
import ClaimTable from './ClaimTable';
import DisputedPanel from './DisputedPanel';
import ManagersPanel from './ManagersPanel';

type Tab = 'toPay' | 'disputed' | 'paid' | 'corporate' | 'categories' | 'managers';

interface Props {
  finance: FinanceData;
  categories: ExpenseCategory[];
  managers: ExpenseManagerRow[];
  members: WorkspaceMember[];
}

const sumOf = (claims: FinanceData['toPay']) => claims.reduce((sum, c) => sum + Number(c.total_amount), 0);

export default function FinanceClient({ finance, categories, managers, members }: Props) {
  const [tab, setTab] = useState<Tab>('toPay');
  const [selection, setSelection] = useState<RowSelectionState>({});
  const [paying, setPaying] = useState(false);
  const [exportMonth, setExportMonth] = useState(dayjs().format('YYYY-MM'));

  const { toPay, disputed, paid, corporate } = finance;
  const selected = toPay.filter((c) => selection[c.id]);
  const people = new Set(toPay.map((c) => c.user_id)).size;

  const tabs: { key: Tab; label: string; count?: number }[] = [
    { key: 'toPay', label: '지급 대기', count: toPay.length },
    { key: 'disputed', label: '이의제기', count: disputed.length },
    { key: 'paid', label: '지급 완료' },
    { key: 'corporate', label: '법인카드' },
    { key: 'categories', label: '경비 항목' },
    { key: 'managers', label: '담당자' },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight text-gray-900 sm:text-2xl">정산 관리</h1>
        {/* 지출일 기준 한 줄에 한 건 (회계 분개, 증빙 대조용) */}
        <div className="flex items-center gap-2">
          <Input type="month" aria-label="내려받을 달" value={exportMonth} onChange={(e) => { if (e.target.value) setExportMonth(e.target.value); }} className="h-11 w-40 bg-white sm:h-9" />
          <Button asChild variant="outline" className="h-11 sm:h-9">
            <a href={`/api/expenses/export?year=${exportMonth.slice(0, 4)}&month=${parseInt(exportMonth.slice(5, 7), 10)}`}><Download size={16} /> 엑셀용 CSV</a>
          </Button>
        </div>
      </div>

      <HeroPanel
        label="이체할 돈"
        headline={formatMoney(sumOf(toPay))}
        note={toPay.length > 0 ? `${people}명, ${toPay.length}건이 승인을 마치고 기다립니다` : '기다리는 경비가 없습니다'}
      >
        {disputed.length > 0 && (
          <div className="flex items-center gap-4 rounded-xl bg-white/10 py-3 pr-3 pl-4">
            <p className="text-sm break-keep">입금이 잘못됐다는 연락이 {disputed.length}건 있습니다</p>
            <Button className="h-11 shrink-0 bg-white text-primary hover:bg-blue-50 sm:h-9" onClick={() => setTab('disputed')}>확인하기</Button>
          </div>
        )}
      </HeroPanel>

      <TabBar label="정산" value={tab} onChange={setTab} tabs={tabs} urgentKey="disputed" />

      {tab === 'toPay' && (
        <Panel title="지급 대기" caption="은행에서 이체를 마친 건을 골라 주세요" flush>
          <ClaimTable claims={toPay} selection={selection} onSelectionChange={setSelection} emptyMessage="지급을 기다리는 경비가 없습니다" />
          {toPay.length > 0 && (
            <div className="flex items-center justify-between gap-3 border-t border-gray-100 px-5 py-3">
              <p className="text-sm text-gray-600 tabular-nums">
                {selected.length > 0 ? <>{selected.length}건, <span className="font-semibold text-gray-900">{formatMoney(sumOf(selected))}</span></> : '고른 건이 없습니다'}
              </p>
              <Button className="h-11 sm:h-9" onClick={() => setPaying(true)} disabled={selected.length === 0}>지급 처리</Button>
            </div>
          )}
        </Panel>
      )}

      {tab === 'disputed' && <DisputedPanel claims={disputed} />}

      {tab === 'paid' && (
        <Panel title="지급 완료" caption="14일 동안 답이 없으면 확인 없이 마감됩니다" flush>
          <ClaimTable claims={paid} showPayment emptyMessage="지급한 경비가 없습니다" />
        </Panel>
      )}

      {tab === 'corporate' && (
        <Panel title="법인카드" caption="환급 없이 증빙만 확인하는 목록입니다" flush>
          <ClaimTable claims={corporate} emptyMessage="승인된 법인카드 경비가 없습니다" />
        </Panel>
      )}

      {tab === 'categories' && <CategoriesPanel categories={categories} />}
      {tab === 'managers' && <ManagersPanel managers={managers} members={members} />}

      {paying && <BatchDialog claims={selected} onClose={() => setPaying(false)} onDone={() => { setPaying(false); setSelection({}); }} />}
    </div>
  );
}
