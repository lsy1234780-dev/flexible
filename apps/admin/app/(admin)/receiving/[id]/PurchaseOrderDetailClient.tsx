'use client';

import { useState, useMemo, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Trash2, Plus, Pencil, CheckCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import {
  type PurchaseOrder,
  type PurchaseOrderItem,
  updatePurchaseOrder,
  deletePurchaseOrder,
  addPurchaseOrderItem,
  updatePurchaseOrderItem,
  removePurchaseOrderItem,
  addPayment,
  removePayment,
  finalizePurchaseOrder,
} from '@/actions/purchaseOrders';
import {
  type InboundShipmentDetail,
  changeShipmentStage,
  deleteInboundShipment,
  linkReceivingOrder,
} from '@/actions/inboundShipments';
import { getStageConfig, getShippingTypeLabel, INBOUND_STAGES } from '@/lib/inboundStages';
import { toast } from 'sonner';
import dayjs from 'dayjs';
import CreateShipmentDialog from '../components/CreateShipmentDialog';
import ApprovalPanel from '@/components/ApprovalPanel';
import ShareToChat from '@/components/ShareToChat';
import RecordThread from '@/components/RecordThread';
import { confirmDialog } from '@/lib/confirmDialog';
import { formatMoney } from '@/lib/money';
import { cn } from '@/lib/utils';
import DetailHeader from '@/components/DetailHeader';
import HeroPanel from '@/components/HeroPanel';
import InfoRows from '@/components/InfoRows';
import Panel from '@/components/Panel';
import { PAYMENT_STATUS_LABEL, PAYMENT_STATUS_VARIANT, paymentStatusOf } from '../paymentStatus';

interface Product {
  id: string;
  name: string;
  barcode: string;
}

interface Supplier {
  id: string;
  name: string;
  contact_name: string | null;
  contact_phone: string | null;
  contact_email: string | null;
  country: string | null;
}

interface Props {
  purchaseOrder: PurchaseOrder;
  shipmentDetails: InboundShipmentDetail[];
  products: Product[];
  suppliers: Supplier[];
}

const FIELD_LABEL = 'block text-[13px] text-gray-500';
const FIELD_SELECT = 'mt-1 h-11 w-full rounded-md border border-input bg-white px-3 text-sm text-gray-900 sm:h-9';

// 외화 금액 옆에 붙일 원화 환산. 원화이거나 환율이 없으면 null
function wonText(amount: number, currency: string, rate: number | null): string | null {
  if (currency === 'KRW' || !rate || rate <= 0 || amount <= 0) return null;
  return formatMoney(Math.round(amount * rate));
}

export default function PurchaseOrderDetailClient({ purchaseOrder: po, shipmentDetails, products, suppliers }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [showCreateShipment, setShowCreateShipment] = useState(false);
  const [selectedItemIds, setSelectedItemIds] = useState<Set<string>>(new Set());

  const currency = po.currency ?? 'KRW';
  const paymentStatus = paymentStatusOf(po);

  // 품목 합계
  const itemsTotal = useMemo(() => {
    return po.purchase_order_items.reduce((sum, item) => {
      return sum + (item.unit_cost ?? 0) * item.quantity;
    }, 0);
  }, [po.purchase_order_items]);

  const totalTarget = po.total_amount ?? itemsTotal;
  const totalPaid = po.purchase_order_payments.reduce((sum, p) => sum + p.amount, 0);
  const paidPercent = totalTarget > 0 ? Math.min(100, (totalPaid / totalTarget) * 100) : 0;
  const totalWon = wonText(totalTarget, currency, po.exchange_rate);

  const selectedItems = useMemo(() => {
    return po.purchase_order_items.filter((i) => selectedItemIds.has(i.id));
  }, [po.purchase_order_items, selectedItemIds]);

  function toggleItem(id: string) {
    setSelectedItemIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    if (selectedItemIds.size === po.purchase_order_items.length) {
      setSelectedItemIds(new Set());
    } else {
      setSelectedItemIds(new Set(po.purchase_order_items.map((i) => i.id)));
    }
  }

  async function handleDelete() {
    if (!await confirmDialog('이 발주 건을 삭제하시겠습니까?')) return;
    startTransition(async () => {
      const res = await deletePurchaseOrder(po.id);
      if (res.error) { toast.error(res.error); return; }
      toast.success('삭제 완료');
      router.push('/receiving');
    });
  }

  async function handleFinalize() {
    if (!await confirmDialog('이 발주를 확정하시겠습니까?')) return;
    startTransition(async () => {
      const res = await finalizePurchaseOrder(po.id);
      if (res?.error) { toast.error(res.error); return; }
      toast.success('발주가 확정되었습니다');
      router.refresh();
    });
  }

  function handleCreateShipmentFromItems() {
    if (selectedItems.length === 0) {
      toast.error('운송할 품목을 선택하세요');
      return;
    }
    setShowCreateShipment(true);
  }

  // 총 금액 자동 동기화
  function syncTotalAmount() {
    if (itemsTotal === 0) return;
    startTransition(async () => {
      const res = await updatePurchaseOrder(po.id, { total_amount: itemsTotal });
      if (res.error) toast.error(res.error);
      else { toast.success('총 금액 동기화 완료'); router.refresh(); }
    });
  }

  // 선택된 품목을 CreateShipmentDialog에 넘길 형태로 변환
  const preSelectedItems = selectedItems.map((item) => ({
    product_id: item.product_id,
    quantity: item.quantity,
    unit_cost: item.unit_cost ?? undefined,
  }));

  return (
    <div className="space-y-5">
      <DetailHeader
        backHref="/receiving"
        backLabel="발주 관리"
        title={po.title}
        badges={
          <>
            <Badge variant={po.status === 'approved' ? 'success' : 'secondary'}>
              {po.status === 'approved' ? '확정' : '초안'}
            </Badge>
            <Badge variant={PAYMENT_STATUS_VARIANT[paymentStatus]}>{PAYMENT_STATUS_LABEL[paymentStatus]}</Badge>
          </>
        }
        meta={
          <>
            {po.po_number && <span className="mr-3">{po.po_number}</span>}
            <span className="mr-3">{po.companies?.name ?? po.supplier ?? '공급처 미지정'}</span>
            {dayjs(po.created_at).format('YYYY.MM.DD')}
          </>
        }
      >
        <ShareToChat entityType="purchase_order" entityId={po.id} label={po.title} />
        <Button variant="outline" className="h-11 text-red-700 hover:text-red-800 sm:h-9" onClick={handleDelete} disabled={isPending}>
          <Trash2 size={14} /> 삭제
        </Button>
        {po.status === 'draft' && (
          <Button className="h-11 sm:h-9" onClick={handleFinalize} disabled={isPending}>
            <CheckCircle size={14} /> 발주 확정
          </Button>
        )}
      </DetailHeader>

      <HeroPanel
        label="발주 금액"
        headline={formatMoney(totalTarget, currency)}
        note={totalWon ? `원화로 약 ${totalWon}` : undefined}
      >
        {totalTarget > 0 && (
          <div className="w-full max-w-md">
            <div
              role="progressbar"
              aria-label="결제 진행률"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(paidPercent)}
              className="h-2.5 overflow-hidden rounded-full bg-white/15"
            >
              <div className="h-full rounded-full bg-sky-400" style={{ width: `${paidPercent}%` }} />
            </div>
            <p className="mt-2 flex flex-wrap justify-between gap-x-4 text-[13px] text-blue-100 tabular-nums">
              <span>{formatMoney(totalPaid, currency)} 결제함</span>
              <span>{totalPaid >= totalTarget ? '남은 금액 없음' : `${formatMoney(totalTarget - totalPaid, currency)} 남음`}</span>
            </p>
          </div>
        )}
      </HeroPanel>

      {/* 승인 워크플로우 — 초안 상태일 때만 의미 있음 */}
      {po.status === 'draft' && (
        <ApprovalPanel
          entityType="purchase_order"
          entityId={po.id}
          entityLabel={po.title}
          onChange={() => router.refresh()}
        />
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <div className="min-w-0 space-y-5">
          <ItemsSection
            po={po}
            products={products}
            currency={currency}
            itemsTotal={itemsTotal}
            selectedItemIds={selectedItemIds}
            onToggleItem={toggleItem}
            onToggleAll={toggleAll}
            onCreateShipment={handleCreateShipmentFromItems}
            onSyncTotal={syncTotalAmount}
            selectedCount={selectedItems.length}
          />

          <Panel
            title="운송"
            caption={shipmentDetails.length > 0 ? `${shipmentDetails.length}건` : undefined}
            action={
              <Button
                size="sm"
                variant="outline"
                className="h-11 sm:h-8"
                onClick={() => { setSelectedItemIds(new Set()); setShowCreateShipment(true); }}
              >
                <Plus size={14} /> 운송 추가
              </Button>
            }
          >
            {shipmentDetails.length === 0 ? (
              <p className="text-sm text-gray-500">아직 등록한 운송이 없습니다. 위에서 품목을 골라 바로 만들 수도 있습니다.</p>
            ) : (
              <ul className="divide-y divide-gray-100">
                {shipmentDetails.map((shipment) => <ShipmentRow key={shipment.id} shipment={shipment} />)}
              </ul>
            )}
          </Panel>
        </div>

        <div className="min-w-0 space-y-5">
          <PaymentSection po={po} currency={currency} itemsTotal={itemsTotal} />
          <PurchaseInfo po={po} suppliers={suppliers} />
        </div>
      </div>

      {/* 레코드 스레드 — 이 발주에 붙는 대화 + 역링크 (승인 요청도 여기 남는다) */}
      <Panel>
        <RecordThread entityType="purchase_order" entityId={po.id} entityLabel={po.title} />
      </Panel>

      {/* 운송 생성 다이얼로그 */}
      <CreateShipmentDialog
        open={showCreateShipment}
        products={products}
        purchaseOrders={[po]}
        preSelectedItems={preSelectedItems.length > 0 ? preSelectedItems : undefined}
        onClose={() => { setShowCreateShipment(false); setSelectedItemIds(new Set()); }}
        onCreated={() => router.refresh()}
      />
    </div>
  );
}

// ─── 발주 정보 ───

function PurchaseInfo({ po, suppliers }: { po: PurchaseOrder; suppliers: Supplier[] }) {
  const [isPending, startTransition] = useTransition();
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({
    po_number: po.po_number ?? '',
    supplier_id: po.supplier_id ?? '',
    currency: po.currency ?? 'KRW',
    exchange_rate: po.exchange_rate != null ? String(po.exchange_rate) : '',
    memo: po.memo ?? '',
  });

  function startEdit() {
    setForm({
      po_number: po.po_number ?? '',
      supplier_id: po.supplier_id ?? '',
      currency: po.currency ?? 'KRW',
      exchange_rate: po.exchange_rate != null ? String(po.exchange_rate) : '',
      memo: po.memo ?? '',
    });
    setEditing(true);
  }

  function handleSave() {
    startTransition(async () => {
      const selected = suppliers.find((s) => s.id === form.supplier_id);
      const update: Record<string, unknown> = {
        po_number: form.po_number || null,
        supplier_id: form.supplier_id || null,
        supplier: selected?.name ?? null,
        currency: form.currency || 'KRW',
        exchange_rate: form.exchange_rate ? parseFloat(form.exchange_rate) : null,
        memo: form.memo || null,
      };
      const res = await updatePurchaseOrder(po.id, update);
      if (res.error) toast.error(res.error);
      else { setEditing(false); router.refresh(); }
    });
  }

  const supplierName = po.companies?.name ?? po.supplier;

  if (editing) {
    return (
      <Panel title="발주 정보 수정">
        <div className="space-y-3">
          <label className={FIELD_LABEL}>
            발주번호
            <Input value={form.po_number} onChange={(e) => setForm({ ...form, po_number: e.target.value })} placeholder="PO-2026-001" className="mt-1 h-11 text-gray-900 sm:h-9" />
          </label>
          <label className={FIELD_LABEL}>
            공급처
            <select value={form.supplier_id} onChange={(e) => setForm({ ...form, supplier_id: e.target.value })} className={FIELD_SELECT}>
              <option value="">선택 안 함</option>
              {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className={FIELD_LABEL}>
              통화
              <select value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })} className={FIELD_SELECT}>
                <option value="KRW">KRW (원)</option>
                <option value="USD">USD ($)</option>
                <option value="CNY">CNY (¥)</option>
                <option value="EUR">EUR (€)</option>
                <option value="JPY">JPY (¥)</option>
              </select>
            </label>
            <label className={FIELD_LABEL}>
              환율
              <Input type="number" value={form.exchange_rate} onChange={(e) => setForm({ ...form, exchange_rate: e.target.value })} placeholder="0" className="mt-1 h-11 text-gray-900 sm:h-9" />
            </label>
          </div>
          <label className={FIELD_LABEL}>
            메모
            <textarea value={form.memo} onChange={(e) => setForm({ ...form, memo: e.target.value })} rows={3} className="mt-1 w-full resize-none rounded-md border border-input bg-white px-3 py-2 text-sm text-gray-900" />
          </label>
          <div className="flex justify-end gap-2">
            <Button variant="outline" className="h-11 sm:h-9" onClick={() => setEditing(false)}>취소</Button>
            <Button className="h-11 sm:h-9" onClick={handleSave} disabled={isPending}>저장</Button>
          </div>
        </div>
      </Panel>
    );
  }

  return (
    <Panel
      title="발주 정보"
      action={<Button variant="ghost" size="sm" className="-my-1 h-11 text-gray-600 sm:h-8" onClick={startEdit}>수정</Button>}
    >
      <InfoRows
        rows={[
          { label: '발주번호', value: po.po_number },
          { label: '공급처', value: supplierName },
          { label: '통화', value: po.currency },
          { label: '환율', value: po.exchange_rate != null ? `1 ${po.currency ?? 'KRW'} = ${formatMoney(po.exchange_rate)}` : null },
          { label: '메모', value: po.memo && <span className="whitespace-pre-wrap">{po.memo}</span> },
        ]}
      />
    </Panel>
  );
}

