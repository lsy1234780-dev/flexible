import type { OrderStatus } from '@/types/database';

export const ORDER_STATUSES: OrderStatus[] = ['pending', 'confirmed', 'shipped', 'packed', 'completed', 'cancelled'];

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  pending: '접수',
  confirmed: '확정',
  shipped: '출고지시',
  packed: '집하완료',
  completed: '출하완료',
  cancelled: '취소',
};

// 손이 필요한 것은 주황, 진행 중은 파랑, 끝난 것은 초록
export const ORDER_STATUS_VARIANT: Record<OrderStatus, 'warning' | 'default' | 'success' | 'secondary'> = {
  pending: 'warning',
  confirmed: 'default',
  shipped: 'default',
  packed: 'default',
  completed: 'success',
  cancelled: 'secondary',
};

export function isOrderStatus(value: string | undefined): value is OrderStatus {
  return ORDER_STATUSES.includes(value as OrderStatus);
}
