import dayjs from 'dayjs';

export type WarrantyStatus = 'valid' | 'expired' | 'unknown';

/** 무상 보증 기간 (출고일부터) */
const WARRANTY_MONTHS = 12;
/** 이만큼 남으면 곧 만료로 본다 */
export const WARRANTY_NEAR_DAYS = 30;

export interface WarrantyInfo {
  status: WarrantyStatus;
  expiresAt: string | null;
  daysLeft: number;
}

/** 출고일로 무상 보증이 남았는지 계산한다. */
export function getWarranty(shippedAt: string | null): WarrantyInfo {
  if (!shippedAt) return { status: 'unknown', expiresAt: null, daysLeft: 0 };
  const expiresAt = dayjs(shippedAt).add(WARRANTY_MONTHS, 'month');
  const daysLeft = expiresAt.diff(dayjs(), 'day');
  return { status: daysLeft >= 0 ? 'valid' : 'expired', expiresAt: expiresAt.format('YYYY.MM.DD'), daysLeft };
}
