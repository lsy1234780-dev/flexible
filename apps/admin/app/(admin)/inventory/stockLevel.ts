export interface StockProduct {
  id: string;
  name: string;
  barcode: string;
  base_price: number;
  base_stock: number;
  real_stock: number;        // inventory_items in_stock 실재고
  pending_stock: number;     // 미확정 수주 (아직 재고 미차감)
  confirmed_stock: number;   // 확정 대기출고 (재고 차감됨)
  shipping_stock: number;    // 출고중 (재고 차감됨)
  shipped_count: number;     // 출고 완료 (shipped/sold — 출고현황)
  category_id: string | null;
  categories: { name: string } | null;
}

export type StockLevel = 'out' | 'low' | 'normal';

export const STOCK_LEVELS: StockLevel[] = ['out', 'low', 'normal'];

export const STOCK_LEVEL_LABEL: Record<StockLevel, string> = { out: '없음', low: '부족', normal: '정상' };

export const STOCK_LEVEL_VARIANT: Record<StockLevel, 'destructive' | 'warning' | 'success'> = {
  out: 'destructive',
  low: 'warning',
  normal: 'success',
};

/** 가용재고 = 실재고(in_stock) - 미확정 수주 */
export const getAvailable = (p: StockProduct) => p.real_stock - p.pending_stock;

export function getStockLevel(p: StockProduct): StockLevel {
  const available = getAvailable(p);
  if (available <= 0) return 'out';
  return available <= 10 ? 'low' : 'normal';
}
