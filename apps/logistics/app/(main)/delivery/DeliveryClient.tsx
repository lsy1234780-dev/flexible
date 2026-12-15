'use client';

import { useState, useRef, useEffect, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Check, CheckCircle2, ChevronRight } from 'lucide-react';
import { packOrder, batchCompleteOrders } from '@/actions/orders';
import { getShipmentSerials, getAvailableSerials, logisticsAssignSerial } from '@/actions/shipments';
import dayjs from 'dayjs';
import BarcodeField from '@/components/BarcodeField';
import QtyStepper from '@/components/QtyStepper';
import ScanResult from '@/components/ScanResult';
import WorkHeader from '@/components/WorkHeader';
import { useConfirm } from '@/components/useConfirm';

interface OrderItem {
  id: string;
  product_id: string;
  quantity: number;
  unit_price: number;
  products: { name: string; barcode: string } | null;
}

interface Shipment {
  id: string;
  status: string;
  serial_level: string;
  serial_source: string | null;
  created_at: string;
}

interface ShippedOrder {
  id: string;
  order_number: string | null;
  status: string;
  created_at: string;
  confirmed_at: string | null;
  companies: { id: string; name: string } | null;
  order_items: OrderItem[];
  shipments: Shipment[];
}

interface PackedOrder {
  id: string;
  order_number: string | null;
  status: string;
  created_at: string;
  companies: { id: string; name: string } | null;
  order_items: { id: string; quantity: number; products: { name: string } | null }[];
  shipments: { id: string; packed_at: string | null; serial_level: string; serial_source: string | null }[];
}

interface CompletedOrder {
  id: string;
  order_number: string | null;
  status: string;
  created_at: string;
  companies: { id: string; name: string } | null;
  order_items: { id: string; quantity: number; products: { name: string } | null }[];
  shipments: { id: string; completed_at: string | null; serial_level: string; serial_source: string | null }[];
}

interface Props {
  shippedOrders: ShippedOrder[];
  packedOrders: PackedOrder[];
  completedOrders: CompletedOrder[];
}

interface ScanItem {
  productName: string;
  barcode: string;
  productId: string;
  required: number;
  scanned: number;
}

interface AssignedSerialInfo {
  id: string;
  productName: string;
  productId: string;
  serialNumber: number | null;
  unitBarcode: string | null;
  manufacturerSerial: string | null;
  quantity: number;
}

// 시리얼을 어떻게 챙겨야 하는 주문인지 (L0은 시리얼을 따로 보지 않는다)
const LEVEL_LABEL: Record<string, string> = { L1: '시리얼 고르기', L2: '시리얼 확인', L3: '시리얼 고르기' };

const orderLabel = (order: { id: string; order_number: string | null }) => order.order_number ?? order.id.slice(0, 8).toUpperCase();

function itemSummary(items: { quantity: number; products: { name: string } | null }[]): string {
  const names = items.slice(0, 2).map((i) => `${i.products?.name ?? '?'} ${i.quantity}개`).join(', ');
  return items.length > 2 ? `${names} 외 ${items.length - 2}종` : names;
}

