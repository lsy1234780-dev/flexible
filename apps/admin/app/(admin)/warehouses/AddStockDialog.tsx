'use client';

import { useEffect, useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import SearchInput from '@/components/SearchInput';
import { getProductsForReceiving } from '@/actions/receiving';
import { upsertWarehouseInventory } from '@/actions/warehouses';
import { cn } from '@/lib/utils';

interface Props {
  warehouseId: string;
  locationId: string | null;
  /** 어디에 넣는지 보여줄 이름 */
  placeName: string;
  onClose: () => void;
  onSaved: () => void;
}

/** 시리얼 없이 수량만 적는 재고를 이 위치에 넣는다. */
export default function AddStockDialog({ warehouseId, locationId, placeName, onClose, onSaved }: Props) {
  const [isPending, startTransition] = useTransition();
  const [products, setProducts] = useState<{ id: string; name: string; barcode: string }[] | null>(null);
  const [productId, setProductId] = useState('');
  const [search, setSearch] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [memo, setMemo] = useState('');

  useEffect(() => {
    getProductsForReceiving().then(setProducts);
  }, []);

  const q = search.toLowerCase();
  const filtered = (products ?? []).filter((p) => p.name.toLowerCase().includes(q) || p.barcode.includes(search));

  function handleAdd() {
    if (!productId) { toast.error('제품을 선택하세요'); return; }
    const qty = parseInt(quantity, 10);
    if (!qty || qty < 1) { toast.error('수량은 1 이상이어야 합니다'); return; }
    startTransition(async () => {
      const result = await upsertWarehouseInventory({
        warehouse_id: warehouseId,
        location_id: locationId,
        product_id: productId,
        quantity: qty,
        memo: memo || undefined,
      });
      if (result.error) { toast.error(result.error); return; }
      toast.success('재고 추가 완료');
      onClose();
      onSaved();
    });
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md">
        <DialogHeader><DialogTitle>재고 추가</DialogTitle></DialogHeader>
        <div className="min-w-0 space-y-4">
          <p className="text-sm break-keep text-gray-600">
            {placeName}에 시리얼 없는 재고를 넣습니다. 같은 제품이 이미 있으면 수량이 더해집니다.
          </p>
          <div>
            <SearchInput value={search} onChange={setSearch} placeholder="제품명 또는 바코드 검색" />
            <div className="mt-2 max-h-52 overflow-y-auto rounded-xl border border-gray-200">
              {filtered.length === 0 ? (
                <p className="py-6 text-center text-[13px] text-gray-500">{products === null ? '불러오는 중...' : '검색 결과가 없습니다'}</p>
              ) : (
                filtered.slice(0, 50).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={productId === p.id}
                    onClick={() => setProductId(p.id)}
                    className={cn(
                      'block min-h-11 w-full border-b border-gray-100 px-3 py-2 text-left last:border-b-0',
                      productId === p.id ? 'bg-primary text-white' : 'text-gray-900 hover:bg-[#f5f7fb]',
                    )}
                  >
                    <span className="block truncate text-sm font-medium">{p.name}</span>
                    <span className={cn('block text-[13px]', productId === p.id ? 'text-blue-200' : 'text-gray-500')}>{p.barcode}</span>
                  </button>
                ))
              )}
            </div>
          </div>
          <div className="grid grid-cols-[96px_minmax(0,1fr)] gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="stock-quantity">수량</Label>
              <Input id="stock-quantity" type="number" min={1} value={quantity} onChange={(e) => setQuantity(e.target.value)} className="h-11 text-right sm:h-9" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="stock-memo">메모 <span className="font-normal text-gray-500">선택</span></Label>
              <Input id="stock-memo" value={memo} onChange={(e) => setMemo(e.target.value)} className="h-11 sm:h-9" />
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" className="h-11 sm:h-9" onClick={onClose}>취소</Button>
          <Button className="h-11 sm:h-9" onClick={handleAdd} disabled={isPending || !productId}>{isPending ? '처리 중...' : '추가'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
