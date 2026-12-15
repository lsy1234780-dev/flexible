import type { SerialStatus } from '@/types/database';

/** 사람이 직접 고를 수 있는 상태. '입고중'은 입고 확정 과정에서만 쓰인다. */
export const SERIAL_STATUSES: SerialStatus[] = ['in_stock', 'reserved', 'shipped', 'sold', 'disposed'];

export const SERIAL_STATUS_LABEL: Record<SerialStatus, string> = {
  receiving: '입고중',
  in_stock: '재고',
  reserved: '예약',
  shipped: '출고',
  sold: '판매',
  disposed: '폐기',
};

export const SERIAL_STATUS_VARIANT: Record<SerialStatus, 'default' | 'secondary' | 'destructive' | 'success' | 'warning'> = {
  receiving: 'warning',
  in_stock: 'success',
  reserved: 'warning',
  shipped: 'default',
  sold: 'secondary',
  disposed: 'destructive',
};
