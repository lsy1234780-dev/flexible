'use client';

import { useState } from 'react';
import { type ColumnDef } from '@tanstack/react-table';
import { DataTable } from '@/components/ui/data-table';
import { TabBar } from '@/components/ui/tab-bar';
import HeroPanel from '@/components/HeroPanel';
import SearchInput from '@/components/SearchInput';
import type { CompanyPlRow, MonthlyRow, PlSummary, ProductMarginRow, TransactionRow } from '@/actions/profitLoss';
import { formatMoney } from '@/lib/money';
import MarginRate from './MarginRate';
import MonthlyPanel from './MonthlyPanel';
import PeriodPicker from './PeriodPicker';
import Profit from './Profit';

interface Props {
  data: {
    summary: PlSummary;
    monthly: MonthlyRow[];
    products: ProductMarginRow[];
    companies: CompanyPlRow[];
    monthlyTransactions: Record<string, TransactionRow[]>;
  };
  filters: { from?: string; to?: string };
  defaultTab: string;
}

type Tab = 'overview' | 'products' | 'companies';
type ProductRow = ProductMarginRow & { id: string };
type CompanyRow = CompanyPlRow & { id: string };

const TABS: { key: Tab; label: string }[] = [
  { key: 'overview', label: '월별' },
  { key: 'products', label: '제품별' },
  { key: 'companies', label: '거래처별' },
];

const right = (text: string) => function RightHeader() { return <span className="block w-full text-right">{text}</span>; };
const money = (value: number) => <div className="text-right text-gray-600 tabular-nums">{formatMoney(value)}</div>;
const unitProfit = (p: ProductMarginRow) => (p.qty_sold > 0 ? Math.round(p.profit / p.qty_sold) : 0);

const productColumns: ColumnDef<ProductRow, unknown>[] = [
  {
    accessorKey: 'product_name',
    header: '제품',
    cell: ({ row }) => (
      <div>
        <p className="font-medium text-gray-900">{row.original.product_name}</p>
        <p className="mt-0.5 text-[13px] text-gray-500 tabular-nums">{row.original.barcode}</p>
      </div>
    ),
  },
  { accessorKey: 'qty_sold', header: right('판매 수량'), cell: ({ row }) => <div className="text-right text-gray-600 tabular-nums">{row.original.qty_sold.toLocaleString()}개</div> },
  { accessorKey: 'revenue', header: right('매출'), cell: ({ row }) => money(row.original.revenue) },
  { accessorKey: 'cost', header: right('원가'), cell: ({ row }) => money(row.original.cost) },
  { accessorKey: 'profit', header: right('이익'), cell: ({ row }) => <div className="text-right"><Profit value={row.original.profit} /></div> },
  { accessorKey: 'margin_rate', header: right('이익률'), cell: ({ row }) => <div className="text-right"><MarginRate value={row.original.margin_rate} /></div> },
  { id: 'unit', accessorFn: unitProfit, header: right('개당 이익'), cell: ({ row }) => money(unitProfit(row.original)) },
];

function ShareBar({ percent }: { percent: number }) {
  return (
    <div className="flex items-center gap-2">
      <span aria-hidden className="h-1.5 w-20 overflow-hidden rounded-full bg-gray-100"><span className="block h-full rounded-full bg-blue-600" style={{ width: `${percent}%` }} /></span>
      <span className="w-9 text-right text-gray-600 tabular-nums">{percent}%</span>
    </div>
  );
}

