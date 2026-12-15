'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Segmented } from '@/components/ui/segmented';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import Panel from '@/components/Panel';
import { processBarcodeScan } from '@/actions/inventory';
import { getAvailable, type StockProduct } from './stockLevel';

interface Props {
  products: StockProduct[];
}

/** 제품을 골라 재고를 바로 늘리거나 줄인다. */
export default function StockAdjustPanel({ products }: Props) {
  const router = useRouter();
  const [selectedId, setSelectedId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [memo, setMemo] = useState('');
  const [type, setType] = useState<'in' | 'out'>('in');
  const [loading, setLoading] = useState(false);

  async function handleSubmit() {
    if (!selectedId) { toast.error('제품을 선택하세요'); return; }
    const qty = parseInt(quantity, 10);
    if (!qty || qty < 1) { toast.error('수량을 1 이상 입력하세요'); return; }

    const product = products.find((p) => p.id === selectedId);
    if (!product) return;

    setLoading(true);
    const formData = new FormData();
    formData.set('barcode', product.barcode);
    formData.set('quantity', String(qty));
    formData.set('type', type);
    formData.set('memo', memo);

    const result = await processBarcodeScan(formData);
    setLoading(false);

    if (result.error) {
      toast.error(result.error);
    } else {
      toast.success(result.message);
      setSelectedId('');
      setQuantity('1');
      setMemo('');
      router.refresh();
    }
  }

  return (
    <Panel title="재고 조정" className="self-start">
      <div className="space-y-3">
        <Segmented
          label="조정 방향"
          value={type}
          onChange={setType}
          options={[['in', '늘리기 (입고)'], ['out', '줄이기 (출고)']]}
          className="[&>button]:sm:flex-1"
        />
        <div className="space-y-1.5">
          <Label htmlFor="adjust-product">제품</Label>
          <Select value={selectedId} onValueChange={setSelectedId}>
            <SelectTrigger id="adjust-product" className="!h-11 w-full sm:!h-9"><SelectValue placeholder="제품 선택" /></SelectTrigger>
            <SelectContent>
              {products.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name} <span className="text-[13px] text-gray-500">가용 {getAvailable(p)}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid grid-cols-[88px_minmax(0,1fr)] gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="adjust-quantity">수량</Label>
            <Input id="adjust-quantity" type="number" min={1} value={quantity} onChange={(e) => setQuantity(e.target.value)} className="h-11 text-right sm:h-9" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="adjust-memo">비고</Label>
            <Input id="adjust-memo" value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="선택 사항" className="h-11 sm:h-9" />
          </div>
        </div>
        <Button onClick={handleSubmit} disabled={loading || !selectedId} className="h-11 w-full sm:h-9">
          {loading ? '처리 중...' : `${type === 'in' ? '입고' : '출고'} 처리`}
        </Button>
      </div>
    </Panel>
  );
}
