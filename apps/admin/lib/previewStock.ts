// PREVIEW_MODE=true 일 때 쓰는 재고·시리얼·입고·창고 예시 — 오늘을 기준으로 만든다
import dayjs from 'dayjs';
import type { LocationType, SerialStatus, WarehouseLocation } from '@/types/database';
import { PREVIEW_PRODUCTS, PREVIEW_SHIPPED_ITEMS, PREVIEW_WAREHOUSES } from './previewData';

const ago = (days: number, hour = 10) => dayjs().subtract(days, 'day').hour(hour).minute(20).second(0).toISOString();
const product = (n: number) => PREVIEW_PRODUCTS[n - 1];
const productRef = (n: number) => ({ id: product(n).id, name: product(n).name, barcode: product(n).barcode });

// ── 재고 ──

// [실재고, 미확정 수주, 확정 대기, 출고 중, 제품에 기록된 재고(다를 때만)]
const STOCK: [number, number, number, number, number?][] = [
  [128, 20, 0, 3], [86, 0, 0, 10], [9, 2, 0, 0], [42, 0, 6, 0], [35, 0, 0, 0],
  [3, 4, 0, 0, 5], [0, 0, 0, 8], [480, 100, 0, 0], [320, 0, 40, 0], [12, 5, 0, 0],
];

export function previewInventory() {
  return PREVIEW_PRODUCTS.map((p, i) => {
    const [real, pending, confirmed, shipping, recorded] = STOCK[i];
    return {
      ...p,
      base_stock: recorded ?? real, real_stock: real, pending_stock: pending, confirmed_stock: confirmed, shipping_stock: shipping,
      shipped_count: PREVIEW_SHIPPED_ITEMS.filter((item) => item.product_id === p.id).length,
    };
  });
}

// [제품 번호, 구분, 수량, 비고, 며칠 전]
const LOGS: [number, 'in' | 'out', number, string | null, number][] = [
  [1, 'out', 3, 'ORD-2026-034 출고', 0], [8, 'in', 200, '라벨 롤 입고', 1], [2, 'out', 10, 'ORD-2026-034 출고', 1],
  [5, 'in', 15, null, 2], [6, 'out', 1, '전시용 반출', 3], [1, 'in', 50, '스캐너 입고 2차', 4], [9, 'in', 120, null, 6],
  [7, 'out', 8, 'ORD-2026-035 출고', 7], [1, 'out', 12, 'ORD-2026-031 출고', 9], [1, 'in', 80, '스캐너 입고 1차', 14],
  [1, 'out', 5, '직접 출고', 16], [1, 'in', 30, null, 20], [1, 'out', 2, '불량 교환', 22], [1, 'out', 10, 'ORD-2026-022 출고', 25],
  [1, 'in', 40, null, 31], [1, 'out', 6, null, 35], [1, 'in', 20, '초도 물량', 40],
];

const logs = () => LOGS.map(([p, type, quantity, memo, days], i) => ({
  id: `prev-log-${i}`, product_id: product(p).id, quantity, type, memo, scanned_by: null, created_at: ago(days, 15),
  products: { name: product(p).name, barcode: product(p).barcode },
}));

export const previewRecentLogs = (limit: number) => logs().slice(0, limit);

export function previewProduct(id: string) {
  const found = previewInventory().find((p) => p.id === id);
  if (!found) return null;
  return { ...found, inventory_logs: logs().filter((log) => log.product_id === id) };
}

// ── 창고 위치 ──

// [번호, 상위 번호, 종류, 이름, 코드, 설명]
const PLACES: [number, number | null, LocationType, string, string, string?][] = [
  [1, null, 'zone', '스캐너 구역', 'A', '출입구 옆, 낱개 피킹'], [2, 1, 'aisle', '1번 통로', 'A1'], [3, 2, 'rack', '왼쪽 랙', 'A1-L'],
  [4, 3, 'level', '1층', 'A1-L1'], [5, 3, 'level', '2층', 'A1-L2'], [6, 2, 'rack', '오른쪽 랙', 'A1-R'],
  [7, null, 'zone', '소모품 구역', 'B', '팔레트 보관'], [8, 7, 'aisle', '1번 통로', 'B1'], [9, 7, 'aisle', '2번 통로', 'B2'],
  [10, null, 'zone', '반품 구역', 'R'],
];

