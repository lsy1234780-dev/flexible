'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import Panel from '@/components/Panel';
import { createReceivingOrder } from '@/actions/receiving';

export interface ReceivableProduct {
  id: string;
  name: string;
  barcode: string;
  base_stock: number;
}

interface NewItem {
  product_id: string;
  expected_quantity: number;
}

interface Props {
  products: ReceivableProduct[];
  onClose: () => void;
}

/** 새 입고지시서 쓰기. 닫으면 적던 내용은 사라진다. */
export default function CreateReceivingOrderPanel({ products, onClose }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [title, setTitle] = useState('');
  const [memo, setMemo] = useState('');
  const [items, setItems] = useState<NewItem[]>([]);
  const [selectedProductId, setSelectedProductId] = useState('');
  const productMap = new Map(products.map((p) => [p.id, p]));

  function addItem() {
    if (!selectedProductId) return;
    if (items.some((i) => i.product_id === selectedProductId)) {
      toast.error('이미 추가된 제품입니다');
      return;
    }
    setItems((prev) => [...prev, { product_id: selectedProductId, expected_quantity: 1 }]);
    setSelectedProductId('');
  }

  function updateItemQty(productId: string, qty: number) {
    setItems((prev) => prev.map((i) => (i.product_id === productId ? { ...i, expected_quantity: Math.max(1, qty) } : i)));
  }

  function handleCreate() {
    if (!title.trim()) { toast.error('제목을 입력하세요'); return; }
    if (items.length === 0) { toast.error('입고 항목을 추가하세요'); return; }
    startTransition(async () => {
      const result = await createReceivingOrder(title, items, memo);
      if (result.error) toast.error(result.error);
      else { toast.success('입고지시서 생성 완료'); onClose(); router.refresh(); }
    });
  }

  return (
    <Panel
      title="새 입고지시서"
      action={
        <Button variant="ghost" size="icon" aria-label="닫기" className="h-11 w-11 text-gray-500 sm:h-8 sm:w-8" onClick={onClose}>
          <X size={18} />
        </Button>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="rco-title">제목</Label>
            <Input id="rco-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="예: 3월 2차 입고" className="h-11 sm:h-9" autoFocus />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="rco-memo">메모 <span className="font-normal text-gray-500">선택</span></Label>
            <Input id="rco-memo" value={memo} onChange={(e) => setMemo(e.target.value)} className="h-11 sm:h-9" />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="rco-product">입고 품목</Label>
          <div className="flex gap-2">
            <select
              id="rco-product"
              value={selectedProductId}
              onChange={(e) => setSelectedProductId(e.target.value)}
              className="h-11 min-w-0 flex-1 rounded-md border border-input bg-white px-3 text-sm sm:h-9"
            >
              <option value="">제품 선택</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>{p.name} ({p.barcode})</option>
              ))}
            </select>
            <Button variant="outline" className="h-11 sm:h-9" onClick={addItem} disabled={!selectedProductId}>추가</Button>
          </div>
        </div>

        {items.length > 0 && (
          <ul className="divide-y divide-gray-100 border-y border-gray-100">
            {items.map((item) => {
              const product = productMap.get(item.product_id);
              return (
                <li key={item.product_id} className="flex items-center gap-2 py-2">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-gray-900">{product?.name ?? '-'}</span>
                    <span className="block text-[13px] text-gray-500 tabular-nums">{product?.barcode ?? '-'}</span>
                  </span>
                  <Input
                    type="number"
                    min={1}
                    aria-label={`${product?.name ?? '제품'} 수량`}
                    value={item.expected_quantity}
                    onChange={(e) => updateItemQty(item.product_id, parseInt(e.target.value, 10) || 1)}
                    className="h-11 w-24 text-right sm:h-9"
                  />
                  <span className="text-sm text-gray-600">개</span>
                  <Button
                    variant="ghost" size="icon"
                    aria-label={`${product?.name ?? '제품'} 빼기`}
                    className="h-11 w-11 text-gray-500 hover:bg-red-50 hover:text-red-700 sm:h-8 sm:w-8"
                    onClick={() => setItems((prev) => prev.filter((i) => i.product_id !== item.product_id))}
                  >
                    <Trash2 size={16} />
                  </Button>
                </li>
              );
            })}
          </ul>
        )}

        <div className="flex justify-end gap-2">
          <Button variant="outline" className="h-11 sm:h-9" onClick={onClose}>취소</Button>
          <Button className="h-11 sm:h-9" onClick={handleCreate} disabled={isPending}>{isPending ? '만드는 중...' : '만들기'}</Button>
        </div>
      </div>
    </Panel>
  );
}
