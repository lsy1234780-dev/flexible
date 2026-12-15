'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { type ColumnDef } from '@tanstack/react-table';
import { DataTable } from '@/components/ui/data-table';
import SearchInput from '@/components/SearchInput';
import { formatProductSize } from '@/lib/productSize';
import { cn } from '@/lib/utils';

interface Product {
  id: string;
  name: string;
  barcode: string;
  base_stock: number;
  width_cm: number | null;
  height_cm: number | null;
  depth_cm: number | null;
  weight_kg: number | null;
  categories: { id: string; name: string } | null;
}

interface Props {
  products: Product[];
}

function StockCount({ count }: { count: number }) {
  return <span className={cn('font-medium tabular-nums', count === 0 ? 'text-red-700' : 'text-gray-900')}>{count.toLocaleString()}개</span>;
}

const columns: ColumnDef<Product, unknown>[] = [
  {
    accessorKey: 'name',
    header: '제품',
    cell: ({ row }) => <span className="font-medium text-gray-900">{row.original.name}</span>,
  },
  {
    accessorKey: 'barcode',
    header: '바코드',
    cell: ({ row }) => <span className="text-gray-600 tabular-nums">{row.original.barcode}</span>,
  },
  {
    id: 'category',
    header: '카테고리',
    cell: ({ row }) => <span className="text-gray-600">{row.original.categories?.name ?? '미분류'}</span>,
  },
  {
    id: 'size',
    header: '규격',
    cell: ({ row }) => <span className="text-gray-600 tabular-nums">{formatProductSize(row.original) ?? '-'}</span>,
  },
  {
    accessorKey: 'weight_kg',
    header: () => <span className="block w-full text-right">무게</span>,
    cell: ({ row }) => (
      <div className="text-right text-gray-600 tabular-nums">{row.original.weight_kg != null ? `${row.original.weight_kg}kg` : '-'}</div>
    ),
  },
  {
    accessorKey: 'base_stock',
    header: () => <span className="block w-full text-right">현재고</span>,
    cell: ({ row }) => <div className="text-right"><StockCount count={row.original.base_stock} /></div>,
  },
];

export default function SerialsListClient({ products }: Props) {
  const router = useRouter();
  const [search, setSearch] = useState('');

  const q = search.toLowerCase();
  const filtered = products.filter((p) => p.name.toLowerCase().includes(q) || p.barcode.includes(q));

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-gray-900 sm:text-2xl">시리얼 관리</h1>
        <p className="mt-1 text-[13px] text-gray-500">제품을 고르면 낱개마다 붙은 시리얼과 바코드를 볼 수 있습니다.</p>
      </div>

      <div className="flex items-center gap-4">
        <SearchInput value={search} onChange={setSearch} placeholder="제품명 또는 바코드 검색" className="flex-1" />
        <span className="shrink-0 text-[13px] text-gray-500 tabular-nums">제품 {filtered.length}개</span>
      </div>

      <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
        <DataTable
          columns={columns}
          data={filtered}
          emptyMessage={search ? '검색 결과가 없습니다' : '등록된 제품이 없습니다'}
          onRowClick={(p) => router.push(`/serials/${p.id}`)}
          renderCard={(p) => (
            <div className="flex items-center justify-between gap-3">
              <span className="min-w-0">
                <span className="block truncate font-medium text-gray-900">{p.name}</span>
                <span className="mt-1 block truncate text-[13px] text-gray-500">{p.barcode}, {p.categories?.name ?? '미분류'}</span>
              </span>
              <span className="shrink-0 text-sm"><StockCount count={p.base_stock} /></span>
            </div>
          )}
        />
      </div>
    </div>
  );
}
