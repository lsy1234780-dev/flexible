'use client';

import { useState, useTransition } from 'react';
import { type ColumnDef } from '@tanstack/react-table';
import { toast } from 'sonner';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/ui/data-table';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog';
import { createLot, deleteLot, getLots } from '@/actions/lots';
import dayjs from 'dayjs';
import { confirmDialog } from '@/lib/confirmDialog';
import SearchInput from '@/components/SearchInput';

interface Lot {
  id: string;
  lot_number: string;
  product_id: string;
  manufactured_at: string;
  received_at: string | null;
  quantity: number;
  memo: string | null;
  created_at: string;
  products: { name: string; barcode: string } | null;
}

interface Product {
  id: string;
  name: string;
  barcode: string;
  base_stock: number;
}

interface Props {
  initialLots: Lot[];
  products: Product[];
}

const formatDay = (value: string | null) => (value ? dayjs(value).format('YYYY.MM.DD') : '-');

export default function LotsClient({ initialLots, products }: Props) {
  const [lots, setLots] = useState<Lot[]>(initialLots);
  const [isPending, startTransition] = useTransition();

  // 필터
  const [searchQuery, setSearchQuery] = useState('');
  const [filterProductId, setFilterProductId] = useState<string>('all');

  // 생성 다이얼로그
  const [showCreate, setShowCreate] = useState(false);
  const [newLot, setNewLot] = useState({
    product_id: '',
    manufactured_at: dayjs().format('YYYY-MM-DD'),
    received_at: dayjs().format('YYYY-MM-DD'),
    quantity: 0,
    memo: '',
  });

  function renderDelete(lot: Lot) {
    return (
      <Button
        variant="ghost"
        size="icon"
        className="h-11 w-11 shrink-0 text-gray-500 hover:bg-red-50 hover:text-red-700 sm:h-8 sm:w-8"
        aria-label={`${lot.lot_number} 삭제`}
        onClick={() => handleDelete(lot.id, lot.lot_number)}
        disabled={isPending}
      >
        <Trash2 size={16} />
      </Button>
    );
  }

  const columns: ColumnDef<Lot, unknown>[] = [
    {
      accessorKey: 'lot_number',
      header: 'LOT 번호',
      cell: ({ row }) => <span className="font-medium text-gray-900 tabular-nums">{row.original.lot_number}</span>,
    },
    {
      id: 'product',
      accessorFn: (lot) => lot.products?.name ?? '',
      header: '제품',
      cell: ({ row }) => (
        <div>
          <p className="text-gray-900">{row.original.products?.name ?? '-'}</p>
          <p className="mt-0.5 text-[13px] text-gray-500 tabular-nums">{row.original.products?.barcode}</p>
        </div>
      ),
    },
    {
      accessorKey: 'manufactured_at',
      header: '제조일',
      cell: ({ row }) => <span className="text-gray-600 tabular-nums">{formatDay(row.original.manufactured_at)}</span>,
    },
    {
      accessorKey: 'received_at',
      header: '입고일',
      cell: ({ row }) => <span className="text-gray-600 tabular-nums">{formatDay(row.original.received_at)}</span>,
    },
    {
      accessorKey: 'quantity',
      header: () => <span className="block w-full text-right">수량</span>,
      cell: ({ row }) => <div className="text-right font-medium text-gray-900 tabular-nums">{row.original.quantity.toLocaleString()}개</div>,
    },
    {
      accessorKey: 'memo',
      header: '메모',
      cell: ({ row }) => (
        <span className="block max-w-56 truncate text-gray-600" title={row.original.memo ?? undefined}>{row.original.memo ?? '-'}</span>
      ),
    },
    {
      id: 'actions',
      header: () => <span className="sr-only">삭제</span>,
      size: 56,
      enableSorting: false,
      cell: ({ row }) => <div className="text-right">{renderDelete(row.original)}</div>,
    },
  ];

  const filteredLots = lots.filter((lot) => {
    const product = lot.products;
    const matchesSearch = !searchQuery
      || lot.lot_number.toLowerCase().includes(searchQuery.toLowerCase())
      || product?.name.toLowerCase().includes(searchQuery.toLowerCase())
      || product?.barcode.includes(searchQuery);
    const matchesProduct = filterProductId === 'all' || lot.product_id === filterProductId;
    return matchesSearch && matchesProduct;
  });

  const refreshLots = () => {
    startTransition(async () => {
      const data = await getLots();
      setLots(data as unknown as Lot[]);
    });
  };

  const handleCreate = () => {
    if (!newLot.product_id) {
      toast.error('제품을 선택하세요');
      return;
    }
    if (newLot.quantity <= 0) {
      toast.error('수량은 1 이상이어야 합니다');
      return;
    }

    startTransition(async () => {
      const result = await createLot({
        product_id: newLot.product_id,
        manufactured_at: newLot.manufactured_at,
        received_at: newLot.received_at || undefined,
        quantity: newLot.quantity,
        memo: newLot.memo || undefined,
      });

      if (result.error) {
        toast.error(result.error);
      } else {
        toast.success(`${result.lot_number} 생성 완료`);
        setShowCreate(false);
        setNewLot({
          product_id: '',
          manufactured_at: dayjs().format('YYYY-MM-DD'),
          received_at: dayjs().format('YYYY-MM-DD'),
          quantity: 0,
          memo: '',
        });
        refreshLots();
      }
    });
  };

  const handleDelete = async (lotId: string, lotNumber: string) => {
    if (!await confirmDialog(`${lotNumber}를 삭제하시겠습니까?`)) return;

    startTransition(async () => {
      const result = await deleteLot(lotId);
      if (result.error) {
        toast.error(result.error);
      } else {
        toast.success('삭제 완료');
        refreshLots();
      }
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-gray-900 sm:text-2xl">LOT 관리</h1>
          <p className="mt-1 text-[13px] break-keep text-gray-500">같은 날 만들어진 제품을 한 묶음으로 추적합니다.</p>
        </div>
        <Button className="h-11 sm:h-9" onClick={() => setShowCreate(true)}>
          <Plus size={16} /> LOT 생성
        </Button>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <SearchInput value={searchQuery} onChange={setSearchQuery} placeholder="LOT 번호, 제품명, 바코드 검색" className="sm:flex-1" />
        <div className="flex items-center gap-4">
          <Select value={filterProductId} onValueChange={setFilterProductId}>
            <SelectTrigger aria-label="제품으로 거르기" className="!h-11 min-w-0 flex-1 bg-white sm:!h-9 sm:w-56 sm:flex-none"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">전체 제품</SelectItem>
              {products.map((p) => (
                <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <span className="shrink-0 text-[13px] text-gray-500 tabular-nums">{filteredLots.length}건</span>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
        <DataTable
          columns={columns}
          data={filteredLots}
          emptyMessage={searchQuery || filterProductId !== 'all' ? '조건에 맞는 LOT이 없습니다' : '등록된 LOT이 없습니다'}
          renderCard={(lot) => (
            <div className="flex items-center gap-2">
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-3">
                  <span className="font-medium text-gray-900 tabular-nums">{lot.lot_number}</span>
                  <span className="shrink-0 text-sm font-medium text-gray-900 tabular-nums">{lot.quantity.toLocaleString()}개</span>
                </span>
                <span className="mt-0.5 block truncate text-sm text-gray-700">{lot.products?.name ?? '-'}</span>
                <span className="mt-0.5 block text-[13px] text-gray-500 tabular-nums">제조 {formatDay(lot.manufactured_at)}, 입고 {formatDay(lot.received_at)}</span>
                {lot.memo && <span className="mt-0.5 block truncate text-[13px] text-gray-500">{lot.memo}</span>}
              </span>
              {renderDelete(lot)}
            </div>
          )}
        />
      </div>

      {/* LOT 생성 다이얼로그 */}
      <Dialog open={showCreate} onOpenChange={setShowCreate}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>LOT 생성</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="lot-product">제품</Label>
              <Select value={newLot.product_id} onValueChange={(v) => setNewLot({ ...newLot, product_id: v })}>
                <SelectTrigger id="lot-product" className="!h-11 w-full sm:!h-9">
                  <SelectValue placeholder="제품 선택" />
                </SelectTrigger>
                <SelectContent>
                  {products.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name} ({p.barcode})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="lot-made">제조일</Label>
                <Input
                  id="lot-made"
                  className="h-11 sm:h-9"
                  type="date"
                  value={newLot.manufactured_at}
                  onChange={(e) => setNewLot({ ...newLot, manufactured_at: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="lot-received">입고일</Label>
                <Input
                  id="lot-received"
                  className="h-11 sm:h-9"
                  type="date"
                  value={newLot.received_at}
                  onChange={(e) => setNewLot({ ...newLot, received_at: e.target.value })}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="lot-quantity">수량</Label>
              <Input
                id="lot-quantity"
                className="h-11 sm:h-9"
                type="number"
                min={1}
                value={newLot.quantity || ''}
                onChange={(e) => setNewLot({ ...newLot, quantity: parseInt(e.target.value) || 0 })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="lot-memo">메모 <span className="font-normal text-gray-500">선택</span></Label>
              <Input
                id="lot-memo"
                className="h-11 sm:h-9"
                value={newLot.memo}
                onChange={(e) => setNewLot({ ...newLot, memo: e.target.value })}
                placeholder="남길 내용"
              />
            </div>
            <p className="rounded-xl bg-[#f5f7fb] px-4 py-3 text-sm text-gray-600">
              제조일에 따라 <strong className="font-semibold text-gray-900 tabular-nums">{newLot.manufactured_at ? `LOT-${dayjs(newLot.manufactured_at).format('YYMMDD')}` : 'LOT 번호'}</strong>로 만들어집니다
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" className="h-11 sm:h-9" onClick={() => setShowCreate(false)}>취소</Button>
            <Button className="h-11 sm:h-9" onClick={handleCreate} disabled={isPending}>
              {isPending ? '생성 중...' : '생성'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
