'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { type ColumnDef } from '@tanstack/react-table';
import dayjs from 'dayjs';
import { Plus } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/ui/data-table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import HeroCounts from '@/components/HeroCounts';
import HeroPanel from '@/components/HeroPanel';
import SearchInput from '@/components/SearchInput';
import WarrantyBadge from '@/components/WarrantyBadge';
import type { AsStatus } from '@/lib/asConstants';
import { cn } from '@/lib/utils';
import { AS_STATE_LABEL, AS_STATE_VARIANT, AS_STATUSES, getAsHref, isAsOverdue } from './asStatus';
import CreateAsDialog from './CreateAsDialog';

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
  assigned_to: string | null;
  estimated_completion_at: string | null;
  completed_at: string | null;
  repair_cost: number | null;
  created_at: string;
  updated_at: string;
  companies: { id: string; name: string } | null;
  products: { id: string; name: string; barcode: string } | null;
}

interface Props {
  requests: AsRequest[];
  companies: { id: string; name: string }[];
  products: { id: string; name: string; barcode: string }[];
  currentUserName: string;
  warrantyMap?: Record<string, string | null>;
}

const ALL = '_all';

function StateBadge({ status }: { status: AsStatus }) {
  return <Badge variant={AS_STATE_VARIANT[status]}>{AS_STATE_LABEL[status]}</Badge>;
}

function DueDate({ request }: { request: AsRequest }) {
  if (!request.estimated_completion_at) return <span className="text-gray-500">-</span>;
  const overdue = isAsOverdue(request);
  return (
    <span className={cn('tabular-nums', overdue ? 'font-medium text-red-700' : 'text-gray-600')}>
      {dayjs(request.estimated_completion_at).format('MM.DD')}{overdue && ' 지남'}
    </span>
  );
}

/** 실제 접수 건에 나온 것만 모아 이름순으로 */
function toOptions(entries: [string, string][]) {
  return [...new Map(entries)].sort((a, b) => a[1].localeCompare(b[1]));
}

