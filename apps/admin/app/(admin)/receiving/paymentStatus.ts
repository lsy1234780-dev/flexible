import type { PurchaseOrder } from '@/actions/purchaseOrders';

export type PaymentStatus = 'unpaid' | 'partial' | 'paid';

export const PAYMENT_STATUSES: PaymentStatus[] = ['unpaid', 'partial', 'paid'];

export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
  unpaid: '미결제',
  partial: '부분결제',
  paid: '결제완료',
};

export const PAYMENT_STATUS_VARIANT: Record<PaymentStatus, 'warning' | 'default' | 'success'> = {
  unpaid: 'warning',
  partial: 'default',
  paid: 'success',
};

type PaymentSource = Pick<PurchaseOrder, 'payment_status' | 'total_amount' | 'currency' | 'exchange_rate' | 'purchase_order_payments'>;

export function paymentStatusOf(po: Pick<PurchaseOrder, 'payment_status'>): PaymentStatus {
  return PAYMENT_STATUSES.find((s) => s === po.payment_status) ?? 'unpaid';
}

/** 아직 치르지 않은 금액을 원화로. 외화인데 환율이 없으면 계산할 수 없어 null. */
export function unpaidInWon(po: PaymentSource): number | null {
  if (paymentStatusOf(po) === 'paid') return 0;
  const paid = po.purchase_order_payments.reduce((sum, p) => sum + p.amount, 0);
  const left = Math.max(0, (po.total_amount ?? 0) - paid);
  if (left === 0) return 0;
  if ((po.currency ?? 'KRW') === 'KRW') return left;
  return po.exchange_rate ? Math.round(left * po.exchange_rate) : null;
}
