'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { type ColumnDef } from '@tanstack/react-table';
import { Barcode, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/ui/data-table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import HeroCounts from '@/components/HeroCounts';
import HeroPanel from '@/components/HeroPanel';
import ModalBase from '@/components/ModalBase';
import SearchInput from '@/components/SearchInput';
import { createProduct } from '@/actions/products';
import { formatMoney } from '@/lib/money';
import { cn } from '@/lib/utils';
import type { Product, Category } from '@/types/database';
import BarcodeModal from './BarcodeModal';
import ProductForm from './ProductForm';

interface Props {
  products: Product[];
  categories: Category[];
  initialCategory?: string;
  initialBarcode?: string;
}

type Group = 'visible' | 'hidden' | 'soldout';

const GROUPS: { key: Group; label: string; match: (p: Product) => boolean }[] = [
  { key: 'visible', label: '포털 노출', match: (p) => p.is_visible_default },
  { key: 'hidden', label: '포털 숨김', match: (p) => !p.is_visible_default },
  { key: 'soldout', label: '재고 없음', match: (p) => p.base_stock === 0 },
];

function serialModeLabel(product: Product): string {
  const mode = (product as Product & { serial_mode?: string }).serial_mode;
  if (mode === 'strict') return '제조사 시리얼';
  if (mode === 'pool') return '자체 바코드';
  return '수량만';
}

const stockClass = (p: Product) => cn('tabular-nums', p.base_stock === 0 ? 'font-medium text-red-700' : 'text-gray-900');

export default function ProductsClient({ products, categories, initialCategory, initialBarcode }: Props) {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState(initialCategory ?? 'all');
  const [group, setGroup] = useState<Group | null>(null);
  const [createOpen, setCreateOpen] = useState(!!initialBarcode);
  const [barcodeProduct, setBarcodeProduct] = useState<Product | null>(null);

  const inGroup = GROUPS.find((g) => g.key === group)?.match ?? (() => true);
  const filtered = products.filter((p) => {
    const matchSearch = p.name.toLowerCase().includes(search.toLowerCase()) || p.barcode.includes(search);
    const matchCategory =
      categoryFilter === 'all' ||
      (categoryFilter === 'none' ? !p.category_id : p.category_id === categoryFilter);
    return matchSearch && matchCategory && inGroup(p);
  });
  const isFiltered = !!search || !!group || categoryFilter !== 'all';

  function renderBarcodeButton(p: Product) {
    return (
      <div className="flex shrink-0 justify-end" onClick={(e) => e.stopPropagation()}>
        <Button
          variant="ghost" size="icon"
          aria-label={`${p.name} 바코드 보기`} title="바코드 보기"
          className="h-11 w-11 text-gray-500 hover:text-gray-900 sm:h-8 sm:w-8"
          onClick={() => setBarcodeProduct(p)}
        >
          <Barcode size={18} />
        </Button>
      </div>
    );
  }

  const columns: ColumnDef<Product, unknown>[] = [
    {
      accessorKey: 'name',
      header: '제품',
      cell: ({ row }) => (
        <div>
          <span className="font-medium text-gray-900">{row.original.name}</span>
          {!row.original.is_visible_default && <Badge variant="secondary" className="ml-2">포털 숨김</Badge>}
        </div>
      ),
    },
    {
      id: 'category',
      accessorFn: (p) => p.categories?.name ?? '',
      header: '카테고리',
      cell: ({ row }) => <span className="text-gray-600">{row.original.categories?.name ?? '미분류'}</span>,
    },
    {
      accessorKey: 'barcode',
      header: '바코드',
      cell: ({ row }) => <span className="text-gray-600 tabular-nums">{row.original.barcode}</span>,
    },
    {
      id: 'serial_mode',
      accessorFn: serialModeLabel,
      header: '관리 방식',
      cell: ({ row }) => <span className="text-gray-600">{serialModeLabel(row.original)}</span>,
    },
    {
      accessorKey: 'base_price',
      header: () => <span className="block w-full text-right">기본단가</span>,
      cell: ({ row }) => <div className="text-right font-medium text-gray-900 tabular-nums">{formatMoney(row.original.base_price)}</div>,
    },
    {
      accessorKey: 'base_stock',
      header: () => <span className="block w-full text-right">재고</span>,
      cell: ({ row }) => <div className={cn('text-right', stockClass(row.original))}>{row.original.base_stock.toLocaleString()}개</div>,
    },
    {
      id: 'actions',
      header: () => <span className="sr-only">바코드</span>,
      size: 64,
      enableSorting: false,
      cell: ({ row }) => renderBarcodeButton(row.original),
    },
  ];

  async function handleCreate(formData: FormData) {
    const result = await createProduct(formData);
    if (result.error) {
      toast.error(result.error);
    } else {
      toast.success('제품이 등록되었습니다');
      setCreateOpen(false);
      router.refresh();
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight text-gray-900 sm:text-2xl">제품 관리</h1>
        <Button className="h-11 sm:h-9" onClick={() => setCreateOpen(true)}>
          <Plus size={16} /> 제품 등록
        </Button>
      </div>

      <HeroPanel
        label="등록된 제품"
        headline={`${products.length.toLocaleString()}종`}
        note="포털 노출은 거래처가 보는 카탈로그에 나온다는 뜻입니다"
      >
        <HeroCounts
          label="제품 묶음"
          value={group}
          onSelect={(next) => setGroup(next === group ? null : next)}
          items={GROUPS.map(({ key, label, match }) => ({ key, label, count: products.filter(match).length }))}
        />
      </HeroPanel>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <SearchInput value={search} onChange={setSearch} placeholder="제품명 또는 바코드 검색" className="sm:flex-1" />
        <div className="flex items-center gap-2">
          {categories.length > 0 && (
            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger aria-label="카테고리로 거르기" className="!h-11 flex-1 bg-white sm:!h-9 sm:w-44 sm:flex-none"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">전체 카테고리</SelectItem>
                <SelectItem value="none">미분류</SelectItem>
                {categories.map((cat) => <SelectItem key={cat.id} value={cat.id}>{cat.name}</SelectItem>)}
              </SelectContent>
            </Select>
          )}
          {group && <Button variant="ghost" className="h-11 shrink-0 text-blue-700 sm:h-9" onClick={() => setGroup(null)}>전체 보기</Button>}
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
        <DataTable
          columns={columns}
          data={filtered}
          onRowClick={(p) => router.push(`/products/${p.id}`)}
          emptyMessage={isFiltered ? '조건에 맞는 제품이 없습니다' : '등록된 제품이 없습니다'}
          renderCard={(p) => (
            <div className="flex items-center gap-2">
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="truncate font-medium text-gray-900">{p.name}</span>
                  {!p.is_visible_default && <Badge variant="secondary">숨김</Badge>}
                </span>
                <span className="mt-1 block truncate text-[13px] text-gray-500">{p.categories?.name ?? '미분류'}, {serialModeLabel(p)}</span>
                <span className="mt-1 block text-sm text-gray-900 tabular-nums">
                  {formatMoney(p.base_price)}
                  <span className={cn('ml-3', stockClass(p))}>{p.base_stock.toLocaleString()}개</span>
                </span>
              </span>
              {renderBarcodeButton(p)}
            </div>
          )}
        />
      </div>

      <ModalBase open={createOpen} onClose={() => setCreateOpen(false)} title="제품 등록" maxWidth="sm:max-w-lg">
        <ProductForm categories={categories} initialBarcode={initialBarcode} onSubmit={handleCreate} />
      </ModalBase>

      {barcodeProduct && <BarcodeModal product={barcodeProduct} onClose={() => setBarcodeProduct(null)} />}
    </div>
  );
}
