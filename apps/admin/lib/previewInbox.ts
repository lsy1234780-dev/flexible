// PREVIEW_MODE=true 일 때 쓰는 인박스 예시 — 오늘을 기준으로 만든다
import dayjs from 'dayjs';
import type { MyMention, RecordActivity } from '@/actions/chat';
import type { UrgentItem } from '@/actions/dashboard';
import type { MyExpenseFlowItem } from '@/actions/expenses';
import type { MyDayBriefing } from '@/actions/inbox';
import type { TeamSnapshot } from '@/actions/presence';

const day = (offset: number) => dayjs().add(offset, 'day').format('YYYY-MM-DD');
const ago = (minutes: number) => dayjs().subtract(minutes, 'minute').toISOString();

export function previewUrgentItems(): UrgentItem[] {
  return [
    { id: 'prev-u1', kind: 'approval', level: 'high', label: '휴가 신청 승인 요청', sub: '연차 1일 · 이준호 님 대기', href: '/attendance/leaves' },
    { id: 'prev-u2', kind: 'approval', level: 'high', label: '경비 청구 승인 요청', sub: '부산 출장 교통비 · 박서연 님 대기', href: '/expenses' },
    { id: 'prev-u3', kind: 'order', level: 'high', label: '수주 ORD-2026-031 확정 대기', sub: 'AA유통 · 15일째 대기 중', href: '/orders' },
    { id: 'prev-u4', kind: 'stock', level: 'high', label: '감열 라벨 프린터 TP-500 재고 소진', sub: '재고 0개 — 입고 확인 필요', href: '/inventory' },
    { id: 'prev-u5', kind: 'order', level: 'medium', label: '수주 ORD-2026-034 확정 대기', sub: 'BB전자 · 8일째 대기 중', href: '/orders' },
    { id: 'prev-u6', kind: 'as', level: 'medium', label: 'A/S AS-2026-002 접수 4일 경과', sub: '한국물류(주) · 처리 필요', href: '/as' },
    { id: 'prev-u7', kind: 'quote', level: 'medium', label: '견적 Q-2026-117 미발송', sub: 'DD테크 · 32일째 초안', href: '/quotations' },
    { id: 'prev-u8', kind: 'expense', level: 'medium', label: '경비 「거래처 미팅 식대」 지급 확인 필요', sub: '입금을 확인하고 눌러주세요 · D-5 (무응답 시 미이의 마감)', href: '/expenses' },
  ];
}

export function previewMentions(): MyMention[] {
  const base = { channel_id: 'prev-ch-1', channel_name: '영업팀', channel_kind: 'channel', entity_type: null, entity_id: null, entity_label: null };
  return [
    { ...base, message_id: 'prev-m1', author_name: '박서연', body: '@홍길동 BB전자 단가 이번 주 안에 확정 부탁드려요', created_at: ago(12), is_unread: true },
    { ...base, message_id: 'prev-m2', author_name: '이준호', body: '@홍길동 출고 일정 하루 당길 수 있을까요?', created_at: ago(95), is_unread: true, channel_name: null, entity_type: 'order', entity_id: 'prev-ord-001', entity_label: 'ORD-2026-031' },
    { ...base, message_id: 'prev-m3', author_name: '최민지', body: '@홍길동 어제 말씀하신 자료 공유드렸습니다', created_at: ago(1500), is_unread: false, channel_kind: 'dm', channel_name: null },
  ];
}

export function previewRecordActivity(): RecordActivity[] {
  return [
    { message_id: 'prev-r1', channel_id: 'prev-ch-2', author_name: 'ERP 봇', body: '출고 지시가 등록되었습니다', is_system: true, created_at: ago(40), entity_type: 'order', entity_id: 'prev-ord-002', entity_label: 'ORD-2026-034', is_unread: false },
    { message_id: 'prev-r2', channel_id: 'prev-ch-3', author_name: '정하늘', body: '전원부 교체 부품 내일 도착합니다', is_system: false, created_at: ago(210), entity_type: 'as', entity_id: 'prev-as-001', entity_label: 'AS-2026-001', is_unread: true },
  ];
}

export function previewTeamSnapshot(): TeamSnapshot {
  return {
    onLeave: [{ user_id: 'prev-user-4', name: '정하늘', label: '연차' }],
    away: [{ user_id: 'prev-user-1', name: '박서연', label: '외근 (AA유통)' }],
    upcoming: [{ name: '이준호', label: '연차', start_date: day(3), end_date: day(4) }],
    pending: [
      { entity_type: 'leave', entity_id: 'prev-leave-9', label: '이준호 연차 1일', approver: '홍길동' },
      { entity_type: 'expense', entity_id: 'prev-exp-9', label: '부산 출장 교통비', approver: '홍길동' },
    ],
  };
}

export function previewExpenseFlow(): MyExpenseFlowItem[] {
  return [
    { id: 'prev-exp-1', title: '11월 주유비', total_amount: 184000, stage: 'approved_unpaid', label: '승인 · 지급 대기' },
    { id: 'prev-exp-2', title: '전시회 부스 비품', total_amount: 326500, stage: 'pending', label: '결재 대기' },
  ];
}

export function previewMyDay(): MyDayBriefing {
  return {
    name: '홍길동', today: day(0), holidayName: null, approvalsToReview: 2, myPendingLeaves: 1,
    nextLeave: { onLeaveToday: false, dday: 9, start_date: day(9), end_date: day(10), label: '연차' },
    leaveBalance: { remaining: 6.5, granted: 15 },
  };
}
