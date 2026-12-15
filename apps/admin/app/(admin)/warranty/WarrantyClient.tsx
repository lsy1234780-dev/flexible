'use client';

import { useCallback, useEffect, useState, useTransition } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { type ColumnDef } from '@tanstack/react-table';
import dayjs from 'dayjs';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/ui/data-table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import HeroCounts from '@/components/HeroCounts';
import HeroPanel from '@/components/HeroPanel';
import Pager from '@/components/Pager';
import SearchInput from '@/components/SearchInput';
import ShippedItemDetailModal from '@/components/ShippedItemDetailModal';
import WarrantyBadge from '@/components/WarrantyBadge';
import { getAllShippedItems, getShippedFilterOptions } from '@/actions/products';
import { getWarranty, WARRANTY_NEAR_DAYS } from '@/lib/warranty';

type ShippedItem = Awaited<ReturnType<typeof getAllShippedItems>>['items'][number];
type WarrantyFilter = 'valid' | 'expired';

interface Row {
  id: string;
  productName: string;
  productBarcode: string;
  serialLabel: string;
  manufacturerSerial: string | null;
  companyName: string;
  orderNumber: string;
  shippedAt: string | null;
}

interface FilterOptions {
  companies: { id: string; name: string }[];
  products: { id: string; name: string; barcode: string }[];
}

const PAGE_SIZE = 50;
const ALL = '_all';

function toRow(item: ShippedItem): Row {
  const inv = item.inventory_items as { serial_number: number | null; unit_barcode: string | null; manufacturer_serial: string | null } | null;
  const shipment = item.shipments as { shipped_at: string | null; completed_at: string | null; orders: { order_number: string | null; companies: { name: string } | null } | null } | null;
  const product = item.products as { id: string; name: string; barcode: string } | null;
  return {
    id: item.id,
    productName: product?.name ?? '-',
    productBarcode: product?.barcode ?? '-',
    serialLabel: inv?.unit_barcode ?? (inv?.serial_number != null ? `${inv.serial_number}번` : `수량 ${item.quantity}개`),
    manufacturerSerial: inv?.manufacturer_serial ?? null,
    companyName: shipment?.orders?.companies?.name ?? '-',
    orderNumber: shipment?.orders?.order_number ?? '-',
    shippedAt: shipment?.shipped_at ?? shipment?.completed_at ?? null,
  };
}

const formatDate = (date: string | null) => (date ? dayjs(date).format('YYYY.MM.DD') : '-');

const matches = (row: Row, filter: WarrantyFilter) => getWarranty(row.shippedAt).status === filter;

function isNearExpiry(row: Row): boolean {
  const { status, daysLeft } = getWarranty(row.shippedAt);
  return status === 'valid' && daysLeft <= WARRANTY_NEAR_DAYS;
}

const columns: ColumnDef<Row, unknown>[] = [
  {
    accessorKey: 'productName',
    header: '제품',
    enableSorting: false,
    cell: ({ row }) => (
      <div>
        <p className="font-medium text-gray-900">{row.original.productName}</p>
        <p className="mt-0.5 text-[13px] text-gray-500 tabular-nums">{row.original.productBarcode}</p>
      </div>
    ),
  },
  {
    accessorKey: 'serialLabel',
    header: '시리얼',
    enableSorting: false,
    cell: ({ row }) => (
      <div className="tabular-nums">
        <p className="text-gray-700">{row.original.serialLabel}</p>
        {row.original.manufacturerSerial && <p className="mt-0.5 text-[13px] text-gray-500">{row.original.manufacturerSerial}</p>}
      </div>
    ),
  },
  {
    accessorKey: 'companyName',
    header: '납품 업체',
    enableSorting: false,
    cell: ({ row }) => (
      <div>
        <p className="text-gray-700">{row.original.companyName}</p>
        <p className="mt-0.5 text-[13px] text-gray-500">{row.original.orderNumber}</p>
      </div>
    ),
  },
  { accessorKey: 'shippedAt', header: '출고일', enableSorting: false, cell: ({ row }) => <span className="text-gray-600 tabular-nums">{formatDate(row.original.shippedAt)}</span> },
  {
    id: 'warranty',
    header: '보증',
    enableSorting: false,
    cell: ({ row }) => {
      const { expiresAt } = getWarranty(row.original.shippedAt);
      return (
        <div>
          <WarrantyBadge shippedAt={row.original.shippedAt} />
          {expiresAt && <p className="mt-1 text-[13px] text-gray-500 tabular-nums">{expiresAt}까지</p>}
        </div>
      );
    },
  },
];

