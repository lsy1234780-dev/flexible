import type { UrgentItem } from '@/actions/dashboard';

export type WorkKind = Exclude<UrgentItem['kind'], 'mentions' | 'attendance'>;
export type WorkItem = UrgentItem & { kind: WorkKind };

export const WORK_KIND_LABEL: Record<WorkKind, string> = {
  approval: '승인', order: '수주', quote: '견적', as: 'A/S', stock: '재고', expense: '경비',
};

// 표시 우선순위 (승인·수주가 위로)
const WORK_KINDS: WorkKind[] = ['approval', 'order', 'quote', 'as', 'stock', 'expense'];

/** 급한 것 먼저, 그 안에서 종류 순. 멘션은 대화 목록이, 출근 전 현황은 팀 칸이 맡으므로 뺀다. */
export function toWorkItems(items: UrgentItem[]): WorkItem[] {
  return items
    .filter((i): i is WorkItem => i.kind !== 'mentions' && i.kind !== 'attendance')
    .sort((a, b) => {
      if (a.level !== b.level) return a.level === 'high' ? -1 : 1;
      return WORK_KINDS.indexOf(a.kind) - WORK_KINDS.indexOf(b.kind);
    });
}

export function countByKind(items: WorkItem[]): { kind: WorkKind; count: number }[] {
  return WORK_KINDS
    .map((kind) => ({ kind, count: items.filter((i) => i.kind === kind).length }))
    .filter((c) => c.count > 0);
}
