// PREVIEW_MODE=true 일 때 쓰는 물류 화면 예시 — 오늘을 기준으로 만든다
import dayjs from 'dayjs';
import type { HistoryItem } from '@/actions/orders';

const ago = (hours: number) => dayjs().subtract(hours, 'hour').toISOString();

const PRODUCTS = [
  { id: 'prev-p1', name: '무선 바코드 스캐너 BT-100', barcode: '8801234000001' },
  { id: 'prev-p2', name: '라벨 프린터 LP-400', barcode: '8801234000004' },
  { id: 'prev-p3', name: '라벨 롤 (57x40, 1000매)', barcode: '8801234000008' },
];

const COMPANIES = ['AA유통', 'BB전자', '한국물류(주)', 'DD테크'].map((name, i) => ({ id: `prev-c${i}`, name }));

const line = (product: number, quantity: number) => ({
  id: `prev-line-${product}-${quantity}`, product_id: PRODUCTS[product].id, quantity, unit_price: 0, products: PRODUCTS[product],
});

const shipment = (id: string, level: string, hours: number) => ({
  id, status: 'shipped', serial_level: level, serial_source: null, created_at: ago(hours), packed_at: ago(hours), completed_at: ago(hours),
});

const order = (n: number, company: number, status: string, level: string, items: ReturnType<typeof line>[], hours: number) => ({
  id: `prev-order-${n}`, order_number: `ORD-2026-0${n}`, status, created_at: ago(hours + 20), confirmed_at: ago(hours + 3),
  companies: COMPANIES[company], order_items: items, shipments: [shipment(`prev-sh-${n}`, level, hours)],
});

export const previewShipped = () => [
  order(31, 0, 'shipped', 'L0', [line(0, 3), line(2, 10)], 2),
  order(34, 1, 'shipped', 'L2', [line(1, 2)], 4),
  order(35, 2, 'shipped', 'L1', [line(0, 2)], 5),
];

export const previewPacked = () => [
  order(28, 3, 'packed', 'L0', [line(2, 40)], 6),
  order(29, 0, 'packed', 'L0', [line(0, 1), line(1, 1), line(2, 5)], 7),
];

export const previewCompleted = () => [
  order(25, 1, 'completed', 'L0', [line(1, 3)], 26),
  order(24, 2, 'completed', 'L0', [line(0, 4), line(2, 20)], 29),
];

export const previewShipmentSerials = (shipmentId: string) => (shipmentId !== 'prev-sh-34' ? [] : [1, 2].map((n) => ({
  id: `prev-ss-${n}`, quantity: 1, assigned_by: 'admin', created_at: ago(4),
  inventory_items: { id: `prev-inv-${n}`, serial_number: n, unit_barcode: `8801234000004-000${n}`, manufacturer_serial: `LP4-77120${n}` },
  products: { ...PRODUCTS[1], serial_mode: 'strict' },
})));

export const previewAvailableSerials = () => [11, 12, 13, 14].map((n) => ({
  id: `prev-av-${n}`, serial_number: n, unit_barcode: `8801234000001-00${n}`, manufacturer_serial: n % 2 ? `BT1-20${n}` : null, status: 'in_stock',
}));

const receiving = (id: string, title: string, status: string, hours: number, rows: [number, number, number][]) => ({
  id, title, status, memo: null, created_at: ago(hours), completed_at: ['pending', 'in_progress'].includes(status) ? null : ago(hours - 2),
  receiving_items: rows.map(([product, expected, received]) => ({
    id: `${id}-${product}`, product_id: PRODUCTS[product].id, expected_quantity: expected, received_quantity: received, products: PRODUCTS[product],
  })),
});

export const previewReceiving = () => [
  receiving('prev-r1', '선전 1차 입고', 'in_progress', 5, [[0, 50, 20], [1, 10, 10]]),
  receiving('prev-r2', '라벨 롤 정기 입고', 'pending', 2, [[2, 200, 0]]),
];

export const previewReceivingHistory = () => [
  receiving('prev-r3', '11월 추가 입고', 'awaiting_confirmation', 28, [[0, 30, 30]]),
  receiving('prev-r4', '프린터 입고', 'completed', 52, [[1, 15, 15]]),
  receiving('prev-r5', '중복 등록 건', 'cancelled', 75, [[2, 100, 0]]),
];

export const previewPending = () => [
  { product_id: 'prev-p1', productName: PRODUCTS[0].name, barcode: PRODUCTS[0].barcode, totalExpected: 50, totalReceived: 20, staged: 5, remaining: 30 },
  { product_id: 'prev-p3', productName: PRODUCTS[2].name, barcode: PRODUCTS[2].barcode, totalExpected: 200, totalReceived: 0, staged: 0, remaining: 200 },
  { product_id: 'prev-p2', productName: PRODUCTS[1].name, barcode: PRODUCTS[1].barcode, totalExpected: 0, totalReceived: 0, staged: 2, remaining: 0 },
];

export const previewStaging = () => [0, 1].map((n) => ({
  id: `prev-st-${n}`, product_id: PRODUCTS[n].id, quantity: n ? 2 : 5, scanned_barcode: PRODUCTS[n].barcode, memo: null, created_at: ago(1 + n),
  products: { name: PRODUCTS[n].name, barcode: PRODUCTS[n].barcode, is_temporary: false },
}));

export function previewStagingScan(barcode: string, quantity: number) {
  const product = PRODUCTS.find((p) => p.barcode === barcode);
  if (!product) return { error: '등록되지 않은 바코드입니다', needTempProduct: true, scannedBarcode: barcode };
  return { success: true, autoMatched: product.id === 'prev-p3', message: `${product.name} ${quantity}개` };
}

export const previewHistory = (): HistoryItem[] => [
  { kind: 'logistics', id: 'h1', created_at: ago(1), action: '집하완료', companyName: 'DD테크', orderNumber: 'ORD-2026-028', memo: null },
  { kind: 'inventory', id: 'h2', created_at: ago(2), type: 'out', quantity: 1, memo: '전시용 반출', productName: PRODUCTS[0].name, barcode: PRODUCTS[0].barcode },
  { kind: 'inventory', id: 'h3', created_at: ago(3), type: 'in', quantity: 20, memo: null, productName: PRODUCTS[2].name, barcode: PRODUCTS[2].barcode },
  { kind: 'logistics', id: 'h4', created_at: ago(26), action: '출하완료', companyName: 'BB전자', orderNumber: 'ORD-2026-025', memo: null },
  { kind: 'receiving', id: 'h5', created_at: ago(50), title: '프린터 입고', productCount: 1, totalQty: 15, productNames: [PRODUCTS[1].name] },
];