export default function WarrantyClient() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const [rows, setRows] = useState<Row[] | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [companyId, setCompanyId] = useState('');
  const [productId, setProductId] = useState(searchParams.get('product') ?? '');
  const [warrantyFilter, setWarrantyFilter] = useState<WarrantyFilter | null>(null);
  const [isPending, startTransition] = useTransition();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [options, setOptions] = useState<FilterOptions>({ companies: [], products: [] });

  useEffect(() => {
    getShippedFilterOptions().then(setOptions).catch(() => {});
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchInput === search) return;
      setSearch(searchInput);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput, search]);

  const fetchRows = useCallback(() => {
    let stale = false;
    startTransition(async () => {
      try {
        const result = await getAllShippedItems({ search, page, pageSize: PAGE_SIZE, companyId: companyId || undefined, productId: productId || undefined });
        if (stale) return;
        setRows(result.items.map(toRow));
        setTotal(result.total);
      } catch (e) {
        if (!stale) toast.error(e instanceof Error ? e.message : '출고 내역을 불러오지 못했습니다');
      }
    });
    return () => { stale = true; };
  }, [search, page, companyId, productId]);

  useEffect(() => fetchRows(), [fetchRows]);

  // 재고 화면에서 제품을 물고 들어온 주소는, 조건을 바꾸면 더 맞지 않으므로 지운다
  function dropProductParam() {
    if (searchParams.get('product')) router.replace('/warranty');
  }

  function handleCompanyChange(value: string) {
    setCompanyId(value === ALL ? '' : value);
    setPage(1);
  }

  function handleProductChange(value: string) {
    setProductId(value === ALL ? '' : value);
    setPage(1);
    dropProductParam();
  }

  function clearFilters() {
    setSearchInput('');
    setSearch('');
    setCompanyId('');
    setProductId('');
    setWarrantyFilter(null);
    setPage(1);
    dropProductParam();
  }

  const loaded = rows ?? [];
  const visible = warrantyFilter ? loaded.filter((r) => matches(r, warrantyFilter)) : loaded;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const hasFilter = !!(searchInput || companyId || productId || warrantyFilter);
  const countOf = (filter: WarrantyFilter) => loaded.filter((r) => matches(r, filter)).length;
  const nearCount = loaded.filter(isNearExpiry).length;
  // 제품을 물고 들어왔는데 목록이 아직 안 왔을 때 빈 칸으로 보이지 않게 한다
  const productOptions = productId && !options.products.some((p) => p.id === productId)
    ? [{ id: productId, name: searchParams.get('productName') || '고른 제품', barcode: '' }, ...options.products]
    : options.products;

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-semibold tracking-tight text-gray-900 sm:text-2xl">출고현황</h1>

      <HeroPanel
        label={searchInput || companyId || productId ? '조건에 맞는 출고' : '지금까지 출고'}
        headline={rows === null ? '-' : `${total.toLocaleString()}건`}
        note={totalPages > 1 ? '보증 건수는 지금 보는 쪽에서 센 것입니다' : nearCount > 0 ? `${nearCount}건은 ${WARRANTY_NEAR_DAYS}일 안에 보증이 끝납니다` : '출고일부터 12개월 동안 무상 보증입니다'}
      >
        <HeroCounts
          label="보증 상태"
          value={warrantyFilter}
          onSelect={(next) => setWarrantyFilter(next === warrantyFilter ? null : next)}
          items={[
            { key: 'valid', label: '보증 중', count: countOf('valid') },
            { key: 'expired', label: '보증 만료', count: countOf('expired') },
          ]}
        />
      </HeroPanel>

      <div className="flex flex-wrap items-center gap-2">
        <SearchInput value={searchInput} onChange={setSearchInput} placeholder="제품명, 시리얼 검색" className="w-full lg:w-auto lg:flex-1" />
        <Select value={companyId || ALL} onValueChange={handleCompanyChange}>
          <SelectTrigger aria-label="납품 업체로 거르기" className="!h-11 min-w-0 flex-1 bg-white sm:!h-9 sm:w-44 sm:flex-none"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>전체 납품 업체</SelectItem>
            {options.companies.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={productId || ALL} onValueChange={handleProductChange}>
          <SelectTrigger aria-label="제품으로 거르기" className="!h-11 min-w-0 flex-1 bg-white sm:!h-9 sm:w-52 sm:flex-none"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>전체 제품</SelectItem>
            {productOptions.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
          </SelectContent>
        </Select>
        {hasFilter && <Button variant="ghost" className="h-11 text-blue-700 sm:h-9" onClick={clearFilters}>전체 보기</Button>}
      </div>

      <div className="overflow-hidden rounded-2xl bg-white shadow-sm" aria-busy={isPending}>
        <DataTable
          columns={columns}
          data={visible}
          onRowClick={(row) => setSelectedId(row.id)}
          emptyMessage={rows === null ? '불러오는 중...' : hasFilter ? '조건에 맞는 출고 내역이 없습니다' : '출고된 제품이 없습니다'}
          renderCard={(r) => (
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-medium text-gray-900">{r.productName}</span>
                <WarrantyBadge shippedAt={r.shippedAt} />
              </div>
              <p className="mt-1 text-[13px] text-gray-600 tabular-nums">{[r.serialLabel, r.manufacturerSerial].filter(Boolean).join(', ')}</p>
              <p className="mt-0.5 text-[13px] text-gray-500 tabular-nums">{r.companyName}, {formatDate(r.shippedAt)} 출고</p>
            </div>
          )}
        />
        <Pager page={page} totalPages={totalPages} onChange={setPage} disabled={isPending} />
      </div>

      {selectedId && <ShippedItemDetailModal id={selectedId} onClose={() => setSelectedId(null)} />}
    </div>
  );
}
