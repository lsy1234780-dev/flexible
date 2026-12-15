import dayjs from 'dayjs';
import type { AsStatus } from '@/lib/asConstants';

export const AS_STATUSES: AsStatus[] = ['received', 'inspecting', 'repairing', 'completed', 'returned'];

/** 지금 무엇을 기다리는지로 부르는 이름 */
export const AS_STATE_LABEL: Record<AsStatus, string> = {
  received: '검수 대기',
  inspecting: '검수 중',
  repairing: '수리 중',
  completed: '반납 대기',
  returned: '반납 완료',
};

export const AS_STATE_VARIANT: Record<AsStatus, 'default' | 'secondary' | 'success' | 'warning'> = {
  received: 'warning',
  inspecting: 'default',
  repairing: 'default',
  completed: 'warning',
  returned: 'success',
};

/** 완료 예정일이 지났는데 아직 안 끝났는지 */
export function isAsOverdue(request: { estimated_completion_at: string | null; completed_at: string | null }): boolean {
  return !!request.estimated_completion_at && !request.completed_at && dayjs(request.estimated_completion_at).isBefore(dayjs(), 'day');
}

/** 검수가 끝나기 전이면 검수 화면으로 바로 보낸다 */
export function getAsHref(request: { id: string; status: AsStatus }): string {
  const needsInspection = request.status === 'received' || request.status === 'inspecting';
  return needsInspection ? `/as/${request.id}/inspect` : `/as/${request.id}`;
}
