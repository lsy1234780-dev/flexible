import { Badge } from '@/components/ui/badge';
import type { ExpenseClaim } from '@/actions/expenses';
import { getExpenseState } from './expenseStatus';

/** 경비가 지금 어디까지 왔는지. */
export default function ExpenseBadge({ claim }: { claim: ExpenseClaim }) {
  const { label, variant } = getExpenseState(claim);
  return <Badge variant={variant}>{label}</Badge>;
}
