import { Badge } from '@/components/ui/badge';
import { getWarranty, WARRANTY_NEAR_DAYS } from '@/lib/warranty';

interface WarrantyBadgeProps {
  shippedAt: string | null;
  /** 출고 기록이 없을 때 쓸 말 */
  unknownLabel?: string;
}

/** 무상 보증이 얼마나 남았는지. */
export default function WarrantyBadge({ shippedAt, unknownLabel = '출고일 없음' }: WarrantyBadgeProps) {
  const { status, daysLeft } = getWarranty(shippedAt);
  if (status === 'unknown') return <Badge variant="secondary">{unknownLabel}</Badge>;
  if (status === 'expired') return <Badge variant="secondary">보증 만료</Badge>;
  return <Badge variant={daysLeft <= WARRANTY_NEAR_DAYS ? 'warning' : 'success'}>보증 {daysLeft}일 남음</Badge>;
}
