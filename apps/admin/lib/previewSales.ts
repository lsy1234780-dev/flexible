// PREVIEW_MODE=true 일 때 쓰는 수주·견적·발주·거래처 상세 예시 — 오늘을 기준으로 만든다
import dayjs from 'dayjs';
import { PREVIEW_COMPANIES, PREVIEW_PRODUCTS, PREVIEW_PURCHASE_ORDERS, PREVIEW_QUOTATIONS, getPreviewCompanyPrices } from './previewData';

const ago = (days: number, hour = 10) => dayjs().subtract(days, 'day').hour(hour).minute(20).second(0).toISOString();
const ADMIN = 'sales@flexible.test';

const CONTACTS = [
  { contact_name: '김도윤', contact_phone: '010-1234-5678', contact_email: 'doyun@aa.example', contact_position: '대표' },
  { contact_name: '이서준', contact_phone: '010-2345-6789', contact_email: null, contact_position: '구매팀장' },
  { contact_name: '박지아', contact_phone: '010-3456-7890', contact_email: 'jia@cc.example', contact_position: '물류팀장' },
];

const product = (n: number) => PREVIEW_PRODUCTS[n - 1];

// [제품 번호, 수량, 단가]
type Line = [number, number, number];

function makeOrder(n: number, status: string, daysAgo: number, companyIndex: number, lines: Line[], notes: string | null = null) {
  const company = PREVIEW_COMPANIES[companyIndex];
  const reached = ['shipped', 'packed', 'completed'].includes(status);
  const confirmed = status === 'confirmed' || reached;
  return {
    id: `prev-ord-00${n}`, order_number: `ORD-2026-0${30 + n}`, status, notes,
    created_at: ago(daysAgo), confirmed_at: confirmed ? ago(daysAgo, 14) : null, confirmed_by: confirmed ? ADMIN : null,
    companies: { id: company.id, name: company.name, ...CONTACTS[companyIndex % CONTACTS.length] },
    order_items: lines.map(([p, quantity, unit_price], i) => ({
      id: `prev-oi-${n}-${i}`, product_id: product(p).id, quantity, unit_price,
      products: { name: product(p).name, barcode: product(p).barcode },
    })),
    quotations: n % 2 === 1 ? [{
      id: PREVIEW_QUOTATIONS[0].id, number: PREVIEW_QUOTATIONS[0].number, status: 'sent', issued_at: ago(daysAgo + 2),
      quotation_items: [
        ...lines.map(([p, quantity, unit_price]) => ({ product_id: product(p).id, label: null, quantity, unit_price, is_taxable: true })),
        { product_id: null, label: '설치비', quantity: 1, unit_price: 150000, is_taxable: true },
        { product_id: null, label: '단골 할인', quantity: 1, unit_price: -100000, is_taxable: false },
      ],
    }] : [],
    shipments: reached ? [{ id: `prev-sh-${n}`, notified_at: null, serial_level: 'L2', serial_source: null }] : [],
  };
}

const ORDERS = [
  makeOrder(1, 'pending', 1, 0, [[1, 20, 82000], [8, 100, 11000], [10, 5, 35000]], '납품은 오전 중으로 부탁드립니다.\n하차 시 연락 주세요.'),
  makeOrder(2, 'pending', 3, 1, [[6, 4, 320000]]),
  makeOrder(3, 'confirmed', 5, 2, [[4, 6, 205000], [9, 40, 17500]]),
  makeOrder(4, 'shipped', 7, 0, [[2, 10, 93000], [1, 3, 82000]]),
  makeOrder(5, 'packed', 8, 3, [[7, 8, 275000]]),
  makeOrder(6, 'cancelled', 12, 1, [[3, 2, 150000]]),
];

export function previewNewOrders() {
  return ORDERS;
}

export function findPreviewOrder(slug: string) {
  return ORDERS.find((o) => o.id === slug || o.order_number === slug) ?? null;
}

