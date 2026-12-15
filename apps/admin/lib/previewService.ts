// PREVIEW_MODE=true 일 때 쓰는 A/S 예시 — 기한과 보증이 그럴듯하게 보이도록 오늘을 기준으로 만든다
import dayjs from 'dayjs';
import type { AsStatus } from '@/lib/asConstants';
import { PREVIEW_COMPANIES, PREVIEW_PRODUCTS } from './previewData';

const ago = (days: number, hour = 10) => dayjs().subtract(days, 'day').hour(hour).minute(20).second(0).toISOString();
const dateIn = (days: number) => dayjs().add(days, 'day').format('YYYY-MM-DD');

const STEPS: AsStatus[] = ['received', 'inspecting', 'repairing', 'completed', 'returned'];
const STEP_NOTES: Record<AsStatus, string> = {
  received: '접수',
  inspecting: '검수 시작',
  repairing: '검수를 마치고 수리로 넘김',
  completed: '수리 완료, 시험 동작 정상',
  returned: '택배로 반납',
};

interface Seed {
  status: AsStatus;
  daysAgo: number;
  product: number;
  serial: string | null;
  company: number | null;
  customer: string | null;
  phone: string | null;
  symptom: string;
  parts?: string[];
  inspection?: string;
  repair?: string;
  assignee: string | null;
  /** 오늘부터 완료 예정일까지 (음수면 지남) */
  due: number | null;
  cost?: number;
  memo?: string;
}

const SEEDS: Seed[] = [
  { status: 'received', daysAgo: 0, product: 6, serial: 'SN-P600-001', company: 1, customer: '박영희', phone: '010-9876-5432', symptom: '스캔 후 데이터가 PC로 전달되지 않습니다. 블루투스는 연결된 것으로 나옵니다.', assignee: null, due: null },
  { status: 'received', daysAgo: 1, product: 1, serial: '8801234000001-0002', company: 0, customer: '김도윤', phone: '010-1234-5678', symptom: '버튼을 눌러도 레이저가 나오지 않음', assignee: '홍길동', due: 4 },
  { status: 'inspecting', daysAgo: 2, product: 4, serial: 'SN-LP400-001', company: 2, customer: '박지아', phone: '010-3456-7890', symptom: '라벨을 뽑으면 세로줄이 생깁니다', assignee: '이준호', due: 2 },
  {
    status: 'repairing', daysAgo: 6, product: 1, serial: 'SN-BT100-001', company: 0, customer: '김철수', phone: '010-1234-5678',
    symptom: '전원이 켜지지 않고 충전도 되지 않음', parts: ['전원 불량', '충전 불량'],
    inspection: '충전 포트 핀이 부식되고 끊어져 있습니다.\n배터리 잔량 0%, 외부 충격 흔적은 없습니다.', repair: '충전 포트 교체 진행 중',
    assignee: '홍길동', due: -1, cost: 35000, memo: '부품 주문 완료',
  },
  {
    status: 'completed', daysAgo: 8, product: 4, serial: null, company: null, customer: '최민석', phone: '010-5555-1212',
    symptom: '라벨 인쇄 시 줄무늬 발생', parts: ['기타'], inspection: '인쇄 헤드가 타서 교체가 필요합니다.', repair: '헤드 교체 완료. 시험 인쇄 정상.',
    assignee: '최민지', due: -2, cost: 58000,
  },
  {
    status: 'returned', daysAgo: 24, product: 2, serial: '8801234000002-0001', company: 1, customer: '이서준', phone: '010-2345-6789',
    symptom: 'QR 인식이 느림', parts: ['소프트웨어 오류'], inspection: '펌웨어가 예전 버전입니다.', repair: '펌웨어 2.1로 올리고 인식 속도 확인.',
    assignee: '홍길동', due: -18, cost: 0,
  },
];

export function getPreviewAsRequests() {
  return SEEDS.map((s, i) => {
    const step = STEPS.indexOf(s.status);
    const product = PREVIEW_PRODUCTS[s.product - 1];
    const company = s.company === null ? null : PREVIEW_COMPANIES[s.company];
    return {
      id: `prev-as-${i + 1}`,
      number: `AS-2026-0${38 - i}`,
      status: s.status,
      customer_name: s.customer,
      customer_phone: s.phone,
      product_name: product.name,
      serial_number: s.serial,
      symptom: s.symptom,
      defective_parts: s.parts ?? [],
      inspection_content: s.inspection ?? null,
      repair_content: s.repair ?? null,
      assigned_to: s.assignee,
      estimated_completion_at: s.due === null ? null : dateIn(s.due),
      completed_at: step >= 3 ? ago(Math.max(0, s.daysAgo - 5), 15) : null,
      repair_cost: s.cost ?? null,
      memo: s.memo ?? null,
      created_at: ago(s.daysAgo),
      updated_at: ago(0),
      companies: company && { id: company.id, name: company.name },
      products: { id: product.id, name: product.name, barcode: product.barcode },
      as_logs: STEPS.slice(0, step + 1).map((status, n) => ({
        id: `prev-aslog-${i}-${n}`,
        status,
        content: STEP_NOTES[status],
        created_by_name: s.assignee ?? '관리자',
        created_at: ago(Math.max(0, s.daysAgo - n), 10 + n),
      })),
    };
  });
}
