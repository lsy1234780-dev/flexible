'use client';

import { useState, useRef, useEffect, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { ChevronRight, ScanBarcode } from 'lucide-react';
import {
  receiveItemByBarcode, completeReceiving, cancelReceiving,
  receiveToStaging, createTempProductAndReceive,
} from '@/actions/receiving';
import dayjs from 'dayjs';
import BarcodeField from '@/components/BarcodeField';
import Progress from '@/components/Progress';
import QtyStepper from '@/components/QtyStepper';
import ScanResult from '@/components/ScanResult';
import WorkHeader from '@/components/WorkHeader';
import { useConfirm } from '@/components/useConfirm';

// ── 타입 ──

interface ReceivingItem {
  id: string;
  product_id: string;
  expected_quantity: number;
  received_quantity: number;
  products: { name: string; barcode: string } | null;
}

interface ReceivingOrder {
  id: string;
  title: string | null;
  status: string;
  memo: string | null;
  created_at: string;
  completed_at: string | null;
  receiving_items: ReceivingItem[];
}

interface AggregatedItem {
  product_id: string;
  productName: string;
  barcode: string;
  totalExpected: number;
  totalReceived: number;
  staged: number;
  remaining: number;
}

interface StagingItem {
  id: string;
  product_id: string;
  quantity: number;
  scanned_barcode: string;
  memo: string | null;
  created_at: string;
  products: { name: string; barcode: string; is_temporary: boolean } | null;
}

interface Props {
  orders: ReceivingOrder[];
  pendingItems: AggregatedItem[];
  history: ReceivingOrder[];
  stagingItems: StagingItem[];
}

// ── 스캔 모드 로컬 상태 ──

interface ScanItem {
  productName: string;
  barcode: string;
  expected: number;
  received: number;
}

type ViewMode = 'orders' | 'items';

const orderTitle = (order: ReceivingOrder) => order.title ?? `${dayjs(order.created_at).format('MM.DD')} 입고`;

export default function ReceivingClient({ orders, pendingItems, history, stagingItems }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [confirm, confirmSheet] = useConfirm();

  const [viewMode, setViewMode] = useState<ViewMode>('orders');
  const [activeOrder, setActiveOrder] = useState<ReceivingOrder | null>(null);
  const [scanItems, setScanItems] = useState<ScanItem[]>([]);
  const [scanMessage, setScanMessage] = useState('');
  const [scanStatus, setScanStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [quantityInput, setQuantityInput] = useState(1);

  // 스테이징 스캔 모드
  const [stagingScanMode, setStagingScanMode] = useState(false);
  const [stagingLog, setStagingLog] = useState<{ name: string; qty: number; isTemp: boolean; autoMatched?: boolean }[]>([]);
  const [tempPrompt, setTempPrompt] = useState<{ barcode: string; qty: number } | null>(null);

  const barcodeRef = useRef<HTMLInputElement>(null);
  const stagingBarcodeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (activeOrder) barcodeRef.current?.focus();
    if (stagingScanMode) stagingBarcodeRef.current?.focus();
  }, [activeOrder, stagingScanMode]);

  // ── 스캔 모드 진입 ──
  function enterScanMode(order: ReceivingOrder) {
    setActiveOrder(order);
    setScanItems(
      order.receiving_items.map((item) => ({
        productName: item.products?.name ?? '-',
        barcode: item.products?.barcode ?? '',
        expected: item.expected_quantity,
        received: item.received_quantity,
      })),
    );
    setScanMessage('');
    setScanStatus('idle');
  }

  function exitScanMode() {
    setActiveOrder(null);
    setScanItems([]);
    router.refresh();
  }

  // ── 바코드 스캔 ──
  function handleScan(barcode: string) {
    if (!barcode.trim() || !activeOrder) return;
    const qty = quantityInput;

    startTransition(async () => {
      const result = await receiveItemByBarcode(activeOrder.id, barcode.trim(), qty);

      if (result.error) {
        setScanStatus('error');
        setScanMessage(result.error);
        setTimeout(() => setScanStatus('idle'), 3000);
      } else {
        setScanStatus('success');
        setScanMessage(result.message ?? '스캔 완료');

        // 로컬 카운트 업데이트 (초과입고 허용)
        setScanItems((prev) => prev.map((si) => {
          if (si.barcode === barcode.trim()) {
            return { ...si, received: si.received + qty };
          }
          return si;
        }));

        setTimeout(() => setScanStatus('idle'), 2000);
        setQuantityInput(1);
      }

      if (barcodeRef.current) {
        barcodeRef.current.value = '';
        barcodeRef.current.focus();
      }
    });
  }

  // ── 입고완료 ──
  async function handleComplete() {
    if (!activeOrder) return;
    const totalExp = scanItems.reduce((s, i) => s + i.expected, 0);
    const totalRec = scanItems.reduce((s, i) => s + i.received, 0);
    const ok = await confirm(allComplete
      ? { title: '입고를 마칠까요?', description: '완료하면 사무실에서 최종 확인합니다.', confirmLabel: '입고 완료' }
      : { title: '아직 다 들어오지 않았습니다', description: `${totalExp}개 중 ${totalRec}개만 스캔했습니다. 이대로 끝낼까요?`, confirmLabel: '이대로 끝내기' });
    if (!ok) return;
    startTransition(async () => {
      const result = await completeReceiving(activeOrder.id);
      if (result.error) toast.error(result.error);
      else {
        toast.success(`${result.totalReceived}/${result.totalExpected}개 입고를 마쳤습니다. 사무실 확인을 기다립니다.`);
        exitScanMode();
      }
    });
  }

  // ── 취소 ──
  async function handleCancel(orderId: string) {
    if (!await confirm({ title: '이 입고 지시서를 취소할까요?', confirmLabel: '입고 취소', danger: true })) return;
    startTransition(async () => {
      const result = await cancelReceiving(orderId);
      if (result.error) toast.error(result.error);
      else {
        toast.success('입고 취소 완료');
        if (activeOrder?.id === orderId) exitScanMode();
        router.refresh();
      }
    });
  }

  const allComplete = scanItems.length > 0 && scanItems.every((i) => i.received >= i.expected);
  const hasAnyReceived = scanItems.some((i) => i.received > 0);

  // ── 스테이징 스캔 ──
  function handleStagingScan(barcode: string) {
    if (!barcode.trim()) return;
    const qty = quantityInput;

    startTransition(async () => {
      const result = await receiveToStaging(barcode.trim(), qty);

      if (result.needTempProduct) {
        // 임시상품 생성 프롬프트
        setTempPrompt({ barcode: barcode.trim(), qty });
        setScanStatus('error');
        setScanMessage(result.error ?? '');
        if (stagingBarcodeRef.current) {
          stagingBarcodeRef.current.value = '';
        }
        return;
      }

      if (result.error) {
        setScanStatus('error');
        setScanMessage(result.error);
        setTimeout(() => setScanStatus('idle'), 3000);
      } else {
        setScanStatus('success');
        const isAutoMatch = result.autoMatched === true;
        setScanMessage(result.message ?? '입고했습니다');
        setStagingLog((prev) => [{
          name: result.message ?? barcode,
          qty,
          isTemp: false,
          autoMatched: isAutoMatch,
        }, ...prev]);
        setTimeout(() => setScanStatus('idle'), 2000);
        setQuantityInput(1);
      }

      if (stagingBarcodeRef.current) {
        stagingBarcodeRef.current.value = '';
        stagingBarcodeRef.current.focus();
      }
    });
  }

  function handleTempProductConfirm() {
    if (!tempPrompt) return;
    startTransition(async () => {
      const result = await createTempProductAndReceive(tempPrompt.barcode, tempPrompt.qty);
      setTempPrompt(null);

      if (result.error) {
        setScanStatus('error');
        setScanMessage(result.error);
        setTimeout(() => setScanStatus('idle'), 3000);
      } else {
        setScanStatus('success');
        setScanMessage(result.message ?? '임시상품 입고');
        setStagingLog((prev) => [{ name: result.message ?? tempPrompt.barcode, qty: tempPrompt.qty, isTemp: true }, ...prev]);
        setTimeout(() => setScanStatus('idle'), 2000);
        setQuantityInput(1);
      }

      if (stagingBarcodeRef.current) {
        stagingBarcodeRef.current.value = '';
        stagingBarcodeRef.current.focus();
      }
    });
  }

  function exitStagingScan() {
    setStagingScanMode(false);
    setStagingLog([]);
    setScanMessage('');
    setScanStatus('idle');
    setTempPrompt(null);
    router.refresh();
  }

  // ═══════════════════════════════════
  // 지시서를 보며 스캔
  // ═══════════════════════════════════
  if (activeOrder) {
    const totalExpected = scanItems.reduce((s, i) => s + i.expected, 0);
    const totalReceived = scanItems.reduce((s, i) => s + i.received, 0);

    return (
      <div className="flex h-full min-h-0 flex-col">
        <WorkHeader
          title={orderTitle(activeOrder)}
          meta={`${totalReceived}/${totalExpected}개 입고`}
          onBack={exitScanMode}
          progress={{ total: totalExpected, parts: [{ value: totalReceived, tone: 'done' }] }}
          action={(
            <button type="button" onClick={() => handleCancel(activeOrder.id)} disabled={isPending} className="-mr-2 h-12 flex-shrink-0 px-3 text-base font-medium text-red-300 active:text-red-200 disabled:opacity-50">
              입고 취소
            </button>
          )}
        />

        <div className="flex-none space-y-3 p-4 pb-3">
          <BarcodeField inputRef={barcodeRef} onScan={handleScan} />
          <ScanQty value={quantityInput} onChange={setQuantityInput} />
          <ScanResult status={scanStatus} message={scanMessage} />
        </div>

        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-4 pb-4">
          {scanItems.map((item, idx) => {
            const done = item.received >= item.expected;
            const extra = item.received - item.expected;
            return (
              <div key={idx} className={`flex items-center gap-3 rounded-xl p-4 transition-colors ${extra > 0 ? 'bg-amber-900/60' : done ? 'bg-emerald-900/60' : 'bg-surface'}`}>
                <div className="min-w-0 flex-1">
                  <p className="text-base font-medium break-keep">{item.productName}</p>
                  <p className="text-sm text-soft tabular-nums">{item.barcode}</p>
                </div>
                <div className="flex-shrink-0 text-right">
                  <p className="text-xl font-semibold tabular-nums">{item.received}<span className="text-base font-normal text-soft">/{item.expected}</span></p>
                  <p className={`text-sm font-medium ${extra > 0 ? 'text-amber-300' : done ? 'text-emerald-300' : 'text-soft'}`}>
                    {extra > 0 ? `${extra}개 초과` : done ? '완료' : `${-extra}개 남음`}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex-none border-t border-line bg-deep p-4">
          <button
            type="button"
            onClick={handleComplete}
            disabled={!hasAnyReceived || isPending}
            className={`h-14 w-full rounded-xl text-lg font-semibold transition-colors disabled:bg-raised disabled:text-soft ${allComplete ? 'bg-blue-600 active:bg-blue-700' : 'bg-amber-700 active:bg-amber-800'}`}
          >
            {isPending ? '처리 중...' : allComplete ? '입고 완료' : hasAnyReceived ? '일부만 입고하고 끝내기' : '먼저 바코드를 스캔해 주세요'}
          </button>
        </div>
        {confirmSheet}
      </div>
    );
  }

  // ═══════════════════════════════════
  // 지시서 없이 스캔
  // ═══════════════════════════════════
  if (stagingScanMode) {
    return (
      <div className="flex h-full min-h-0 flex-col">
        <WorkHeader title="지시서 없이 입고" meta="스캔해 두면 사무실에서 지시서와 맞춥니다" onBack={exitStagingScan} />

        <div className="flex-none space-y-3 p-4 pb-3">
          <BarcodeField inputRef={stagingBarcodeRef} onScan={handleStagingScan} />
          <ScanQty value={quantityInput} onChange={setQuantityInput} />

          {tempPrompt ? (
            <div role="alert" className="rounded-xl bg-amber-900/70 p-4">
              <p className="text-base font-semibold">등록되지 않은 바코드입니다</p>
              <p className="text-sm break-all text-amber-100 tabular-nums">{tempPrompt.barcode}</p>
              <p className="mt-1 text-sm break-keep text-amber-100">임시 상품으로 만들어 {tempPrompt.qty}개를 입고할까요?</p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => { setTempPrompt(null); setScanStatus('idle'); stagingBarcodeRef.current?.focus(); }}
                  className="h-12 rounded-lg bg-black/30 text-base font-medium active:bg-black/50"
                >
                  취소
                </button>
                <button type="button" onClick={handleTempProductConfirm} disabled={isPending} className="h-12 rounded-lg bg-white text-base font-semibold text-ink active:bg-amber-100 disabled:opacity-60">
                  {isPending ? '처리 중...' : '임시 상품 입고'}
                </button>
              </div>
            </div>
          ) : <ScanResult status={scanStatus} message={scanMessage} />}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
          <h2 className="pb-1 text-sm font-medium text-soft">방금 스캔한 것 {stagingLog.length}건</h2>
          {stagingLog.length === 0 && <p className="py-12 text-center text-base text-soft">스캔하면 여기에 쌓입니다</p>}
          {stagingLog.map((log, idx) => (
            <div key={idx} className="flex items-center gap-3 border-b border-line py-3">
              <div className="min-w-0 flex-1">
                <p className="text-base break-keep">{log.name}</p>
                <p className={`text-sm ${log.autoMatched ? 'text-emerald-300' : 'text-amber-300'}`}>
                  {log.autoMatched ? '지시서에 자동으로 맞춤' : log.isTemp ? '임시 상품, 사무실 확인 필요' : '사무실 확인 대기'}
                </p>
              </div>
            </div>
          ))}
        </div>

        {stagingItems.length > 0 && (
          <p className="flex-none border-t border-line bg-deep px-4 py-3 text-sm text-soft">사무실 확인을 기다리는 입고 {stagingItems.length}건</p>
        )}
      </div>
    );
  }

  // ═══════════════════════════════════
  // 목록 — 지시서별 / 제품별
  // ═══════════════════════════════════
  return (
    <div className="mx-auto max-w-2xl space-y-5 p-4">
      <h1 className="text-xl font-semibold">입고</h1>

      <div role="group" aria-label="보는 방법" className="grid grid-cols-2 gap-1 rounded-xl bg-deep p-1">
        {([['orders', `지시서별 ${orders.length}`], ['items', `제품별 ${pendingItems.length}`]] as const).map(([mode, label]) => (
          <button
            key={mode}
            type="button"
            aria-pressed={viewMode === mode}
            onClick={() => setViewMode(mode)}
            className={`h-12 rounded-lg text-base font-semibold tabular-nums transition-colors ${viewMode === mode ? 'bg-raised text-white' : 'text-soft active:text-white'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {viewMode === 'orders' && (
        <div className="space-y-2">
          {orders.length === 0 && <p className="py-12 text-center text-base text-soft">대기 중인 입고 지시서가 없습니다</p>}
          {orders.map((order) => {
            const totalExpected = order.receiving_items.reduce((s, i) => s + i.expected_quantity, 0);
            const totalReceived = order.receiving_items.reduce((s, i) => s + i.received_quantity, 0);
            return (
              <button key={order.id} type="button" onClick={() => enterScanMode(order)} className="block w-full rounded-xl bg-surface p-4 text-left transition-colors active:bg-raised">
                <span className="flex items-center gap-3">
                  <span className="min-w-0 flex-1">
                    <span className="block text-lg font-semibold break-keep">{orderTitle(order)}</span>
                    <span className="block text-sm text-soft tabular-nums">
                      {order.receiving_items.length}종 {totalExpected}개, {dayjs(order.created_at).format('MM.DD HH:mm')} 등록
                    </span>
                  </span>
                  {order.status === 'in_progress' && <span className="flex-shrink-0 rounded-md bg-blue-600 px-2 py-0.5 text-sm font-medium">진행 중</span>}
                  <ChevronRight size={24} className="flex-shrink-0 text-soft" />
                </span>
                {totalReceived > 0 && (
                  <span className="mt-3 block">
                    <Progress total={totalExpected} parts={[{ value: totalReceived, tone: 'done' }]} />
                    <span className="mt-1.5 block text-sm text-soft tabular-nums">{totalReceived}/{totalExpected}개 입고</span>
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {viewMode === 'items' && (
        <div className="space-y-3">
          <button type="button" onClick={() => setStagingScanMode(true)} className="flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 text-lg font-semibold active:bg-blue-700">
            <ScanBarcode size={22} />
            지시서 없이 스캔하기
          </button>

          {stagingItems.length > 0 && (
            <p className="rounded-xl bg-amber-900/60 px-4 py-3 text-base break-keep text-amber-100">사무실 확인을 기다리는 입고가 {stagingItems.length}건 있습니다.</p>
          )}
          {pendingItems.length === 0 && stagingItems.length === 0 && <p className="py-12 text-center text-base text-soft">들어올 물건이 없습니다</p>}

          {pendingItems.length > 0 && <p className="text-sm text-soft">모든 지시서를 합친 수량입니다</p>}
          {pendingItems.map((item) => {
            const onlyStaging = item.totalExpected === 0;
            return (
              <div key={item.product_id} className="rounded-xl bg-surface p-4">
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-base font-medium break-keep">{item.productName}</p>
                    <p className="text-sm text-soft tabular-nums">{item.barcode}</p>
                  </div>
                  <p className="flex-shrink-0 text-xl font-semibold tabular-nums">
                    {onlyStaging ? `${item.staged}개` : <>{item.totalReceived + item.staged}<span className="text-base font-normal text-soft">/{item.totalExpected}</span></>}
                  </p>
                </div>
                {!onlyStaging && (
                  <div className="mt-3">
                    <Progress total={item.totalExpected} parts={[{ value: item.totalReceived, tone: 'done' }, { value: item.staged, tone: 'wait' }]} />
                  </div>
                )}
                {item.staged > 0 && <p className="mt-1.5 text-sm text-amber-300">{onlyStaging ? '지시서 없음, 사무실 확인 대기' : `${item.staged}개는 사무실 확인 대기`}</p>}
              </div>
            );
          })}
        </div>
      )}

      {history.length > 0 && (
        <section className="pt-3">
          <h2 className="text-base font-medium text-soft">최근 입고</h2>
          {history.map((order) => {
            const cancelled = order.status === 'cancelled';
            return (
              <div key={order.id} className="flex items-center gap-3 border-b border-line py-3">
                <div className="min-w-0 flex-1">
                  <p className={`text-base break-keep ${cancelled ? 'text-soft line-through' : ''}`}>{orderTitle(order)}</p>
                  <p className="text-sm text-soft tabular-nums">{dayjs(order.completed_at ?? order.created_at).format('MM.DD HH:mm')}</p>
                </div>
                <div className="flex-shrink-0 text-right">
                  <p className="text-base tabular-nums">{order.receiving_items.reduce((s, i) => s + i.received_quantity, 0)}개</p>
                  <p className={`text-sm ${cancelled ? 'text-red-300' : order.status === 'completed' ? 'text-emerald-300' : 'text-amber-300'}`}>
                    {cancelled ? '취소됨' : order.status === 'completed' ? '완료' : '사무실 확인 대기'}
                  </p>
                </div>
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
}

/** 한 번 스캔할 때 몇 개로 셀지 */
function ScanQty({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-base break-keep text-soft">한 번에 셀 수량</span>
      <QtyStepper label="한 번에 셀 수량" value={value} min={1} onChange={onChange} />
    </div>
  );
}
