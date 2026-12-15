// PREVIEW_MODE=true 일 때 쓰는 경비 예시 — 오늘을 기준으로 만든다
import dayjs from 'dayjs';
import type { Approval } from '@/actions/approvals';
import type { ExpenseCategory, ExpenseClaim, ExpenseClaimItem, ExpenseManagerRow, FinanceData } from '@/actions/expenses';

const ago = (days: number) => dayjs().subtract(days, 'day').hour(11).minute(5).second(0).toISOString();
const ME = 'preview';

const CATEGORY_NAMES = ['교통비', '식대', '유류비', '숙박비', '소모품', '접대비'];
export const previewCategories = (): ExpenseCategory[] => CATEGORY_NAMES.map((name, i) => ({ id: `prev-cat-${i}`, name, sort_order: i }));

// [항목 번호, 금액, 며칠 전, 사용처, 영수증 있음]
type Line = [number, number, number, string, boolean];

interface Seed extends Partial<ExpenseClaim> {
  id: string;
  title: string;
  daysAgo: number;
  lines: Line[];
}

const SEEDS: Seed[] = [
  { id: 'prev-exp-3', title: '12월 거래처 방문', daysAgo: 0, status: 'draft', lines: [[0, 18400, 1, '카카오T', true], [1, 32000, 1, '한일관', false]] },
  { id: 'prev-exp-2', title: '전시회 부스 비품', daysAgo: 3, status: 'pending', lines: [[4, 246500, 4, '다이소', true], [0, 80000, 4, '용달화물', true]] },
  { id: 'prev-exp-1', title: '11월 주유비', daysAgo: 12, status: 'approved', settle_status: 'unpaid', lines: [[2, 92000, 18, 'SK에너지', true], [2, 92000, 14, 'GS칼텍스', true]] },
  {
    id: 'prev-exp-4', title: '부산 출장 경비', daysAgo: 20, status: 'approved', settle_status: 'paid', paid_at: ago(4), confirm_status: 'awaiting',
    confirm_due_at: dayjs().add(10, 'day').toISOString(), lines: [[0, 119600, 24, 'KTX', true], [3, 98000, 24, '토요코인 부산역', true], [1, 27000, 23, '본전돼지국밥', true]],
  },
  {
    id: 'prev-exp-5', title: '10월 교통비', daysAgo: 45, status: 'approved', settle_status: 'paid', paid_at: ago(38), confirm_status: 'confirmed', confirmed_at: ago(37),
    closed_by: 'employee', lines: [[0, 64200, 50, '카카오T', true]],
  },
  { id: 'prev-exp-6', title: '개발 서버 이용료', daysAgo: 16, claim_kind: 'corporate_card', status: 'approved', settle_status: 'none', lines: [[4, 132000, 17, '클라우드 이용료', true]] },
  { id: 'prev-exp-7', title: '팀 회식', daysAgo: 30, status: 'rejected', lines: [[1, 215000, 31, '소담', true]] },
];

function makeClaim({ daysAgo, lines, ...seed }: Seed): ExpenseClaim {
  return {
    user_id: ME, user_name: '홍길동', claim_kind: 'reimbursement', status: 'draft', settle_status: 'none', settlement_batch_id: null,
    paid_at: null, confirm_status: 'none', confirm_due_at: null, confirmed_at: null, closed_by: null, dispute_note: null,
    created_at: ago(daysAgo), total_amount: lines.reduce((sum, l) => sum + l[1], 0), ...seed,
  };
}

export const previewMyClaims = (): ExpenseClaim[] => SEEDS.map(makeClaim);

export const previewAwaitingConfirm = (): ExpenseClaim[] => previewMyClaims().filter((c) => c.confirm_status === 'awaiting');

export function previewFinance(): FinanceData {
  const other = (id: string, user_name: string, title: string, daysAgo: number, amount: number, extra: Partial<ExpenseClaim> = {}) =>
    makeClaim({ id, title, daysAgo, user_name, user_id: id, status: 'approved', settle_status: 'unpaid', lines: [[4, amount, daysAgo + 2, '쿠팡', true]], ...extra });
  const mine = previewMyClaims();
  return {
    toPay: [...mine.filter((c) => c.settle_status === 'unpaid'), other('prev-fin-1', '박서연', '고객사 미팅 식대', 6, 87500), other('prev-fin-2', '이준호', '현장 공구 구입', 5, 143200)],
    disputed: [other('prev-fin-3', '최민지', '11월 교통비', 15, 52300, { settle_status: 'paid', paid_at: ago(5), confirm_status: 'disputed', dispute_note: '5만원만 입금됐습니다. 2,300원이 모자랍니다.' })],
    paid: [...mine.filter((c) => c.settle_status === 'paid'), other('prev-fin-4', '정하늘', '10월 식대', 50, 76000, { settle_status: 'paid', paid_at: ago(38), confirm_status: 'auto_closed', closed_by: 'auto' })],
    corporate: mine.filter((c) => c.claim_kind === 'corporate_card'),
  };
}

export function previewClaim(id: string): { claim: ExpenseClaim; items: ExpenseClaimItem[] } | null {
  const seed = SEEDS.find((s) => s.id === id);
  if (!seed) return null;
  const items = seed.lines.map(([category, amount, daysAgo, merchant, receipt], i): ExpenseClaimItem => ({
    id: `${id}-item-${i}`, claim_id: id, category_id: `prev-cat-${category}`, amount, vat_amount: null,
    spent_at: dayjs(ago(daysAgo)).format('YYYY-MM-DD'), merchant, payment_method: seed.claim_kind === 'corporate_card' ? 'corporate_card' : 'personal',
    receipt_path: receipt ? `preview/${id}-${i}.jpg` : null, receipt_name: receipt ? '영수증.jpg' : null, memo: null,
    expense_categories: { name: CATEGORY_NAMES[category] },
  }));
  return { claim: makeClaim(seed), items };
}

export function previewExpenseApproval(id: string): Approval | null {
  const claim = previewMyClaims().find((c) => c.id === id);
  if (!claim || claim.status === 'draft' || claim.status === 'cancelled') return null;
  return {
    id: `prev-appr-${id}`, entity_type: 'expense', entity_id: id, entity_label: claim.title, status: claim.status, requested_by_name: claim.user_name,
    approver_id: ME, approver_name: '박서연', note: '확인 부탁드립니다',
    decision_note: claim.status === 'rejected' ? '참석자 명단을 메모에 적어 다시 올려주세요' : null,
    decided_at: claim.status === 'pending' ? null : claim.created_at, created_at: claim.created_at,
  };
}

export const previewManagers = (): ExpenseManagerRow[] => [
  { user_id: 'prev-user-1', name: '박서연', granted_by_name: '홍길동', created_at: ago(120) },
  { user_id: ME, name: '홍길동', granted_by_name: null, created_at: ago(200) },
];
