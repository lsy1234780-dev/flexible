import type { Company } from '@/types/database';

export type CompanyStatus = Company['status'];

export const COMPANY_STATUSES: CompanyStatus[] = ['pending', 'active', 'suspended'];

export const COMPANY_STATUS_LABEL: Record<CompanyStatus, string> = {
  pending: '승인대기',
  active: '활성',
  suspended: '정지',
};

export const COMPANY_STATUS_VARIANT: Record<CompanyStatus, 'warning' | 'success' | 'destructive'> = {
  pending: 'warning',
  active: 'success',
  suspended: 'destructive',
};