export default function ProfitLossClient({ data, filters, defaultTab }: Props) {
  const { summary, monthly, products, companies, monthlyTransactions } = data;
  const [tab, setTab] = useState<Tab>(TABS.find((t) => t.key === defaultTab)?.key ?? 'overview');
  const [search, setSearch] = useState('');

  const q = search.trim().toLowerCase();
  const productRows = products
    .filter((p) => p.product_name.toLowerCase().includes(q) || p.barcode.includes(q))
    .map((p): ProductRow => ({ ...p, id: p.product_id }));
  const companyRows = companies.filter((c) => c.company_name.toLowerCase().includes(q)).map((c): CompanyRow => ({ ...c, id: c.company_id }));
  const shareOf = (revenue: number) => (summary.total_revenue > 0 ? Math.round((revenue / summary.total_revenue) * 100) : 0);

  const companyColumns: ColumnDef<CompanyRow, unknown>[] = [
    { accessorKey: 'company_name', header: '거래처', cell: ({ row }) => <span className="font-medium text-gray-900">{row.original.company_name}</span> },
    { accessorKey: 'order_count', header: right('거래'), cell: ({ row }) => <div className="text-right text-gray-600 tabular-nums">{row.original.order_count.toLocaleString()}건</div> },
    { accessorKey: 'qty_sold', header: right('수량'), cell: ({ row }) => <div className="text-right text-gray-600 tabular-nums">{row.original.qty_sold.toLocaleString()}개</div> },
    { accessorKey: 'revenue', header: right('매출'), cell: ({ row }) => money(row.original.revenue) },
    { accessorKey: 'cost', header: right('원가'), cell: ({ row }) => money(row.original.cost) },
    { accessorKey: 'profit', header: right('이익'), cell: ({ row }) => <div className="text-right"><Profit value={row.original.profit} /></div> },
    { accessorKey: 'margin_rate', header: right('이익률'), cell: ({ row }) => <div className="text-right"><MarginRate value={row.original.margin_rate} /></div> },
    { id: 'share', accessorFn: (c) => c.revenue, header: '매출 비중', cell: ({ row }) => <ShareBar percent={shareOf(row.original.revenue)} /> },
  ];

  function changeTab(next: Tab) {
    setTab(next);
    setSearch('');
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight text-gray-900 sm:text-2xl">손익 현황</h1>
        <PeriodPicker key={`${filters.from}~${filters.to}`} from={filters.from} to={filters.to} tab={tab} />
      </div>

      <HeroPanel
        label={summary.total_profit < 0 ? '손해' : '남은 이익'}
        headline={formatMoney(Math.abs(summary.total_profit))}
        note={`확정된 수주 기준, 거래 ${summary.order_count.toLocaleString()}건, ${summary.qty_sold.toLocaleString()}개 판매`}
      >
        <dl className="grid grid-cols-2 gap-x-10 gap-y-4 sm:flex">
          {[
            { label: '매출', value: formatMoney(summary.total_revenue) },
            { label: '원가', value: formatMoney(summary.total_cost) },
            { label: '이익률', value: `${summary.margin_rate.toFixed(1)}%` },
          ].map((item) => (
            <div key={item.label}>
              <dt className="text-[13px] text-blue-200">{item.label}</dt>
              <dd className="mt-0.5 text-lg font-semibold tracking-tight whitespace-nowrap tabular-nums sm:text-xl">{item.value}</dd>
            </div>
          ))}
        </dl>
      </HeroPanel>

      <TabBar label="손익 보기" value={tab} onChange={changeTab} tabs={TABS} />

      {tab === 'overview' && <MonthlyPanel monthly={monthly} transactions={monthlyTransactions} />}

      {tab === 'products' && (
        <>
          <SearchInput value={search} onChange={setSearch} placeholder="제품명, 바코드 검색" />
          <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
            <DataTable
              columns={productColumns}
              data={productRows}
              emptyMessage={q ? '검색 결과가 없습니다' : '이 기간에 판매된 제품이 없습니다'}
              renderCard={(p) => (
                <div className="text-sm">
                  <div className="flex justify-between gap-3"><span className="min-w-0 truncate font-medium text-gray-900">{p.product_name}</span><Profit value={p.profit} /></div>
                  <p className="mt-0.5 flex justify-between gap-3 text-[13px] text-gray-500 tabular-nums">
                    <span>{p.qty_sold.toLocaleString()}개, 매출 {formatMoney(p.revenue)}</span><MarginRate value={p.margin_rate} />
                  </p>
                </div>
              )}
            />
          </div>
        </>
      )}

      {tab === 'companies' && (
        <>
          <SearchInput value={search} onChange={setSearch} placeholder="거래처명 검색" />
          <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
            <DataTable
              columns={companyColumns}
              data={companyRows}
              emptyMessage={q ? '검색 결과가 없습니다' : '이 기간에 거래한 곳이 없습니다'}
              renderCard={(c) => (
                <div className="text-sm">
                  <div className="flex justify-between gap-3"><span className="min-w-0 truncate font-medium text-gray-900">{c.company_name}</span><Profit value={c.profit} /></div>
                  <p className="mt-0.5 flex justify-between gap-3 text-[13px] text-gray-500 tabular-nums">
                    <span>거래 {c.order_count.toLocaleString()}건, 매출 {formatMoney(c.revenue)} ({shareOf(c.revenue)}%)</span><MarginRate value={c.margin_rate} />
                  </p>
                </div>
              )}
            />
          </div>
        </>
      )}
    </div>
  );
}