export default function DeliveryClient({ shippedOrders, packedOrders, completedOrders }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [confirm, confirmSheet] = useConfirm();

  const [activeOrder, setActiveOrder] = useState<ShippedOrder | null>(null);
  const [scanItems, setScanItems] = useState<ScanItem[]>([]);
  const [scanMessage, setScanMessage] = useState('');
  const [scanStatus, setScanStatus] = useState<'idle' | 'success' | 'error'>('idle');

  const [assignedSerials, setAssignedSerials] = useState<AssignedSerialInfo[]>([]);

  // 물류 시리얼 선택 모드
  interface AvailableSerial { id: string; serial_number: number; unit_barcode: string; manufacturer_serial: string | null }
  const [serialPickerOpen, setSerialPickerOpen] = useState(false);
  const [serialPickerProduct, setSerialPickerProduct] = useState<{ id: string; name: string } | null>(null);
  const [availableSerialsList, setAvailableSerialsList] = useState<AvailableSerial[]>([]);
  const [loadingSerials, setLoadingSerials] = useState(false);

  // L1 admin 체크리스트
  const [checkedSerials, setCheckedSerials] = useState<Set<string>>(new Set());
  function toggleChecked(id: string) {
    setCheckedSerials((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  const barcodeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (activeOrder) barcodeRef.current?.focus();
  }, [activeOrder]);

  function enterScanMode(order: ShippedOrder) {
    setActiveOrder(order);
    setScanItems(
      order.order_items.map((item) => ({
        productName: item.products?.name ?? '-',
        barcode: item.products?.barcode ?? '',
        productId: item.product_id,
        required: item.quantity,
        scanned: 0,
      })),
    );
    setScanMessage('');
    setScanStatus('idle');
    setCheckedSerials(new Set());

    // 시리얼 배정 정보 로드
    const shipment = order.shipments?.[0];
    if (shipment && shipment.serial_level !== 'L0') {
      getShipmentSerials(shipment.id).then((data) => {
        const serials: AssignedSerialInfo[] = (data as unknown as {
          id: string; quantity: number;
          inventory_items: { serial_number: number; unit_barcode: string; manufacturer_serial: string | null } | null;
          products: { name: string } | null;
        }[]).map((s) => ({
          id: s.id,
          productName: s.products?.name ?? '-',
          productId: (s.products as unknown as { id: string } | null)?.id ?? '',
          serialNumber: s.inventory_items?.serial_number ?? null,
          unitBarcode: s.inventory_items?.unit_barcode ?? null,
          manufacturerSerial: s.inventory_items?.manufacturer_serial ?? null,
          quantity: s.quantity,
        }));
        setAssignedSerials(serials);
      }).catch(() => { /* ignore */ });
    } else {
      setAssignedSerials([]);
    }
  }

  function exitScanMode() {
    setActiveOrder(null);
    setScanItems([]);
  }

  const activeLevel = activeOrder?.shipments?.[0]?.serial_level ?? 'L0';
  // L1/L3: 물류가 시리얼 스캔/입력 → 시리얼 선택 팝업
  const isLogisticsSerial = activeLevel === 'L1' || activeLevel === 'L3';
  // L2: 어드민이 배정 → 물류는 체크리스트만
  const isAdminSerial = activeLevel === 'L2';

  function handleScan(barcode: string) {
    if (!barcode.trim()) return;
    const idx = scanItems.findIndex((i) => i.barcode === barcode.trim());

    if (idx === -1) {
      setScanStatus('error');
      setScanMessage(`이 주문에 해당하지 않는 바코드입니다: ${barcode}`);
      setTimeout(() => setScanStatus('idle'), 3000);
      if (barcodeRef.current) { barcodeRef.current.value = ''; barcodeRef.current.focus(); }
      return;
    }

    const item = scanItems[idx];

    // serial_source = logistics: 시리얼 선택 팝업
    if (isLogisticsSerial) {
      setSerialPickerProduct({ id: item.productId, name: item.productName });
      setSerialPickerOpen(true);
      setLoadingSerials(true);
      getAvailableSerials(item.productId, 50).then((data) => {
        setAvailableSerialsList(data as unknown as AvailableSerial[]);
      }).catch(() => {
        toast.error('시리얼을 불러오지 못했습니다');
      }).finally(() => {
        setLoadingSerials(false);
      });
      if (barcodeRef.current) { barcodeRef.current.value = ''; }
      return;
    }

    // 일반 모드: 수량만 증가
    const newScanned = Math.min(item.scanned + 1, item.required);
    setScanItems((prev) => prev.map((si, i) =>
      i === idx ? { ...si, scanned: newScanned } : si,
    ));

    setScanStatus('success');
    setScanMessage(
      newScanned >= item.required
        ? `${item.productName} 완료 (${newScanned}/${item.required})`
        : `${item.productName} +1 (${newScanned}/${item.required})`,
    );

    if (barcodeRef.current) { barcodeRef.current.value = ''; barcodeRef.current.focus(); }
    setTimeout(() => setScanStatus('idle'), 2000);
  }

  // 물류가 시리얼 선택
  function handleSelectSerial(serial: AvailableSerial) {
    const shipment = activeOrder?.shipments?.[0];
    if (!shipment || !serialPickerProduct) return;
    startTransition(async () => {
      const result = await logisticsAssignSerial(shipment.id, serial.id, serialPickerProduct.id);
      if (result.error) { toast.error(result.error); return; }

      toast.success(`${serial.unit_barcode} 배정`);
      setSerialPickerOpen(false);
      setSerialPickerProduct(null);

      // 스캔 수량 증가
      const idx = scanItems.findIndex((i) => i.productId === serialPickerProduct.id);
      if (idx !== -1) {
        setScanItems((prev) => prev.map((si, i) =>
          i === idx ? { ...si, scanned: Math.min(si.scanned + 1, si.required) } : si,
        ));
      }

      // 배정 시리얼 목록 새로고침
      const data = await getShipmentSerials(shipment.id);
      const serials: AssignedSerialInfo[] = (data as unknown as {
        id: string; quantity: number;
        inventory_items: { serial_number: number; unit_barcode: string; manufacturer_serial: string | null } | null;
        products: { id: string; name: string } | null;
      }[]).map((s) => ({
        id: s.id,
        productName: s.products?.name ?? '-',
        productId: s.products?.id ?? '',
        serialNumber: s.inventory_items?.serial_number ?? null,
        unitBarcode: s.inventory_items?.unit_barcode ?? null,
        manufacturerSerial: s.inventory_items?.manufacturer_serial ?? null,
        quantity: s.quantity,
      }));
      setAssignedSerials(serials);

      if (barcodeRef.current) barcodeRef.current.focus();
    });
  }

  function setScannedQty(idx: number, value: number) {
    setScanItems((prev) => prev.map((si, i) => {
      if (i !== idx) return si;
      const next = Math.max(0, Math.min(value, si.required));
      return { ...si, scanned: next };
    }));
  }

  const allComplete = isAdminSerial
    ? assignedSerials.length > 0 && checkedSerials.size === assignedSerials.length
    : scanItems.length > 0 && scanItems.every((i) => i.scanned >= i.required);

  const [selectedPacked, setSelectedPacked] = useState<Set<string>>(new Set());

  function togglePackedSelection(id: string) {
    setSelectedPacked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  function selectAllPacked() {
    if (selectedPacked.size === packedOrders.length) setSelectedPacked(new Set());
    else setSelectedPacked(new Set(packedOrders.map((o) => o.id)));
  }

  async function handleBatchComplete() {
    if (selectedPacked.size === 0) return;
    if (!await confirm({ title: `${selectedPacked.size}건을 출하 완료로 바꿀까요?`, confirmLabel: '출하 완료' })) return;
    startTransition(async () => {
      const results = await batchCompleteOrders(Array.from(selectedPacked));
      const successCount = results.filter((r) => r.success).length;
      const errorCount = results.filter((r) => r.error).length;
      if (successCount > 0) toast.success(`${successCount}건 출하 완료`);
      if (errorCount > 0) toast.error(`${errorCount}건 실패`);
      setSelectedPacked(new Set());
      router.refresh();
    });
  }

  async function handlePackComplete() {
    if (!activeOrder) return;
    const name = activeOrder.companies?.name ?? '';
    if (!await confirm({ title: `${name} 집하를 마칠까요?`, description: '완료하면 출하 대기로 넘어갑니다.', confirmLabel: '집하 완료' })) return;
    startTransition(async () => {
      const result = await packOrder(activeOrder.id);
      if (result.error) toast.error(result.error);
      else { toast.success(`${name} 집하 완료`); exitScanMode(); router.refresh(); }
    });
  }

  // ── 스캔 모드 ──
  if (activeOrder) {
    const required = scanItems.reduce((s, i) => s + i.required, 0);
    const scanned = scanItems.reduce((s, i) => s + i.scanned, 0);
    const total = isAdminSerial ? assignedSerials.length : required;
    const done = isAdminSerial ? checkedSerials.size : scanned;
    return (
      <div className="flex h-full flex-col">
        <WorkHeader
          title={activeOrder.companies?.name ?? '-'}
          meta={`${orderLabel(activeOrder)}, ${done}/${total}개 확인`}
          onBack={exitScanMode}
          progress={{ total, parts: [{ value: done, tone: 'done' }] }}
        />

        {isAdminSerial ? (
          /* ── L2 사무실 배정: 시리얼을 하나씩 확인 ── */
          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-4">
            <p className="pb-1 text-sm break-keep text-soft">사무실에서 정한 시리얼입니다. 챙긴 것을 하나씩 눌러 주세요.</p>
            {assignedSerials.length === 0 && <p className="py-16 text-center text-base text-soft">배정된 시리얼이 없습니다</p>}
            {assignedSerials.map((s) => {
              const checked = checkedSerials.has(s.id);
              return (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={checked}
                  onClick={() => toggleChecked(s.id)}
                  className={`flex w-full items-center gap-3 rounded-xl p-4 text-left transition-colors ${checked ? 'bg-emerald-900/60' : 'bg-surface active:bg-raised'}`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-base font-medium break-keep">{s.productName}</span>
                    <span className="block text-sm break-all text-soft tabular-nums">{s.unitBarcode ?? `수량 ${s.quantity}개`}</span>
                    {s.manufacturerSerial && <span className="block text-sm break-all text-soft">{s.manufacturerSerial}</span>}
                  </span>
                  <CheckMark on={checked} />
                </button>
              );
            })}
          </div>
        ) : (
          /* ── 그 외: 바코드 스캔 ── */
          <>
            <div className="flex-none space-y-3 p-4 pb-3">
              <BarcodeField inputRef={barcodeRef} onScan={handleScan} />
              <ScanResult status={scanStatus} message={scanMessage} />
            </div>

            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-4 pb-4">
              {scanItems.map((item, idx) => {
                const complete = item.scanned >= item.required;
                return (
                  <div key={idx} className={`rounded-xl p-4 transition-colors ${complete ? 'bg-emerald-900/60' : 'bg-surface'}`}>
                    <div className="flex items-start gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-base font-medium break-keep">{item.productName}</p>
                        <p className="text-sm text-soft tabular-nums">{item.barcode}</p>
                      </div>
                      {complete && <CheckCircle2 size={24} aria-label="완료" className="flex-shrink-0 text-emerald-300" />}
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-3">
                      <p className="text-base text-soft"><span className="text-xl font-semibold text-white tabular-nums">{item.required}</span>개 필요</p>
                      <QtyStepper label={`${item.productName} 챙긴 수량`} value={item.scanned} min={0} max={item.required} onChange={(value) => setScannedQty(idx, value)} />
                    </div>
                  </div>
                );
              })}

              {assignedSerials.length > 0 && (
                <section className="pt-4">
                  <h2 className="pb-1 text-sm font-medium text-soft">배정한 시리얼 {assignedSerials.length}개</h2>
                  {assignedSerials.map((s) => (
                    <div key={s.id} className="border-b border-line py-3">
                      <p className="text-base break-all tabular-nums">{s.unitBarcode ?? `수량 ${s.quantity}개`}</p>
                      <p className="text-sm break-keep text-soft">{s.productName}{s.manufacturerSerial && `, ${s.manufacturerSerial}`}</p>
                    </div>
                  ))}
                </section>
              )}
            </div>
          </>
        )}

        <div className="flex-none border-t border-line bg-deep p-4">
          <button
            type="button"
            onClick={handlePackComplete}
            disabled={!allComplete || isPending}
            className="h-14 w-full rounded-xl bg-blue-600 text-lg font-semibold transition-colors active:bg-blue-700 disabled:bg-raised disabled:text-soft"
          >
            {isPending ? '처리 중...' : allComplete || total === 0 ? '집하 완료' : `${total - done}개 더 확인해 주세요`}
          </button>
        </div>

        {/* 시리얼 고르기 (L1, L3) */}
        {serialPickerOpen && serialPickerProduct && (
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60">
            <div role="dialog" aria-modal="true" aria-label="시리얼 고르기" className="flex max-h-[75dvh] w-full max-w-2xl flex-col rounded-t-2xl bg-deep">
              <div className="flex items-center justify-between gap-2 border-b border-line py-2 pr-2 pl-4">
                <div className="min-w-0">
                  <p className="text-sm text-soft">내보낼 시리얼을 고르세요</p>
                  <p className="truncate text-lg font-semibold">{serialPickerProduct.name}</p>
                </div>
                <button type="button" onClick={() => { setSerialPickerOpen(false); barcodeRef.current?.focus(); }} className="h-12 flex-shrink-0 rounded-lg px-4 text-base text-soft active:bg-raised">닫기</button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
                {loadingSerials && <p className="py-12 text-center text-base text-soft">불러오는 중...</p>}
                {!loadingSerials && availableSerialsList.length === 0 && <p className="py-12 text-center text-base text-soft">재고에 남은 시리얼이 없습니다</p>}
                {!loadingSerials && availableSerialsList.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => handleSelectSerial(s)}
                    disabled={isPending}
                    className="block min-h-16 w-full border-b border-line py-3 text-left active:bg-raised disabled:opacity-50"
                  >
                    <span className="block text-base font-medium break-all tabular-nums">{s.unit_barcode}</span>
                    <span className="block text-sm text-soft">{s.serial_number}번{s.manufacturer_serial && `, ${s.manufacturer_serial}`}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
        {confirmSheet}
      </div>
    );
  }

  // ── 목록 UI ──
  return (
    <div className="flex min-h-full flex-col">
      <div className="mx-auto w-full max-w-2xl flex-1 space-y-8 p-4">
        <section>
          <h1 className="text-xl font-semibold">출고할 주문 <span className="text-soft tabular-nums">{shippedOrders.length}</span></h1>
          {shippedOrders.length === 0 && <p className="py-12 text-center text-base text-soft">지금 출고할 주문이 없습니다</p>}
          <div className="mt-3 space-y-2">
            {shippedOrders.map((order) => {
              const shipment = order.shipments?.[0];
              const level = LEVEL_LABEL[shipment?.serial_level ?? ''];
              return (
                <button key={order.id} type="button" onClick={() => enterScanMode(order)} className="flex w-full items-center gap-3 rounded-xl bg-surface p-4 text-left transition-colors active:bg-raised">
                  <span className="min-w-0 flex-1">
                    <span className="block text-lg font-semibold break-keep">{order.companies?.name ?? '-'}</span>
                    <span className="block text-sm text-soft tabular-nums">{orderLabel(order)}{shipment && `, ${dayjs(shipment.created_at).format('MM.DD HH:mm')} 지시`}</span>
                    <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-base">
                      {order.order_items.length}종 {order.order_items.reduce((s, i) => s + i.quantity, 0)}개
                      {level && <span className="rounded-md bg-raised px-2 py-0.5 text-sm">{level}</span>}
                    </span>
                  </span>
                  <ChevronRight size={24} className="flex-shrink-0 text-soft" />
                </button>
              );
            })}
          </div>
        </section>

        {packedOrders.length > 0 && (
          <section>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xl font-semibold">출하 대기 <span className="text-soft tabular-nums">{packedOrders.length}</span></h2>
              <button type="button" onClick={selectAllPacked} className="-mr-3 h-12 px-3 text-base font-medium text-sky-300 active:text-white">
                {selectedPacked.size === packedOrders.length ? '전체 해제' : '전체 선택'}
              </button>
            </div>
            <p className="text-sm break-keep text-soft">집하를 마친 주문입니다. 내보낸 것을 골라 출하 완료를 눌러 주세요.</p>
            <div className="mt-3 space-y-2">
              {packedOrders.map((order) => {
                const packedAt = order.shipments?.[0]?.packed_at;
                const selected = selectedPacked.has(order.id);
                return (
                  <button
                    key={order.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => togglePackedSelection(order.id)}
                    className={`flex w-full items-center gap-3 rounded-xl p-4 text-left transition-colors ${selected ? 'bg-emerald-900/60' : 'bg-surface active:bg-raised'}`}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-base font-semibold break-keep">{order.companies?.name ?? '-'}</span>
                      <span className="block text-sm break-keep text-soft">{itemSummary(order.order_items)}</span>
                      <span className="block text-sm text-soft tabular-nums">{orderLabel(order)}{packedAt && `, ${dayjs(packedAt).format('MM.DD HH:mm')} 집하`}</span>
                    </span>
                    <CheckMark on={selected} />
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {completedOrders.length > 0 && (
          <section>
            <h2 className="text-base font-medium text-soft">최근 출하 완료</h2>
            {completedOrders.map((order) => {
              const completedAt = order.shipments?.[0]?.completed_at;
              return (
                <div key={order.id} className="flex items-center gap-3 border-b border-line py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-base break-keep">{order.companies?.name ?? '-'}</p>
                    <p className="text-sm break-keep text-soft">{itemSummary(order.order_items)}</p>
                  </div>
                  <span className="flex-shrink-0 text-sm text-soft tabular-nums">{completedAt ? dayjs(completedAt).format('MM.DD HH:mm') : '완료'}</span>
                </div>
              );
            })}
          </section>
        )}
      </div>

      {selectedPacked.size > 0 && (
        <div className="sticky bottom-0 border-t border-line bg-deep p-4">
          <button type="button" onClick={handleBatchComplete} disabled={isPending} className="mx-auto block h-14 w-full max-w-2xl rounded-xl bg-blue-600 text-lg font-semibold active:bg-blue-700 disabled:opacity-60">
            {isPending ? '처리 중...' : `${selectedPacked.size}건 출하 완료`}
          </button>
        </div>
      )}
      {confirmSheet}
    </div>
  );
}

function CheckMark({ on }: { on: boolean }) {
  return (
    <span className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full border-2 ${on ? 'border-emerald-400 bg-emerald-400 text-ink' : 'border-soft/60'}`}>
      {on && <Check size={20} strokeWidth={3} />}
    </span>
  );
}
