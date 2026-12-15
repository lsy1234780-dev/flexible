import dayjs from 'dayjs';
import type { ExpenseClaim } from '@/actions/expenses';

export type ExpenseGroup = 'draft' | 'pending' | 'unpaid' | 'check' | 'done';

interface ExpenseState {
  label: string;
  variant: 'default' | 'secondary' | 'success' | 'warning' | 'destructive';
  group: ExpenseGroup;
}

export const EXPENSE_GROUPS: { key: ExpenseGroup; label: string }[] = [
  { key: 'draft', label: '작성 중' },
  { key: 'pending', label: '결재 중' },
  { key: 'unpaid', label: '지급 대기' },
  { key: 'check', label: '수령 확인' },
  { key: 'done', label: '끝남' },
];

/** 결재 상태와 지급 상태를 합쳐, 지금 어디까지 왔는지 하나로 말한다 */
export function getExpenseState(claim: ExpenseClaim): ExpenseState {
  if (claim.status === 'draft') return { label: '작성 중', variant: 'secondary', group: 'draft' };
  if (claim.status === 'pending') return { label: '결재 대기', variant: 'default', group: 'pending' };
  if (claim.status === 'rejected') return { label: '반려', variant: 'destructive', group: 'done' };
  if (claim.status === 'cancelled') return { label: '취소', variant: 'secondary', group: 'done' };
  if (claim.claim_kind === 'corporate_card') return { label: '승인', variant: 'success', group: 'done' };
  if (claim.settle_status !== 'paid') return { label: '지급 대기', variant: 'default', group: 'unpaid' };
  if (claim.confirm_status === 'confirmed') return { label: '받음', variant: 'success', group: 'done' };
  if (claim.confirm_status === 'auto_closed') return { label: '확인 없이 마감', variant: 'secondary', group: 'done' };
  if (claim.confirm_status === 'disputed') return { label: '이의제기 중', variant: 'destructive', group: 'check' };
  return { label: '수령 확인 필요', variant: 'warning', group: 'check' };
}

/** 수령 확인 기한까지 남은 날. 기한이 없으면 null */
export function getConfirmDaysLeft(claim: ExpenseClaim): number | null {
  if (!claim.confirm_due_at) return null;
  return Math.max(0, Math.ceil(dayjs(claim.confirm_due_at).diff(dayjs(), 'day', true)));
}