const placeId = (n: number) => `prev-loc-${n}`;

export function previewLocations(warehouseId: string): WarehouseLocation[] {
  if (warehouseId !== PREVIEW_WAREHOUSES[0].id) return [];
  const pathOf = (n: number | null): string[] => {
    const place = PLACES.find(([id]) => id === n);
    return place ? [...pathOf(place[1]), place[3]] : [];
  };
  return PLACES.map(([n, parent, type, name, code, description]) => ({
    id: placeId(n), warehouse_id: warehouseId, parent_id: parent ? placeId(parent) : null, type, name, code,
    full_path: pathOf(n).join(' > '), depth: pathOf(n).length - 1, sort_order: n, description: description ?? null,
    is_active: true, created_at: ago(90),
  }));
}

export const previewWarehouse = (id: string) => PREVIEW_WAREHOUSES.find((w) => w.id === id) ?? PREVIEW_WAREHOUSES[0];

/** 창고 바로 아래(null)나 특정 위치에 있는 시리얼 제품 */
export function previewItemsAt(warehouseId: string, locationId: string | null) {
  if (warehouseId !== PREVIEW_WAREHOUSES[0].id) return [];
  const amounts: [number, number][] = locationId === null ? [[4, 6], [5, 3]] : locationId === placeId(4) ? [[1, 12]] : [];
  return amounts.flatMap(([p, count]) => Array.from({ length: count }, (_, i) => ({ id: `prev-at-${p}-${i}`, products: productRef(p) })));
}

/** 시리얼 없이 수량만 적어 둔 재고 */
export function previewBulkAt(warehouseId: string, locationId: string | null) {
  if (warehouseId !== PREVIEW_WAREHOUSES[0].id) return [];
  if (locationId === null) return [{ id: 'prev-bulk-1', quantity: 480, products: productRef(8) }];
  return locationId === placeId(8) ? [{ id: 'prev-bulk-2', quantity: 320, products: productRef(9) }] : [];
}

// ── 시리얼 ──

const SERIAL_STATUSES: SerialStatus[] = ['in_stock', 'in_stock', 'in_stock', 'reserved', 'in_stock', 'shipped', 'in_stock', 'sold', 'in_stock', 'disposed'];

function serials(productId: string) {
  const index = PREVIEW_PRODUCTS.findIndex((p) => p.id === productId);
  if (index < 0 || index > 6) return [];
  const warehouse = PREVIEW_WAREHOUSES[0];
  const places = previewLocations(warehouse.id);
  return Array.from({ length: 64 }, (_, i) => {
    const place = i % 5 === 4 ? null : places[3 + (i % 2)];
    return {
      id: `prev-item-${index}-${i + 1}`, product_id: productId, serial_number: i + 1,
      unit_barcode: i % 7 === 6 ? null : `${PREVIEW_PRODUCTS[index].barcode}-${String(i + 1).padStart(4, '0')}`,
      manufacturer_serial: i % 4 === 3 ? null : `SN26${String(index + 1).padStart(2, '0')}${String(1040 + i)}`,
      status: SERIAL_STATUSES[i % SERIAL_STATUSES.length], created_at: ago(40 - Math.floor(i / 4)),
      product_lots: i % 6 === 5 ? null : { lot_number: i < 32 ? 'LOT-260620' : 'LOT-260712', manufactured_at: '2026-06-12' },
      warehouse_id: i % 9 === 8 ? null : warehouse.id, location_id: place?.id ?? null,
      warehouses: i % 9 === 8 ? null : { id: warehouse.id, name: warehouse.name, code: warehouse.code },
      warehouse_locations: place, products: productRef(index + 1),
    };
  });
}