// ─── 품목 섹션 ───

// 좁은 화면: 체크칸 + 내용 두 줄 / 넓은 화면: 표처럼 여섯 칸
const ITEM_GRID = 'grid grid-cols-[20px_minmax(0,1fr)] items-center gap-x-3 gap-y-1 px-5 sm:grid-cols-[20px_minmax(0,1fr)_56px_100px_120px_64px]';

function ItemsSection({
  po, products, currency, itemsTotal,
  selectedItemIds, onToggleItem, onToggleAll,
  onCreateShipment, onSyncTotal, selectedCount,
}: {
  po: PurchaseOrder;
  products: Product[];
  currency: string;
  itemsTotal: number;
  selectedItemIds: Set<string>;
  onToggleItem: (id: string) => void;
  onToggleAll: () => void;
  onCreateShipment: () => void;
  onSyncTotal: () => void;
  selectedCount: number;
}) {
  const [isPending, startTransition] = useTransition();
  const router = useRouter();
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [addProductId, setAddProductId] = useState('');
  const [addQty, setAddQty] = useState(1);
  const [addUnitCost, setAddUnitCost] = useState('');
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editQty, setEditQty] = useState(0);
  const [editUnitCost, setEditUnitCost] = useState('');

  function handleAddItem() {
    if (!addProductId) return;
    startTransition(async () => {
      const res = await addPurchaseOrderItem(
        po.id,
        addProductId,
        addQty,
        addUnitCost ? parseFloat(addUnitCost) : undefined,
      );
      if (res.error) { toast.error(res.error); return; }
      setAddProductId('');
      setAddQty(1);
      setAddUnitCost('');
      setShowAddDialog(false);
      router.refresh();
    });
  }

  function startEditItem(item: PurchaseOrderItem) {
    setEditingItemId(item.id);
    setEditQty(item.quantity);
    setEditUnitCost(item.unit_cost != null ? String(item.unit_cost) : '');
  }

  function saveEditItem(itemId: string) {
    startTransition(async () => {
      const res = await updatePurchaseOrderItem(itemId, {
        quantity: editQty,
        unit_cost: editUnitCost ? parseFloat(editUnitCost) : undefined,
      });
      if (res.error) { toast.error(res.error); return; }
      setEditingItemId(null);
      router.refresh();
    });
  }

  function handleRemoveItem(itemId: string) {
    startTransition(async () => {
      const res = await removePurchaseOrderItem(itemId);
      if (res.error) { toast.error(res.error); return; }
      router.refresh();
    });
  }

  const allSelected = po.purchase_order_items.length > 0 && selectedItemIds.size === po.purchase_order_items.length;

  return (
    <>
    <Panel
      title="품목"
      caption={`${po.purchase_order_items.length}종`}
      flush
      action={
        <span className="flex flex-wrap gap-2">
          {selectedCount > 0 && (
            <Button size="sm" className="h-11 sm:h-8" onClick={onCreateShipment}>고른 {selectedCount}종으로 운송 추가</Button>
          )}
          <Button
            size="sm"
            variant="outline"
            className="h-11 sm:h-8"
            onClick={() => { setAddProductId(''); setAddQty(1); setAddUnitCost(''); setShowAddDialog(true); }}
          >
            <Plus size={14} /> 품목 추가
          </Button>
        </span>
      }
    >
      {po.purchase_order_items.length === 0 ? (
        <p className="px-5 pb-5 text-sm text-gray-500">아직 품목이 없습니다</p>
      ) : (
        <>
          <div className={cn(ITEM_GRID, 'border-y border-gray-100 py-1 text-[13px] text-gray-500 sm:py-2.5')}>
            <label className="-m-3 grid h-11 w-11 place-items-center">
              <input type="checkbox" aria-label="품목 모두 선택" checked={allSelected} onChange={onToggleAll} className="h-4 w-4 accent-primary" />
            </label>
            <span>제품</span>
            <span className="hidden text-right sm:block">수량</span>
            <span className="hidden text-right sm:block">단가</span>
            <span className="hidden text-right sm:block">소계</span>
            <span className="hidden sm:block" />
          </div>

          <ul className="divide-y divide-gray-100">
            {po.purchase_order_items.map((item) => {
              const isEditing = editingItemId === item.id;
              const name = item.products?.name ?? '이름 없는 제품';
              const subtotal = (item.unit_cost ?? 0) * item.quantity;
              const wonUnit = wonText(item.unit_cost ?? 0, currency, po.exchange_rate);
              const wonSubtotal = wonText(subtotal, currency, po.exchange_rate);
              const unitText = item.unit_cost != null ? formatMoney(item.unit_cost, currency) : '-';

              return (
                <li key={item.id} className={cn(ITEM_GRID, 'py-3 text-sm transition-colors', selectedItemIds.has(item.id) ? 'bg-blue-50' : 'hover:bg-[#f5f7fb]')}>
                  <label className="-m-3 grid h-11 w-11 place-items-center self-center">
                    <input type="checkbox" aria-label={`${name} 선택`} checked={selectedItemIds.has(item.id)} onChange={() => onToggleItem(item.id)} className="h-4 w-4 accent-primary" />
                  </label>
                  <div className="min-w-0">
                    <p className="truncate font-medium text-gray-900">{name}</p>
                    <p className="truncate text-[13px] text-gray-500">{item.products?.barcode}</p>
                  </div>

                  {isEditing ? (
                    <div className="col-start-2 flex flex-wrap items-center gap-2 sm:col-span-4 sm:col-start-auto sm:justify-end">
                      <Input type="number" min={1} aria-label="수량" value={editQty} onChange={(e) => setEditQty(parseInt(e.target.value) || 1)} className="h-11 w-20 text-right sm:h-9" />
                      <Input type="number" min={0} aria-label={`단가 (${currency})`} value={editUnitCost} onChange={(e) => setEditUnitCost(e.target.value)} placeholder="0" className="h-11 w-28 text-right sm:h-9" />
                      <Button size="sm" className="h-11 sm:h-9" onClick={() => saveEditItem(item.id)} disabled={isPending}>저장</Button>
                      <Button size="sm" variant="ghost" className="h-11 sm:h-9" onClick={() => setEditingItemId(null)}>취소</Button>
                    </div>
                  ) : (
                    <div className="col-start-2 flex items-center justify-between gap-2 tabular-nums sm:contents">
                      <span className="text-[13px] text-gray-600 sm:hidden">{item.quantity.toLocaleString()}개, {unitText}</span>
                      <span className="hidden text-right sm:block">{item.quantity.toLocaleString()}</span>
                      <span className="hidden text-right text-gray-700 sm:block">
                        {unitText}
                        {wonUnit && <span className="block text-[13px] text-gray-500">{wonUnit}</span>}
                      </span>
                      <span className="ml-auto text-right font-semibold text-gray-900">
                        {subtotal > 0 ? formatMoney(subtotal, currency) : '-'}
                        {wonSubtotal && <span className="block text-[13px] font-normal text-gray-500">{wonSubtotal}</span>}
                      </span>
                      <span className="flex justify-end">
                        <Button variant="ghost" aria-label={`${name} 수정`} className="h-11 w-9 px-0 text-gray-500 hover:text-gray-900 sm:h-8 sm:w-8" onClick={() => startEditItem(item)}>
                          <Pencil size={14} />
                        </Button>
                        <Button variant="ghost" aria-label={`${name} 삭제`} className="h-11 w-9 px-0 text-gray-500 hover:bg-red-50 hover:text-red-700 sm:h-8 sm:w-8" disabled={isPending} onClick={() => handleRemoveItem(item.id)}>
                          <Trash2 size={14} />
                        </Button>
                      </span>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>

          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-gray-100 px-5 py-4">
            <span className="text-[13px] text-gray-500">
              모두 {po.purchase_order_items.reduce((s, i) => s + i.quantity, 0).toLocaleString()}개
            </span>
            <span className="text-right">
              <span className="mr-3 text-sm text-gray-500">품목 합계</span>
              <span className="text-lg font-semibold tracking-tight text-gray-900 tabular-nums">{formatMoney(itemsTotal, currency)}</span>
            </span>
          </div>

          {po.total_amount !== itemsTotal && itemsTotal > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 bg-amber-50 px-5 py-3">
              <p className="text-[13px] text-amber-950">
                {po.total_amount == null ? '발주 금액이 아직 저장되지 않았습니다' : `저장된 발주 금액(${formatMoney(po.total_amount, currency)})과 품목 합계가 다릅니다`}
              </p>
              <Button size="sm" variant="outline" className="h-11 sm:h-8" onClick={onSyncTotal}>품목 합계로 맞추기</Button>
            </div>
          )}
        </>
      )}
    </Panel>

    {/* 품목 추가 다이얼로그 */}
    <Dialog open={showAddDialog} onOpenChange={(v) => !v && setShowAddDialog(false)}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>품목 추가</DialogTitle>
          <DialogDescription className="sr-only">품목 정보 입력</DialogDescription>
        </DialogHeader>
        <div className="space-y-3 py-2">
          <label className={FIELD_LABEL}>
            제품
            <select value={addProductId} onChange={(e) => setAddProductId(e.target.value)} className={FIELD_SELECT}>
              <option value="">제품 선택</option>
              {products.filter((p) => !po.purchase_order_items.some((i) => i.product_id === p.id)).map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className={FIELD_LABEL}>
              수량
              <Input type="number" min={1} value={addQty} onChange={(e) => setAddQty(parseInt(e.target.value) || 1)} className="mt-1 h-11 text-gray-900 sm:h-9" />
            </label>
            <label className={FIELD_LABEL}>
              단가 ({currency})
              <Input type="number" min={0} value={addUnitCost} onChange={(e) => setAddUnitCost(e.target.value)} placeholder="0" className="mt-1 h-11 text-gray-900 sm:h-9" />
            </label>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setShowAddDialog(false)}>취소</Button>
          <Button onClick={handleAddItem} disabled={!addProductId || isPending}>
            {isPending ? '추가 중...' : '추가'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    </>
  );
}

// ─── 결제 섹션 ───

function PaymentSection({ po, currency, itemsTotal }: { po: PurchaseOrder; currency: string; itemsTotal: number }) {
  const [isPending, startTransition] = useTransition();
  const router = useRouter();
  const [showDialog, setShowDialog] = useState(false);
  const [payMode, setPayMode] = useState<'full' | 'partial' | 'items'>('full');
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('');
  const [payLabel, setPayLabel] = useState('');
  const [selectedPayItemIds, setSelectedPayItemIds] = useState<Set<string>>(new Set());

  const totalPaid = po.purchase_order_payments.reduce((s, p) => s + p.amount, 0);
  const totalTarget = po.total_amount ?? itemsTotal;
  const remaining = totalTarget - totalPaid;

  // 품목 선택 시 자동 금액 계산
  const selectedItemsAmount = useMemo(() => {
    return po.purchase_order_items
      .filter((i) => selectedPayItemIds.has(i.id))
      .reduce((s, i) => s + (i.unit_cost ?? 0) * i.quantity, 0);
  }, [po.purchase_order_items, selectedPayItemIds]);

  function openDialog(mode: 'full' | 'partial' | 'items') {
    setPayMode(mode);
    setPayAmount(mode === 'full' && remaining > 0 ? String(remaining) : '');
    setPayLabel('');
    setPayMethod('');
    setSelectedPayItemIds(new Set());
    setShowDialog(true);
  }

  function togglePayItem(id: string) {
    setSelectedPayItemIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function handleAddPayment() {
    const amount = payMode === 'items' ? selectedItemsAmount : parseFloat(payAmount);
    if (!amount || amount <= 0) { toast.error('금액을 입력하세요'); return; }
    startTransition(async () => {
      const itemNames = payMode === 'items'
        ? po.purchase_order_items
            .filter((i) => selectedPayItemIds.has(i.id))
            .map((i) => i.products?.name ?? '?')
            .join(', ')
        : undefined;
      const res = await addPayment(po.id, {
        amount,
        paid_at: new Date().toISOString(),
        method: payMethod || undefined,
        label: payLabel || (itemNames ? `품목: ${itemNames}` : undefined),
      });
      if (res.error) { toast.error(res.error); return; }
      toast.success('결제 기록 추가');
      setShowDialog(false);
      router.refresh();
    });
  }

  async function handleRemovePayment(paymentId: string) {
    if (!await confirmDialog('결제 기록을 삭제하시겠습니까?')) return;
    startTransition(async () => {
      const res = await removePayment(paymentId, po.id);
      if (res.error) { toast.error(res.error); return; }
      router.refresh();
    });
  }

  return (
    <>
      <Panel title="결제" caption={po.purchase_order_payments.length > 0 ? `${po.purchase_order_payments.length}번 냈음` : undefined}>
        {po.purchase_order_payments.length === 0 ? (
          <p className="text-sm text-gray-500">아직 결제한 기록이 없습니다</p>
        ) : (
          <ul className="-my-1 divide-y divide-gray-100">
            {po.purchase_order_payments.map((payment) => (
              <li key={payment.id} className="flex items-center gap-2 py-2">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-gray-900 tabular-nums">{formatMoney(payment.amount, currency)}</p>
                  <p className="text-[13px] break-words text-gray-500">
                    {[dayjs(payment.paid_at).format('YYYY.MM.DD'), payment.label, payment.method].filter(Boolean).join(', ')}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  aria-label={`${formatMoney(payment.amount, currency)} 결제 기록 삭제`}
                  className="h-11 w-11 px-0 text-gray-500 hover:bg-red-50 hover:text-red-700 sm:h-8 sm:w-8"
                  disabled={isPending}
                  onClick={() => handleRemovePayment(payment.id)}
                >
                  <Trash2 size={14} />
                </Button>
              </li>
            ))}
          </ul>
        )}

        {remaining > 0 ? (
          <div className="mt-4 flex flex-col gap-2">
            <Button className="h-11 sm:h-9" onClick={() => openDialog('full')}>남은 {formatMoney(remaining, currency)} 결제</Button>
            <Button variant="outline" className="h-11 sm:h-9" onClick={() => openDialog('partial')}>일부만 결제</Button>
          </div>
        ) : totalTarget > 0 ? (
          <p className="mt-4 text-sm font-medium text-emerald-700">모두 결제했습니다</p>
        ) : (
          <Button variant="outline" className="mt-4 h-11 w-full sm:h-9" onClick={() => openDialog('partial')}>
            <Plus size={14} /> 결제 추가
          </Button>
        )}
      </Panel>

      {/* 결제 다이얼로그 */}
      <Dialog open={showDialog} onOpenChange={(v) => !v && setShowDialog(false)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {payMode === 'full' ? '남은 금액 결제' : '일부만 결제'}
            </DialogTitle>
            <DialogDescription className="sr-only">결제 정보 입력</DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {/* 모드 선택 탭 */}
            {payMode !== 'full' && (
              <Segmented
                label="결제 금액 정하는 방법"
                value={payMode}
                onChange={setPayMode}
                options={[['partial', '금액 입력'], ['items', '품목 선택']]}
              />
            )}

            {/* 품목 선택 모드 */}
            {payMode === 'items' && po.purchase_order_items.length > 0 && (
              <div className="space-y-1 max-h-48 overflow-y-auto">
                {po.purchase_order_items.map((item) => {
                  const subtotal = (item.unit_cost ?? 0) * item.quantity;
                  return (
                    <label key={item.id} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-2 text-sm hover:bg-[#f5f7fb]">
                      <input
                        type="checkbox"
                        checked={selectedPayItemIds.has(item.id)}
                        onChange={() => togglePayItem(item.id)}
                        className="h-4 w-4 accent-primary"
                      />
                      <span className="flex-1 truncate">{item.products?.name ?? '?'}</span>
                      <span className="text-[13px] text-gray-500">{item.quantity}개</span>
                      <span className="font-medium tabular-nums">
                        {subtotal > 0 ? formatMoney(subtotal, currency) : '-'}
                      </span>
                    </label>
                  );
                })}
                {selectedPayItemIds.size > 0 && (
                  <div className="flex items-center justify-between pt-2 border-t text-sm font-semibold">
                    <span>합계</span>
                    <span className="tabular-nums">{formatMoney(selectedItemsAmount, currency)}</span>
                  </div>
                )}
              </div>
            )}

            {/* 금액 입력 (full / partial 모드) */}
            {payMode !== 'items' && (
              <label className={FIELD_LABEL}>
                결제 금액 ({currency})
                <Input type="number" placeholder="금액" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} className="mt-1 h-11 text-gray-900 sm:h-9" />
              </label>
            )}

            <div className="grid grid-cols-2 gap-3">
              <label className={FIELD_LABEL}>
                결제 방식
                <Input placeholder="T/T, L/C 등" value={payMethod} onChange={(e) => setPayMethod(e.target.value)} className="mt-1 h-11 text-gray-900 sm:h-9" />
              </label>
              <label className={FIELD_LABEL}>
                이름표
                <Input placeholder="계약금, 잔금 등" value={payLabel} onChange={(e) => setPayLabel(e.target.value)} className="mt-1 h-11 text-gray-900 sm:h-9" />
              </label>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDialog(false)}>취소</Button>
            <Button
              onClick={handleAddPayment}
              disabled={isPending || (payMode === 'items' ? selectedItemsAmount <= 0 : !payAmount || parseFloat(payAmount) <= 0)}
            >
              {isPending ? '처리 중...' : payMode === 'items' ? `${formatMoney(selectedItemsAmount, currency)} 결제` : '결제 기록 추가'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

// ─── 운송 행 ───

function ShipmentRow({ shipment }: { shipment: InboundShipmentDetail }) {
  const [isPending, startTransition] = useTransition();
  const router = useRouter();
  const [newStage, setNewStage] = useState('');

  const stageConfig = getStageConfig(shipment.stage);
  const items = shipment.inbound_shipment_items ?? [];

  function handleStageChange() {
    if (!newStage) return;
    startTransition(async () => {
      const res = await changeShipmentStage(shipment.id, newStage);
      if (res.error) { toast.error(res.error); return; }
      toast.success('운송 단계를 바꿨습니다');
      setNewStage('');
      router.refresh();
    });
  }

  function handleLinkReceiving() {
    startTransition(async () => {
      const res = await linkReceivingOrder(shipment.id);
      if (res.error) { toast.error(res.error); return; }
      toast.success('입고지시서 생성 완료');
      router.refresh();
    });
  }

  async function handleDeleteShipment() {
    if (!await confirmDialog('이 운송 건을 삭제하시겠습니까?')) return;
    startTransition(async () => {
      const res = await deleteInboundShipment(shipment.id);
      if (res.error) { toast.error(res.error); return; }
      toast.success('삭제 완료');
      router.refresh();
    });
  }

  return (
    <li className="py-4 first:pt-0 last:pb-0">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-medium text-gray-900">{shipment.title}</span>
            <Badge className={stageConfig.color}>{stageConfig.label}</Badge>
          </p>
          <p className="mt-0.5 text-[13px] text-gray-500">
            {[
              shipment.shipping_type && getShippingTypeLabel(shipment.shipping_type),
              shipment.bl_number && `B/L ${shipment.bl_number}`,
              shipment.estimated_arrival && `${dayjs(shipment.estimated_arrival).format('M월 D일')} 도착 예정`,
            ].filter(Boolean).join(', ')}
          </p>
        </div>
        <Button
          variant="ghost"
          aria-label={`${shipment.title} 삭제`}
          className="h-11 w-11 shrink-0 px-0 text-gray-500 hover:bg-red-50 hover:text-red-700 sm:h-8 sm:w-8"
          onClick={handleDeleteShipment}
          disabled={isPending}
        >
          <Trash2 size={14} />
        </Button>
      </div>

      {items.length > 0 && (
        <p className="mt-1.5 text-sm text-gray-700">
          {items.map((item) => `${item.products?.name ?? '이름 없는 제품'} ${item.quantity.toLocaleString()}개`).join(', ')}
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {shipment.receiving_order_id ? (
          <Button asChild size="sm" variant="outline" className="h-11 sm:h-8">
            <Link href={`/receiving-orders/${shipment.receiving_order_id}`}>입고지시서 보기</Link>
          </Button>
        ) : (
          <Button size="sm" variant="outline" className="h-11 sm:h-8" onClick={handleLinkReceiving} disabled={isPending || items.length === 0}>
            입고지시서 만들기
          </Button>
        )}
        <select
          aria-label={`${shipment.title} 운송 단계 바꾸기`}
          value={newStage}
          onChange={(e) => setNewStage(e.target.value)}
          className="h-11 rounded-md border border-input bg-white px-2.5 text-sm text-gray-700 sm:h-8 sm:text-[13px]"
        >
          <option value="">단계 바꾸기</option>
          {INBOUND_STAGES.filter((s) => s.key !== shipment.stage).map((s) => (
            <option key={s.key} value={s.key}>{s.label}</option>
          ))}
        </select>
        {newStage && <Button size="sm" className="h-11 sm:h-8" onClick={handleStageChange} disabled={isPending}>변경</Button>}
      </div>
    </li>
  );
}