export function previewShipmentDetail(orderId: string) {
  const order = findPreviewOrder(orderId);
  if (!order) return null;
  return {
    id: order.id, order_number: order.order_number, status: order.status, company_id: order.companies.id,
    companies: { id: order.companies.id, name: order.companies.name },
    order_items: order.order_items.map((item) => ({
      ...item,
      products: { id: item.product_id, name: item.products.name, barcode: item.products.barcode, serial_mode: 'pool', base_stock: 40 },
    })),
    shipments: order.shipments.map((s) => ({ id: s.id, serial_level: s.serial_level, serial_source: null, memo: null })),
  };
}

export function previewAvailableSerials(productId: string) {
  return Array.from({ length: 8 }, (_, i) => ({
    id: `prev-serial-${productId.slice(-2)}-${i + 3}`, serial_number: i + 3, unit_barcode: `88012340000${productId.slice(-2)}-${String(i + 3).padStart(4, '0')}`,
    manufacturer_serial: i % 3 === 2 ? null : `SN-26${productId.slice(-2)}${100 + i}`, status: 'in_stock',
    product_lots: { lot_number: 'LOT-2611', manufactured_at: ago(60), received_at: ago(30) },
  }));
}

export function previewShipmentSerials() {
  const p = product(1);
  return [1, 2, 3].map((n) => ({
    id: `prev-ss-${n}`, quantity: 1, assigned_by: ADMIN, created_at: ago(6),
    inventory_items: { id: `prev-inv-${n}`, serial_number: n, unit_barcode: `${p.barcode}-000${n}`, manufacturer_serial: `SN-2601${n}` },
    products: { id: p.id, name: p.name, barcode: p.barcode, serial_mode: 'pool' },
  }));
}

export function previewQuotation(id: string) {
  const base = PREVIEW_QUOTATIONS.find((q) => q.id === id) ?? PREVIEW_QUOTATIONS[0];
  const item = (n: number, p: number, quantity: number, unit_price: number) => ({
    id: `prev-qi-${n}`, product_id: product(p).id, label: null, quantity, unit_price, is_taxable: true,
    products: { name: product(p).name, barcode: product(p).barcode },
  });
  return {
    ...base,
    issued_at: ago(4),
    order_id: ORDERS[0].id,
    orders: { id: ORDERS[0].id, order_number: ORDERS[0].order_number, status: 'pending' },
    quotation_items: [
      item(1, 1, 20, 82000), item(2, 8, 100, 11000), item(3, 10, 5, 35000),
      { id: 'prev-qi-4', product_id: null, label: '설치비', quantity: 1, unit_price: 150000, is_taxable: true, products: null },
      { id: 'prev-qi-5', product_id: null, label: '단골 할인', quantity: 1, unit_price: -100000, is_taxable: false, products: null },
    ],
  };
}

export function previewSuppliers() {
  return [
    { id: 'prev-sup-1', name: '한국포장자재', contact_name: '정민재', contact_phone: '02-1234-5678', contact_email: null, country: 'KR' },
    { id: 'prev-sup-2', name: 'Shenzhen Scan Tech', contact_name: 'Li Wei', contact_phone: null, contact_email: null, country: 'CN' },
  ];
}

const shipment = (n: number, stage: string, receivingOrderId: string | null) => ({
  id: `prev-ship-${n}`, title: `${n}차 선적`, stage, shipping_type: n === 1 ? 'air' : 'sea', bl_number: `HKG26${n}118`,
  estimated_arrival: dayjs().add(n * 6 - 8, 'day').format('YYYY-MM-DD'), actual_arrival: null, customs_status: 'pending',
  receiving_order_id: receivingOrderId, created_at: ago(9 - n),
});