export default function AsListClient({ requests, companies, products, currentUserName, warrantyMap = {} }: Props) {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [myOnly, setMyOnly] = useState(false);
  const [statusFilter, setStatusFilter] = useState<AsStatus | null>(null);
  const [companyFilter, setCompanyFilter] = useState(ALL);
  const [productFilter, setProductFilter] = useState(ALL);
  const [showCreate, setShowCreate] = useState(false);

  const companyOptions = useMemo(() => toOptions(requests.flatMap((r) => (r.companies ? [[r.companies.id, r.companies.name] as [string, string]] : []))), [requests]);
  const productOptions = useMemo(() => toOptions(requests.map((r) => (r.products ? [r.products.id, r.products.name] : [r.product_name, r.product_name]))), [requests]);

  const hasFilter = !!(statusFilter || search || myOnly || companyFilter !== ALL || productFilter !== ALL);
  const q = search.toLowerCase();
  const matched = requests.filter((r) => (
    (!myOnly || r.assigned_to === currentUserName)
    && (!statusFilter || r.status === statusFilter)
    && (companyFilter === ALL || r.companies?.id === companyFilter)
    && (productFilter === ALL || r.products?.id === productFilter || r.product_name === productFilter)
    && (!q || [r.number, r.product_name, r.customer_name, r.serial_number, r.companies?.name].some((v) => v?.toLowerCase().includes(q)))
  ));
  // 끝난 건은 따로 찾을 때만 보여준다. 나머지는 앞 단계부터 줄을 세운다
  const visible = (hasFilter ? matched : matched.filter((r) => r.status !== 'returned'))
    .sort((a, b) => AS_STATUSES.indexOf(a.status) - AS_STATUSES.indexOf(b.status));

  const count = (status: AsStatus) => requests.filter((r) => r.status === status).length;
  const returned = count('returned');
  const overdue = requests.filter(isAsOverdue).length;
  const myCount = requests.filter((r) => r.assigned_to === currentUserName).length;

  function clearFilters() {
    setSearch('');
    setMyOnly(false);
    setStatusFilter(null);
    setCompanyFilter(ALL);
    setProductFilter(ALL);
  }

  const columns: ColumnDef<AsRequest, unknown>[] = [
    {
      accessorKey: 'number',
      header: '접수',
      cell: ({ row }) => (
        <div className="tabular-nums">
          <p className="text-gray-900">{row.original.number}</p>
          <p className="mt-0.5 text-[13px] text-gray-500">{dayjs(row.original.created_at).format('MM.DD')}</p>
        </div>
      ),
    },
    {
      accessorKey: 'product_name',
      header: '제품과 증상',
      cell: ({ row }) => (
        <div className="max-w-48 xl:max-w-80">
          <p className="truncate font-medium text-gray-900">{row.original.product_name}</p>
          <p className="mt-0.5 truncate text-[13px] text-gray-500">{row.original.symptom}</p>
        </div>
      ),
    },
    {
      id: 'customer',
      accessorFn: (r) => r.companies?.name ?? r.customer_name ?? '',
      header: '고객',
      cell: ({ row }) => {
        const [main, sub] = [row.original.companies?.name, row.original.customer_name].filter(Boolean);
        return (
          <div>
            <p className="text-gray-700">{main ?? '-'}</p>
            {sub && <p className="mt-0.5 text-[13px] text-gray-500">{sub}</p>}
          </div>
        );
      },
    },
    {
      id: 'warranty',
      header: '시리얼과 보증',
      enableSorting: false,
      cell: ({ row }) => {
        const serial = row.original.serial_number;
        if (!serial) return <span className="text-gray-500">-</span>;
        return (
          <div>
            <p className="text-gray-600 tabular-nums">{serial}</p>
            {serial in warrantyMap && <div className="mt-1"><WarrantyBadge shippedAt={warrantyMap[serial]} unknownLabel="보증 대상 아님" /></div>}
          </div>
        );
      },
    },
    {
      accessorKey: 'estimated_completion_at',
      header: '담당과 예정일',
      cell: ({ row }) => (
        <div>
          <p className={row.original.assigned_to ? 'text-gray-700' : 'text-amber-800'}>{row.original.assigned_to ?? '미배정'}</p>
          {row.original.estimated_completion_at && <p className="mt-0.5 text-[13px]"><DueDate request={row.original} /></p>}
        </div>
      ),
    },
    { accessorKey: 'status', header: '상태', enableSorting: false, cell: ({ row }) => <StateBadge status={row.original.status} /> },
  ];

  const emptyMessage = requests.length === 0 ? '접수된 A/S가 없습니다' : hasFilter ? '조건에 맞는 A/S가 없습니다' : '처리할 A/S가 없습니다';

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight text-gray-900 sm:text-2xl">A/S 관리</h1>
        <Button className="h-11 sm:h-9" onClick={() => setShowCreate(true)}><Plus size={16} /> A/S 접수</Button>
      </div>

      <HeroPanel
        label="처리할 A/S"
        headline={`${requests.length - returned}건`}
        note={overdue > 0 ? `${overdue}건은 완료 예정일이 지났습니다` : '예정일이 지난 건은 없습니다'}
      >
        <HeroCounts
          label="A/S 상태"
          value={statusFilter}
          onSelect={(next) => setStatusFilter(next === statusFilter ? null : next)}
          items={AS_STATUSES.map((key) => ({ key, label: AS_STATE_LABEL[key], count: count(key) }))}
        />
      </HeroPanel>

      <div className="flex flex-wrap items-center gap-2">
        <SearchInput value={search} onChange={setSearch} placeholder="제품, 고객, 시리얼, 접수번호 검색" className="w-full lg:w-auto lg:flex-1" />
        <Select value={companyFilter} onValueChange={setCompanyFilter}>
          <SelectTrigger aria-label="거래처로 거르기" className="!h-11 min-w-0 flex-1 bg-white sm:!h-9 sm:w-40 sm:flex-none"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>전체 거래처</SelectItem>
            {companyOptions.map(([id, name]) => <SelectItem key={id} value={id}>{name}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={productFilter} onValueChange={setProductFilter}>
          <SelectTrigger aria-label="제품으로 거르기" className="!h-11 min-w-0 flex-1 bg-white sm:!h-9 sm:w-48 sm:flex-none"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>전체 제품</SelectItem>
            {productOptions.map(([id, name]) => <SelectItem key={id} value={id}>{name}</SelectItem>)}
          </SelectContent>
        </Select>
        {currentUserName && (
          <Button variant={myOnly ? 'default' : 'outline'} aria-pressed={myOnly} className="h-11 sm:h-9" onClick={() => setMyOnly((v) => !v)}>
            내 담당 {myCount}건
          </Button>
        )}
        {hasFilter && <Button variant="ghost" className="h-11 text-blue-700 sm:h-9" onClick={clearFilters}>전체 보기</Button>}
      </div>

      <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
        <DataTable
          columns={columns}
          data={visible}
          onRowClick={(r) => router.push(getAsHref(r))}
          emptyMessage={emptyMessage}
          renderCard={(r) => (
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-medium text-gray-900">{r.product_name}</span>
                <StateBadge status={r.status} />
              </div>
              <p className="mt-1 line-clamp-2 text-sm break-keep text-gray-600">{r.symptom}</p>
              <p className="mt-1.5 text-[13px] text-gray-500">{[r.number, r.companies?.name ?? r.customer_name, r.assigned_to ?? '미배정'].filter(Boolean).join(', ')}</p>
              {(r.estimated_completion_at || (r.serial_number && r.serial_number in warrantyMap)) && (
                <div className="mt-2 flex items-center gap-3 text-[13px]">
                  {r.estimated_completion_at && <span className="text-gray-500">완료 예정 <DueDate request={r} /></span>}
                  {r.serial_number && r.serial_number in warrantyMap && <WarrantyBadge shippedAt={warrantyMap[r.serial_number]} unknownLabel="보증 대상 아님" />}
                </div>
              )}
            </div>
          )}
        />
        {!hasFilter && returned > 0 && (
          <button type="button" onClick={() => setStatusFilter('returned')} className="min-h-11 w-full border-t border-gray-100 text-[13px] font-medium text-blue-700 hover:bg-[#f5f7fb]">
            반납을 마친 {returned}건 보기
          </button>
        )}
      </div>

      {showCreate && <CreateAsDialog companies={companies} products={products} currentUserName={currentUserName} onClose={() => setShowCreate(false)} />}
    </div>
  );
}
