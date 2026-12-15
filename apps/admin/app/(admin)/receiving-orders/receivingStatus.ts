import dayjs from 'dayjs';

export type ReceivingStatus = 'pending' | 'in_progress' | 'awaiting_confirmation' | 'completed' | 'cancelled';

export const RECEIVING_STATUSES: ReceivingStatus[] = ['pending', 'in_progress', 'awaiting_confirmation', 'completed', 'cancelled'];

export const RECEIVING_STATUS_LABEL: Record<ReceivingStatus, string> = {
  pending: '대기',
  in_progress: '진행중',
  awaiting_confirmation: '확정대기',
  completed: '완료',
  cancelled: '취소',
};

export const RECEIVING_STATUS_VARIANT: Record<ReceivingStatus, 'default' | 'secondary' | 'success' | 'warning' | 'destructive'> = {
  pending: 'secondary',
  in_progress: 'default',
  awaiting_confirmation: 'warning',
  completed: 'success',
  cancelled: 'destructive',
};

/** 모르는 값은 '대기'로 본다 */
export function toReceivingStatus(status: string): ReceivingStatus {
  return RECEIVING_STATUSES.find((s) => s === status) ?? 'pending';
}

/** 제목이 없으면 '03.02 입고'처럼 등록일로 부른다 */
export function getReceivingTitle(order: { title: string | null; created_at: string }): string {
  return order.title ?? `${dayjs(order.created_at).format('MM.DD')} 입고`;
}

export function getReceivingProgress(items: { expected_quantity: number; received_quantity: number }[]) {
  const expected = items.reduce((sum, i) => sum + i.expected_quantity, 0);
  const received = items.reduce((sum, i) => sum + i.received_quantity, 0);
  return { expected, received, percent: expected > 0 ? Math.min(100, (received / expected) * 100) : 0 };
}