export function previewSerials(productId: string, page: number, pageSize: number, status?: string, search?: string) {
  const term = search?.trim().toLowerCase();
  const found = serials(productId).filter((s) => (
    (!status || status === 'all' || s.status === status)
    && (!term || [s.unit_barcode, s.manufacturer_serial, s.product_lots?.lot_number].some((v) => v?.toLowerCase().includes(term)))
  ));
  return { serials: found.slice((page - 1) * pageSize, page * pageSize), total: found.length, page, pageSize };
}

export function previewSerialCounts(productId: string) {
  const counts: Record<string, number> = { in_stock: 0, reserved: 0, shipped: 0, sold: 0, disposed: 0 };
  for (const s of serials(productId)) counts[s.status] += 1;
  return counts;
}

export function previewFindItems(query: string) {
  const term = query.trim().toLowerCase();
  return PREVIEW_PRODUCTS.flatMap((p) => serials(p.id))
    .filter((s) => [s.unit_barcode, s.manufacturer_serial].some((v) => v?.toLowerCase().includes(term)))
    .slice(0, 20);
}

// ── 입고 작업 ──

// [제목, 상태, 며칠 전, 메모, [제품 번호, 지시 수량, 입고 수량][]]
const RECEIVINGS: [string | null, string, number, string | null, [number, number, number][]][] = [
  ['스캐너 입고 3차', 'awaiting_confirmation', 1, '박스 하나가 찌그러져 왔습니다. 확정 전에 확인해 주세요.', [[1, 50, 50], [2, 30, 30], [10, 20, 22]]],
  ['프린터 입고', 'in_progress', 2, null, [[4, 20, 12], [5, 15, 0]]],
  ['단말기 입고', 'pending', 3, null, [[6, 10, 0], [7, 25, 0]]],
  [null, 'pending', 4, null, [[9, 300, 0]]],
  ['라벨 롤 입고', 'completed', 12, null, [[8, 500, 500]]],
  ['샘플 입고', 'cancelled', 20, null, [[3, 2, 0]]],
];

export function previewReceivingOrders() {
  return RECEIVINGS.map(([title, status, days, memo, items], i) => ({
    id: `prev-rco-${i + 1}`, title, status, memo, created_at: ago(days),
    completed_at: status === 'completed' ? ago(days - 1, 16) : null, confirmed_at: status === 'completed' ? ago(days - 1, 16) : null,
    receiving_items: items.map(([p, expected, received], j) => ({
      id: `prev-ri-${i}-${j}`, product_id: product(p).id, expected_quantity: expected, received_quantity: received, products: productRef(p),
    })),
  }));
}

export const previewReceivingOrder = (id: string) => previewReceivingOrders().find((o) => o.id === id) ?? null;

// ── LOT ──

// [제품 번호, 제조일, 며칠 전 입고, 수량, 메모]
const LOTS: [number, string, number | null, number, string | null][] = [
  [5, '2026-07-12', 2, 210, null], [1, '2026-07-12', 4, 50, '스캐너 입고 2차'], [1, '2026-06-20', 14, 128, null],
  [2, '2026-06-18', 18, 86, '펌웨어 2.1 탑재'], [8, '2026-05-30', null, 480, null],
];

export function previewLots(productId?: string) {
  return LOTS.map(([p, made, days, quantity, memo], i) => ({
    id: `prev-lot-${i}`, lot_number: `LOT-${dayjs(made).format('YYMMDD')}`, product_id: product(p).id, manufactured_at: made,
    received_at: days === null ? null : ago(days), quantity, memo, created_at: ago(days ?? 1),
    products: { name: product(p).name, barcode: product(p).barcode },
  })).filter((lot) => !productId || lot.product_id === productId);
}