const USD_ORDER = {
  id: 'prev-po-usd', po_number: 'PO-2026-022', title: '스캐너 4분기 해외 발주', supplier_id: 'prev-sup-2',
  supplier: 'Shenzhen Scan Tech', supplier_contact: null, total_amount: 18600, currency: 'USD', exchange_rate: 1380,
  vat_amount: null, payment_status: 'partial', status: 'draft', memo: '잔금은 선적 서류 확인 후 송금', created_by: null,
  created_at: ago(11), updated_at: ago(2),
  companies: { id: 'prev-sup-2', name: 'Shenzhen Scan Tech', contact_name: 'Li Wei', contact_phone: null },
  purchase_order_items: ([[1, 200, 54], [2, 100, 62], [10, 80, 20]] as Line[]).map(([p, quantity, unit_cost], i) => ({
    id: `prev-poi-${i}`, product_id: product(p).id, quantity, unit_cost, memo: null,
    products: { name: product(p).name, barcode: product(p).barcode },
  })),
  purchase_order_payments: [
    { id: 'prev-pay-1', amount: 5580, currency: 'USD', method: 'T/T', paid_at: ago(10), label: '계약금 30%', memo: null, attachment_url: null, created_at: ago(10) },
  ],
  inbound_shipments: [shipment(2, 'in_transit', null), shipment(1, 'arrived', 'prev-rco-0000-0000-000000000001')],
};

export function previewPurchaseOrders() {
  return [USD_ORDER, ...PREVIEW_PURCHASE_ORDERS];
}

export function previewPurchaseOrder(id: string) {
  return previewPurchaseOrders().find((po) => po.id === id) ?? null;
}

export function previewInboundShipment(id: string) {
  const found = USD_ORDER.inbound_shipments.find((s) => s.id === id);
  if (!found) return null;
  const items = USD_ORDER.purchase_order_items.slice(0, id.endsWith('1') ? 1 : 3);
  return {
    ...found, purchase_order_id: USD_ORDER.id, container_number: null, origin_country: 'CN', carrier: null, tracking_number: null,
    vehicle_number: null, customs_amount: null, customs_cleared_at: null, memo: null, created_by: null, updated_at: found.created_at,
    purchase_orders: { id: USD_ORDER.id, title: USD_ORDER.title, supplier: USD_ORDER.supplier, payment_status: 'partial' },
    inbound_shipment_items: items.map((i) => ({ ...i, id: `${found.id}-${i.id}`, quantity: i.quantity / 2 })),
    inbound_shipment_events: [],
  };
}

export function previewCompany(id: string) {
  const index = PREVIEW_COMPANIES.findIndex((c) => c.id === id);
  if (index < 0) return null;
  return { ...PREVIEW_COMPANIES[index], country: 'KR', auth_user_id: null, ...CONTACTS[index % CONTACTS.length] };
}

export function previewCompanyProducts(companyId: string) {
  const prices = getPreviewCompanyPrices(companyId);
  return PREVIEW_PRODUCTS.slice(0, 6).map((p, i) => {
    const custom = prices[p.id] !== undefined && prices[p.id] !== p.base_price ? prices[p.id] : null;
    const override = custom != null || i === 2
      ? { custom_price: custom, visible_stock: null, stock_ratio: i === 2 ? 50 : null, max_visible_stock: i === 2 ? 20 : null, is_visible: i !== 4 }
      : null;
    return {
      product: { id: p.id, name: p.name, barcode: p.barcode, base_price: p.base_price, base_stock: p.base_stock },
      override,
      effectivePrice: custom ?? p.base_price,
      effectiveStock: i === 2 ? 20 : p.base_stock,
      isVisible: override ? override.is_visible : true,
    };
  });
}

export function previewCompanyTransactions(companyId: string) {
  return ORDERS.filter((o) => o.companies.id === companyId).map((o) => ({
    id: o.id, type: 'sale' as const, label: o.order_number, currency: 'KRW', status: o.status, date: o.created_at,
    amount: o.order_items.reduce((s, i) => s + i.quantity * i.unit_price, 0),
    itemSummary: `${o.order_items.length}종 ${o.order_items.reduce((s, i) => s + i.quantity, 0)}개`,
  }));
}

export function previewCrmLogs(companyId: string) {
  const log = (n: number, action: string, memo: string | null) => ({
    id: `prev-crm-${n}`, company_id: companyId, order_id: null, action, memo, created_by: ADMIN, created_at: ago(n * 2), orders: null,
  });
  return [log(1, '메모', '다음 분기 단가 조정 요청, 12월 중 재논의'), log(2, '출고 지시', null), log(3, '발주 확정', null)];
}
