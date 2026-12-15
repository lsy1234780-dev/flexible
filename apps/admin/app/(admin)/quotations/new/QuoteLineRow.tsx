'use client';

import { Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatMoney } from '@/lib/money';

interface QuoteLineRowProps {
  /** 제품 선택칸이나 항목명 입력칸 */
  children: React.ReactNode;
  quantity: number;
  unitPrice: number;
  taxable: boolean;
  onQuantityChange: (value: string) => void;
  onPriceChange: (value: string) => void;
  onTaxableChange: (taxable: boolean) => void;
  onRemove: () => void;
  removable?: boolean;
}

/** 견적서 작성 화면의 한 줄: 위에 이름, 아래에 단가·수량·금액. */
export default function QuoteLineRow({
  children, quantity, unitPrice, taxable, onQuantityChange, onPriceChange, onTaxableChange, onRemove, removable = true,
}: QuoteLineRowProps) {
  const amount = quantity * unitPrice;
  return (
    <li className="space-y-2 py-3 first:pt-0 last:pb-0">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">{children}</div>
        <Button
          type="button"
          variant="ghost"
          aria-label="항목 삭제"
          onClick={onRemove}
          disabled={!removable}
          className="h-11 w-11 text-gray-500 hover:bg-red-50 hover:text-red-700 sm:h-9 sm:w-9"
        >
          <Trash2 size={15} />
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-gray-500">
        <label className="flex items-center gap-2">
          단가
          <Input type="number" min={0} value={unitPrice} onChange={(e) => onPriceChange(e.target.value)} className="h-11 w-28 text-right text-gray-900 sm:h-9" />
        </label>
        <label className="flex items-center gap-2">
          수량
          <Input type="number" min={1} value={quantity} onChange={(e) => onQuantityChange(e.target.value)} className="h-11 w-20 text-right text-gray-900 sm:h-9" />
        </label>
        <label className="flex min-h-11 items-center gap-2 sm:min-h-9">
          <input type="checkbox" checked={taxable} onChange={(e) => onTaxableChange(e.target.checked)} className="accent-primary" />
          부가세 {taxable && formatMoney(Math.floor(amount * 0.1))}
        </label>
        <span className="ml-auto text-sm font-semibold text-gray-900 tabular-nums">{formatMoney(amount)}</span>
      </div>
    </li>
  );
}
