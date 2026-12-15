import type { Quotation } from '@/types/database';

export type QuotationStatus = Quotation['status'];

export const QUOTATION_STATUSES: QuotationStatus[] = ['draft', 'sent', 'confirmed'];

export const QUOTATION_STATUS_LABEL: Record<QuotationStatus, string> = {
  draft: '초안',
  sent: '발송',
  confirmed: '확정',
};

export const QUOTATION_STATUS_VARIANT: Record<QuotationStatus, 'secondary' | 'default' | 'success'> = {
  draft: 'secondary',
  sent: 'default',
  confirmed: 'success',
};
