'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { directShipProduct } from '@/actions/inventory';
import { formatMoney } from '@/lib/money';
import { getAvailable, type StockProduct } from './stockLevel';

interface Props {
  products: StockProduct[];
  companies: { id: string; name: string }[];
  initialProductId: string;
  onClose: () => void;
}

/** 수주 없이 거래처로 바로 내보낸다. */
export default function ShipDialog({ products, companies, initialProductId, onClose }: Props) {
  const router = useRouter();
  const [productId, setProductId] = useState(initialProductId);
  const [quantity, setQuantity] = useState('1');
  const [companyId, setCompanyId] = useState('');
  const [handler, setHandler] = useState('');
  const [memo, setMemo] = useState('');
  const [salePrice, setSalePrice] = useState('');
  const [loading, setLoading] = useState(false);

  const product = products.find((p) => p.id === productId);
  const available = product ? getAvailable(product) : 0;

  async function handleShip(e: React.FormEvent) {
    e.preventDefault();
    const qty = parseInt(quantity, 10);
    if (!productId) { toast.error('제품을 선택하세요'); return; }
    if (!qty || qty < 1) { toast.error('수량을 1 이상 입력하세요'); return; }
    if (!companyId) { toast.error('거래처를 선택하세요'); return; }
    if (!handler.trim()) { toast.error('담당자를 입력하세요'); return; }
    if (qty > available) { toast.error(`가용 재고(${available}개)를 초과할 수 없습니다`); return; }

    setLoading(true);
    const result = await directShipProduct({
      productId,
      quantity: qty,
      companyId,
      handlerName: handler.trim(),
      memo: memo.trim() || undefined,
      sale_price: salePrice.trim() ? parseFloat(salePrice.trim()) : null,
    });
    setLoading(false);

    if (result.error) {
      toast.error(result.error);
    } else {
      toast.success(`출고처리 완료 (${result.orderNumber})`);
      onClose();
      router.refresh();
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md">
        <DialogHeader><DialogTitle>출고처리</DialogTitle></DialogHeader>
        <form onSubmit={handleShip} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="ship-product">제품</Label>
            <Select value={productId} onValueChange={setProductId}>
              <SelectTrigger id="ship-product" className="!h-11 w-full sm:!h-9"><SelectValue placeholder="제품 선택" /></SelectTrigger>
              <SelectContent>
                {products.filter((p) => getAvailable(p) > 0).map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name} <span className="text-[13px] text-gray-500">가용 {getAvailable(p)}개</span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="ship-quantity">수량</Label>
              <Input id="ship-quantity" type="number" min={1} max={product ? available : undefined} value={quantity} onChange={(e) => setQuantity(e.target.value)} className="h-11 sm:h-9" />
              {product && <p className="text-[13px] text-gray-500">최대 {available.toLocaleString()}개</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ship-price">판매가 (원)</Label>
              <Input id="ship-price" type="number" min={0} value={salePrice} onChange={(e) => setSalePrice(e.target.value)} placeholder="손익 계산용" className="h-11 sm:h-9" />
              {product && <p className="text-[13px] text-gray-500">기본단가 {formatMoney(product.base_price)}</p>}
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ship-company">거래처</Label>
            <Select value={companyId} onValueChange={setCompanyId}>
              <SelectTrigger id="ship-company" className="!h-11 w-full sm:!h-9"><SelectValue placeholder="거래처 선택" /></SelectTrigger>
              <SelectContent>
                {companies.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ship-handler">담당자</Label>
            <Input id="ship-handler" value={handler} onChange={(e) => setHandler(e.target.value)} placeholder="출고 담당자 이름" className="h-11 sm:h-9" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ship-memo">메모 <span className="font-normal text-gray-500">선택</span></Label>
            <Input id="ship-memo" value={memo} onChange={(e) => setMemo(e.target.value)} className="h-11 sm:h-9" />
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="outline" className="h-11 sm:h-9" onClick={onClose}>취소</Button>
            <Button type="submit" className="h-11 sm:h-9" disabled={loading}>{loading ? '처리 중...' : '출고처리'}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
