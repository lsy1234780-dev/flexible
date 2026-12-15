'use client';

import { useState, useTransition, useEffect, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { toast } from 'sonner';
import {
  FileDown, CheckCircle, Truck, PackageCheck, Send, Mail, MailCheck, Plus,
  Loader2, Check, ChevronDown, ChevronUp, RefreshCw,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import ShareToChat from '@/components/ShareToChat';
import RecordThread from '@/components/RecordThread';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Segmented } from '@/components/ui/segmented';
import { TabBar } from '@/components/ui/tab-bar';
import { DataTable } from '@/components/ui/data-table';
import { type ColumnDef } from '@tanstack/react-table';
import { confirmOrder, shipOrder, completeOrder, cancelOrder, updateOrderItems, sendShipmentNotification } from '@/actions/orders';
import ApprovalPanel from '@/components/ApprovalPanel';
import { createQuotationFromOrder, sendQuotationEmail } from '@/actions/quotations';
import {
  getShipmentDetail, getAvailableSerials, autoAssignSerials,
  assignSerials, assignQuantityOnly, unassignSerial,
  getShipmentSerials, updateSerialLevel,
  getShipmentSerialCount, assignSerialsByText,
  matchSerialsAcrossProducts,
} from '@/actions/shipments';
import dayjs from 'dayjs';
import { confirmDialog } from '@/lib/confirmDialog';
import { formatMoney } from '@/lib/money';
import { cn } from '@/lib/utils';
import AmountRows from '@/components/AmountRows';
import DetailHeader from '@/components/DetailHeader';
import EmptyState from '@/components/EmptyState';
import HeroPanel from '@/components/HeroPanel';
import InfoRows from '@/components/InfoRows';
import Panel from '@/components/Panel';
import SearchInput from '@/components/SearchInput';
import StepTrack from '@/components/StepTrack';
import UnsavedBar from '@/components/UnsavedBar';
import { QUOTATION_STATUS_LABEL, QUOTATION_STATUS_VARIANT, type QuotationStatus } from '../../quotations/quotationStatus';
import { ORDER_STATUS_LABEL, ORDER_STATUS_VARIANT } from '../orderStatus';

// ── 타입 ──

type OrderStatus = 'pending' | 'confirmed' | 'shipped' | 'packed' | 'completed' | 'cancelled';
type TabId = 'order' | 'shipment';
type SerialLevel = 'L0' | 'L1' | 'L2' | 'L3';

interface OrderItem {
  id: string;
  product_id: string;
  quantity: number;
  unit_price: number;
  products: { name: string; barcode: string } | null;
}

interface QuotationItem {
  product_id: string | null;
  label: string | null;
  quantity: number;
  unit_price: number;
  is_taxable: boolean;
}

interface Quotation {
  id: string;
  number: string;
  status: QuotationStatus;
  issued_at: string;
  quotation_items: QuotationItem[];
}

interface Order {
  id: string;
  order_number: string | null;
  status: OrderStatus;
  notes: string | null;
  created_at: string;
  confirmed_at: string | null;
  confirmed_by: string | null;
  companies: {
    id: string;
    name: string;
    contact_name: string | null;
    contact_phone: string | null;
    contact_email: string | null;
    contact_position: string | null;
  } | null;
  order_items: OrderItem[];
  quotations: Quotation[] | null;
  shipments: { id: string; notified_at: string | null; serial_level: string; serial_source: string | null }[] | null;
}

interface Props { order: Order; }

interface EditableItem {
  id: string;
  product_id: string;
  product_name: string;
  barcode: string;
  quantity: string;
  unit_price: string;
}

// 진행 단계 순서. 출고지시부터는 '출고와 시리얼' 탭을 먼저 연다
const STEPS: OrderStatus[] = ['pending', 'confirmed', 'shipped', 'packed', 'completed'];
const STEP_LABELS = STEPS.map((status) => ORDER_STATUS_LABEL[status]);

const SERIAL_LEVELS: [SerialLevel, string][] = [
  ['L0', 'L0 시리얼 추적 안 함'],
  ['L1', 'L1 출고 후 매칭'],
  ['L2', 'L2 출고 목록 지정'],
  ['L3', 'L3 물류팀이 개별 입력'],
];

// ── 시리얼 관련 타입 ──
interface ShipProduct {
  id: string;
  name: string;
  barcode: string;
  serial_mode: string;
  base_stock: number;
}

interface ShipOrderItem {
  id: string;
  product_id: string;
  quantity: number;
  unit_price: number;
  products: ShipProduct | null;
}

interface AssignedSerial {
  id: string;
  quantity: number;
  assigned_by: string | null;
  created_at: string;
  inventory_items: {
    id: string;
    serial_number: number;
    unit_barcode: string;
    manufacturer_serial: string | null;
  } | null;
  products: { id: string; name: string; barcode: string; serial_mode: string } | null;
}

interface AvailableSerial {
  id: string;
  serial_number: number;
  unit_barcode: string;
  manufacturer_serial: string | null;
  status: string;
  product_lots: { lot_number: string; manufactured_at: string; received_at: string } | null;
}

// ── 시리얼 선택 테이블 통합 행 타입 ──
interface SerialRow {
  id: string;
  originalId: string;
  inventoryItemId: string | null;
  kind: 'assigned' | 'available';
  serial_number: number | null;
  unit_barcode: string | null;
  manufacturer_serial: string | null;
  lot_number: string | null;
  assigned_by: string | null;
  quantity: number;
}

// ── 메인 컴포넌트 ──

export default function OrderDetailClient({ order }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const editable = order.status === 'pending';
  const shipment = Array.isArray(order.shipments) ? order.shipments[0] : null;
  const notified = !!shipment?.notified_at;

  // 탭 상태: 현재 상태에 맞는 탭으로 초기화
  const currentStepIdx = STEPS.indexOf(order.status);
  const initialTab: TabId = currentStepIdx >= 2 ? 'shipment' : 'order';
  const [activeTab, setActiveTab] = useState<TabId>(initialTab);

  // 출고 지시 다이얼로그
  const [shipDialogOpen, setShipDialogOpen] = useState(false);
  const [shipSerialLevel, setShipSerialLevel] = useState<SerialLevel>('L0');

  // 편집 가능 항목
  const [editItems, setEditItems] = useState<EditableItem[]>(
    order.order_items.map((item) => ({
      id: item.id,
      product_id: item.product_id,
      product_name: item.products?.name ?? '-',
      barcode: item.products?.barcode ?? '',
      quantity: String(item.quantity),
      unit_price: String(item.unit_price),
    })),
  );
  const [dirty, setDirty] = useState(false);

  function updateEditItem(index: number, field: 'quantity' | 'unit_price', value: string) {
    setEditItems((prev) => prev.map((item, i) =>
      i === index ? { ...item, [field]: value } : item,
    ));
    setDirty(true);
  }

  const subtotal = editItems.reduce((s, i) => {
    const qty = parseInt(i.quantity, 10) || 0;
    const price = parseFloat(i.unit_price) || 0;
    return s + qty * price;
  }, 0);
  const tax = Math.floor(subtotal * 0.1);

  const quotations = Array.isArray(order.quotations) ? order.quotations : [];
  const latestQuotation = quotations.length > 0
    ? quotations.reduce((a, b) => new Date(a.issued_at) > new Date(b.issued_at) ? a : b)
    : null;

  const quotationSummary = latestQuotation ? (() => {
    const items = latestQuotation.quotation_items ?? [];
    const productTotal = items.filter((i) => i.product_id).reduce((s, i) => s + i.quantity * i.unit_price, 0);
    const customTotal = items.filter((i) => !i.product_id && i.unit_price >= 0).reduce((s, i) => s + i.quantity * i.unit_price, 0);
    const discountTotal = items.filter((i) => !i.product_id && i.unit_price < 0).reduce((s, i) => s + i.quantity * i.unit_price, 0);
    const supplyAmount = productTotal + customTotal + discountTotal;
    const taxableAmount = items.filter((i) => i.is_taxable !== false).reduce((s, i) => s + i.quantity * i.unit_price, 0);
    const taxAmount = Math.round(taxableAmount * 0.1);
    return { productTotal, customTotal, discountTotal, supplyAmount, taxAmount, total: supplyAmount + taxAmount };
  })() : null;

  // ── 테이블 컬럼 정의 ──

  const orderItemColumns = useMemo<ColumnDef<EditableItem, unknown>[]>(() => [
    {
      accessorKey: 'product_name',
      header: '제품명',
      enableSorting: false,
      cell: ({ row }) => (
        <div>
          <p className="font-medium text-sm">{row.original.product_name}</p>
          <p className="text-[13px] text-gray-500">{row.original.barcode}</p>
        </div>
      ),
    },
    {
      accessorKey: 'unit_price',
      header: () => <span className="block w-full text-right">단가</span>,
      enableSorting: false,
      cell: ({ row }) => {
        const index = editItems.findIndex((i) => i.id === row.original.id);
        const price = parseFloat(row.original.unit_price) || 0;
        return (
          <div className="text-right">
            {editable ? (
              <Input type="number" min={0} value={row.original.unit_price} onChange={(e) => updateEditItem(index, 'unit_price', e.target.value)} aria-label={`${row.original.product_name} 단가`} className="ml-auto h-9 w-28 text-right" />
            ) : (
              <span className="tabular-nums">{formatMoney(price)}</span>
            )}
          </div>
        );
      },
    },
    {
      accessorKey: 'quantity',
      header: () => <span className="block w-full text-right">수량</span>,
      enableSorting: false,
      cell: ({ row }) => {
        const index = editItems.findIndex((i) => i.id === row.original.id);
        const qty = parseInt(row.original.quantity, 10) || 0;
        return (
          <div className="text-right">
            {editable ? (
              <Input type="number" min={1} value={row.original.quantity} onChange={(e) => updateEditItem(index, 'quantity', e.target.value)} aria-label={`${row.original.product_name} 수량`} className="ml-auto h-9 w-20 text-right" />
            ) : (
              <span className="text-sm">{qty}</span>
            )}
          </div>
        );
      },
    },
    {
      id: 'subtotal',
      header: () => <span className="block w-full text-right">소계</span>,
      enableSorting: false,
      cell: ({ row }) => {
        const qty = parseInt(row.original.quantity, 10) || 0;
        const price = parseFloat(row.original.unit_price) || 0;
        return <div className="text-right font-medium tabular-nums">{formatMoney(qty * price)}</div>;
      },
    },
  ], [editable, editItems]);

  const shipmentItemColumns = useMemo<ColumnDef<ShipOrderItem, unknown>[]>(() => [
    {
      id: 'product_name',
      header: '제품',
      enableSorting: false,
      cell: ({ row }) => {
        const product = row.original.products as unknown as { name: string; barcode: string } | null;
        return <span className="text-sm font-medium">{product?.name ?? '-'}</span>;
      },
    },
    {
      id: 'barcode',
      header: '바코드',
      enableSorting: false,
      cell: ({ row }) => {
        const product = row.original.products as unknown as { name: string; barcode: string } | null;
        return <span className="text-[13px] text-gray-600">{product?.barcode ?? '-'}</span>;
      },
    },
    {
      accessorKey: 'quantity',
      header: () => <span className="block w-full text-right">수량</span>,
      enableSorting: false,
      cell: ({ row }) => <div className="text-right tabular-nums">{row.original.quantity}</div>,
    },
    {
      accessorKey: 'unit_price',
      header: () => <span className="block w-full text-right">단가</span>,
      enableSorting: false,
      cell: ({ row }) => <div className="text-right tabular-nums">{formatMoney(row.original.unit_price ?? 0)}</div>,
    },
    {
      id: 'amount',
      header: () => <span className="block w-full text-right">금액</span>,
      enableSorting: false,
      cell: ({ row }) => (
        <div className="text-right font-medium tabular-nums">
          {formatMoney((row.original.quantity ?? 0) * (row.original.unit_price ?? 0))}
        </div>
      ),
    },
  ], []);

  const l3AssignedColumns = useMemo<ColumnDef<AssignedSerial, unknown>[]>(() => [
    {
      id: 'product_name',
      header: '제품',
      enableSorting: false,
      cell: ({ row }) => <span className="text-sm">{row.original.products?.name ?? '-'}</span>,
    },
    {
      id: 'barcode',
      header: '바코드',
      enableSorting: false,
      cell: ({ row }) => <span className="text-[13px]">{row.original.inventory_items?.unit_barcode ?? '-'}</span>,
    },
    {
      id: 'manufacturer_serial',
      header: '제조사 시리얼',
      enableSorting: false,
      cell: ({ row }) => <span className="text-[13px] text-gray-600">{row.original.inventory_items?.manufacturer_serial ?? '-'}</span>,
    },
    {
      id: 'assignment',
      header: () => <span className="block w-full text-right">배정</span>,
      enableSorting: false,
      cell: ({ row }) => (
        <div className="text-right">
          <Badge variant="secondary">
            {row.original.assigned_by === 'auto' ? 'FIFO' : row.original.assigned_by ?? '-'}
          </Badge>
        </div>
      ),
    },
  ], []);

  function buildSerialColumns(serialMode: string, productId: string): ColumnDef<SerialRow, unknown>[] {
    return [
      {
        id: 'checkbox',
        size: 32,
        enableSorting: false,
        header: ({ table }) => {
          const allRows = table.getRowModel().rows;
          const inventoryIds = allRows.map((r) => r.original.inventoryItemId).filter(Boolean) as string[];
          const allChecked = inventoryIds.length > 0 && inventoryIds.every((id) => checkedSerials.has(id));
          return (
            <div onClick={(e) => e.stopPropagation()}>
              <Checkbox
                checked={allChecked}
                disabled={isPending}
                onCheckedChange={(v) => {
                  setCheckedSerials((prev) => {
                    const next = new Set(prev);
                    if (v) { inventoryIds.forEach((id) => next.add(id)); }
                    else { inventoryIds.forEach((id) => next.delete(id)); }
                    return next;
                  });
                }}
              />
            </div>
          );
        },
        cell: ({ row }) => {
          const r = row.original;
          const inventoryId = r.inventoryItemId;
          if (!inventoryId) return null;
          const isChecked = checkedSerials.has(inventoryId);
          return (
            <div onClick={(e) => e.stopPropagation()}>
              <Checkbox
                checked={isChecked}
                disabled={isPending}
                onCheckedChange={() => {
                  setCheckedSerials((prev) => {
                    const next = new Set(prev);
                    if (isChecked) next.delete(inventoryId);
                    else next.add(inventoryId);
                    return next;
                  });
                }}
              />
            </div>
          );
        },
      },
      {
        id: 'serial_number',
        header: '#',
        enableSorting: false,
        cell: ({ row }) => <span className="text-gray-500">{row.original.serial_number ?? '-'}</span>,
      },
      {
        id: 'manufacturer_serial',
        header: '시리얼',
        enableSorting: false,
        cell: ({ row }) => row.original.manufacturer_serial ?? '-',
      },
      {
        id: 'unit_barcode',
        header: '개별 바코드',
        enableSorting: false,
        cell: ({ row }) => row.original.unit_barcode ?? (row.original.kind === 'assigned' ? `수량 ${row.original.quantity}개` : '-'),
      },
      {
        id: 'lot',
        header: 'LOT',
        enableSorting: false,
        cell: ({ row }) => <span className="text-gray-500">{row.original.lot_number ?? '-'}</span>,
      },
    ];
  }

  function buildSerialRows(productAssigned: AssignedSerial[], avail: AvailableSerial[]): SerialRow[] {
    const assigned: SerialRow[] = productAssigned.map((a) => ({
      id: `assigned-${a.id}`,
      originalId: a.id,
      inventoryItemId: a.inventory_items?.id ?? null,
      kind: 'assigned' as const,
      serial_number: a.inventory_items?.serial_number ?? null,
      unit_barcode: a.inventory_items?.unit_barcode ?? null,
      manufacturer_serial: a.inventory_items?.manufacturer_serial ?? null,
      lot_number: null,
      assigned_by: a.assigned_by,
      quantity: a.quantity,
    }));
    const available: SerialRow[] = avail.map((s) => ({
      id: s.id,
      originalId: s.id,
      inventoryItemId: s.id,
      kind: 'available' as const,
      serial_number: s.serial_number,
      unit_barcode: s.unit_barcode,
      manufacturer_serial: s.manufacturer_serial,
      lot_number: (s.product_lots as unknown as { lot_number: string } | null)?.lot_number ?? null,
      assigned_by: null,
      quantity: 1,
    }));
    return [...assigned, ...available];
  }

  // ── 시리얼 관련 상태 (shipment 탭) ──
  const [shipLoading, setShipLoading] = useState(false);
  const [shipOrderItems, setShipOrderItems] = useState<ShipOrderItem[]>([]);
  const [shipSerial, setShipSerial] = useState<{ level: SerialLevel; shipmentId: string } | null>(null);
  const [assignedSerials, setAssignedSerials] = useState<AssignedSerial[]>([]);
  const [expandedProduct, setExpandedProduct] = useState<string | null>(null);
  const [availableSerials, setAvailableSerials] = useState<AvailableSerial[]>([]);
  const [selectedSerials, setSelectedSerials] = useState<Set<string>>(new Set());
  const [loadingSerials, setLoadingSerials] = useState(false);
  const [inputMode, setInputMode] = useState<'select' | 'text'>('select');
  const [serialText, setSerialText] = useState('');
  const [serialSearch, setSerialSearch] = useState('');
  const [matchText, setMatchText] = useState('');
  const [selectionMode, setSelectionMode] = useState<'assigned' | 'unassigned' | null>(null);
  // 배치 모드: 로컬 체크 상태 (inventory_item ID 기준)
  const [checkedSerials, setCheckedSerials] = useState<Set<string>>(new Set());
  // 원본 배정 상태 (diff 계산용, inventory_item ID 기준)
  const [originalChecked, setOriginalChecked] = useState<Set<string>>(new Set());

  const loadShipmentData = useCallback(async () => {
    if (!shipment) return;
    setShipLoading(true);
    try {
      const detail = await getShipmentDetail(order.id);
      if (!detail) return;
      const items = (detail.order_items ?? []) as unknown as ShipOrderItem[];
      const ship = Array.isArray(detail.shipments) ? detail.shipments[0] : (detail.shipments as unknown as { id: string; serial_level: string; memo: string | null });
      setShipOrderItems(items);
      if (ship) {
        setShipSerial({ level: (ship.serial_level as SerialLevel) ?? 'L0', shipmentId: ship.id });
        const assigned = await getShipmentSerials(ship.id);
        setAssignedSerials(assigned as unknown as AssignedSerial[]);
      }
    } catch {
      toast.error('출고 정보 조회 실패');
    } finally {
      setShipLoading(false);
    }
  }, [order.id, shipment]);

  useEffect(() => {
    if (activeTab === 'shipment' && shipment) {
      loadShipmentData();
    }
  }, [activeTab, shipment, loadShipmentData]);

  // ── 핸들러 ──

  function handleAction(action: () => Promise<{ error?: string; success?: boolean }>, successMsg: string) {
    startTransition(async () => {
      const result = await action();
      if (result.error) toast.error(result.error);
      else { toast.success(successMsg); router.refresh(); }
    });
  }

  async function handleConfirm() {
    if (!await confirmDialog('수주를 확정하면 재고가 차감됩니다. 진행하시겠습니까?')) return;
    handleAction(() => confirmOrder(order.id), '수주가 확정되었습니다 (재고 차감 완료)');
  }

  function handleShip() { setShipDialogOpen(true); }

  function handleShipConfirm() {
    setShipDialogOpen(false);
    startTransition(async () => {
      const result = await shipOrder(order.id, { serial_level: shipSerialLevel });
      if (result.error) {
        toast.error(result.error);
      } else {
        toast.success('출고 지시가 완료되었습니다');
        router.refresh();
        setActiveTab('shipment');
      }
    });
  }

  function handleComplete() {
    handleAction(() => completeOrder(order.id), '배송이 완료 처리되었습니다');
  }

  async function handleCancel() {
    const msg = order.status === 'confirmed'
      ? '확정된 수주를 취소하면 재고가 복원됩니다. 취소하시겠습니까?'
      : '수주를 취소하시겠습니까?';
    if (!await confirmDialog(msg)) return;
    handleAction(() => cancelOrder(order.id), '수주가 취소되었습니다');
  }

  function handleCreateQuotation() {
    startTransition(async () => {
      const result = await createQuotationFromOrder(order.id);
      if (result.error) toast.error(result.error);
      else {
        toast.success(`견적서 ${result.number} 초안이 생성되었습니다`);
        router.push(`/quotations/${result.quotationId}`);
      }
    });
  }

  async function handleSendQuotationEmail(quotationId: string) {
    if (!await confirmDialog('선택하신 내용으로 견적서를 발송하시겠습니까?')) return;
    startTransition(async () => {
      const result = await sendQuotationEmail(quotationId);
      if (result.error) toast.error(result.error);
      else { toast.success(`견적서 ${result.number} 이메일 발송 완료`); router.refresh(); }
    });
  }

  function handleSendShipmentNotification() {
    startTransition(async () => {
      const result = await sendShipmentNotification(order.id);
      if (result.error) toast.error(result.error);
      else { toast.success('출하 알림 이메일을 발송했습니다'); router.refresh(); }
    });
  }

  function handleSaveItems() {
    const parsed = editItems.map((item) => ({
      product_id: item.product_id,
      quantity: parseInt(item.quantity, 10) || 0,
      unit_price: parseFloat(item.unit_price) || 0,
    }));
    if (parsed.some((i) => i.quantity < 1)) { toast.error('수량은 1 이상이어야 합니다'); return; }
    startTransition(async () => {
      const result = await updateOrderItems(order.id, parsed);
      if (result.error) toast.error(result.error);
      else { toast.success('수주 항목이 수정되었습니다 (견적서 동기화 완료)'); setDirty(false); router.refresh(); }
    });
  }

  // ── 시리얼 핸들러 ──

  async function handleLevelChange(newLevel: SerialLevel) {
    if (!shipSerial) return;
    if (shipSerial.level === newLevel) return;

    const countResult = await getShipmentSerialCount(shipSerial.shipmentId);
    if (countResult.error) { toast.error(countResult.error); return; }

    if ((countResult.count ?? 0) > 0) {
      const confirmed = await confirmDialog(`현재 ${countResult.count}건이 배정되어 있습니다.\n레벨을 변경하면 기존 배정이 모두 초기화됩니다.\n\n변경하시겠습니까?`);
      if (!confirmed) return;
    }

    startTransition(async () => {
      const result = await updateSerialLevel(shipSerial.shipmentId, newLevel);
      if (result.error) toast.error(result.error);
      else {
        const cleared = result.cleared ?? 0;
        toast.success(cleared > 0 ? `${newLevel} 변경 (${cleared}건 초기화)` : `${newLevel} 변경 완료`);
        // 레벨만 변경: 출고 품목은 유지, 시리얼 데이터만 갱신
        setShipSerial({ ...shipSerial, level: newLevel });
        const assigned = await getShipmentSerials(shipSerial.shipmentId);
        setAssignedSerials(assigned as unknown as AssignedSerial[]);
        setExpandedProduct(null);
        setSelectedSerials(new Set());
        setSelectionMode(null);
      }
    });
  }

  async function handleExpandProduct(productId: string) {
    if (expandedProduct === productId) { setExpandedProduct(null); return; }
    setExpandedProduct(productId);
    setSelectedSerials(new Set());
    setSelectionMode(null);
    setLoadingSerials(true);
    try {
      const serials = await getAvailableSerials(productId, 200);
      setAvailableSerials(serials as unknown as AvailableSerial[]);
      // 배치 모드: 현재 배정된 시리얼 ID로 초기 체크 상태 설정
      const productAssigned = assignedSerials.filter((a) => a.products?.id === productId);
      const assignedInventoryIds = new Set(
        productAssigned.map((a) => a.inventory_items?.id).filter((id): id is string => !!id),
      );
      setCheckedSerials(new Set(assignedInventoryIds));
      setOriginalChecked(new Set(assignedInventoryIds));
    } catch { toast.error('시리얼 조회 실패'); }
    finally { setLoadingSerials(false); }
  }

  function toggleSerial(serialId: string, mode: 'assigned' | 'unassigned') {
    setSelectedSerials((prev) => {
      const next = new Set(prev);
      if (next.has(serialId)) {
        next.delete(serialId);
        if (next.size === 0) setSelectionMode(null);
      } else {
        // 처음 선택 시 모드 설정, 다른 모드면 무시
        if (selectionMode && selectionMode !== mode) return prev;
        next.add(serialId);
        if (!selectionMode) setSelectionMode(mode);
      }
      return next;
    });
  }

  function handleAssignSelected(productId: string, serialIds?: string[]) {
    const ids = serialIds ?? Array.from(selectedSerials);
    if (!shipSerial || ids.length === 0) return;

    // 낙관적 업데이트: available → assigned 로컬 이동
    const movingSerials = availableSerials.filter((s) => ids.includes(s.id));
    const newAssigned: AssignedSerial[] = movingSerials.map((s) => ({
      id: `optimistic-${s.id}`,
      quantity: 1,
      assigned_by: 'admin',
      created_at: new Date().toISOString(),
      inventory_items: {
        id: s.id,
        serial_number: s.serial_number,
        unit_barcode: s.unit_barcode,
        manufacturer_serial: s.manufacturer_serial,
      },
      products: shipOrderItems.find((i) => {
        const p = i.products as unknown as { id: string; name: string; barcode: string; serial_mode: string } | null;
        return p?.id === productId;
      })?.products as unknown as { id: string; name: string; barcode: string; serial_mode: string } | null,
    }));
    setAssignedSerials((prev) => [...prev, ...newAssigned]);
    setAvailableSerials((prev) => prev.filter((s) => !ids.includes(s.id)));
    setSelectedSerials(new Set());
    setSelectionMode(null);

    // 서버 동기화 (백그라운드)
    startTransition(async () => {
      const items = ids.map((inventory_item_id) => ({ inventory_item_id, product_id: productId }));
      const result = await assignSerials(shipSerial.shipmentId, items);
      if (result.error) {
        toast.error(result.error);
        // 롤백
        await loadShipmentData();
        if (expandedProduct) {
          const serials = await getAvailableSerials(expandedProduct, 200);
          setAvailableSerials(serials as unknown as AvailableSerial[]);
        }
      }
    });
  }

  function handleAutoAssign(productId: string, quantity: number) {
    if (!shipSerial) return;
    startTransition(async () => {
      const result = await autoAssignSerials(shipSerial.shipmentId, productId, quantity);
      if (result.error) toast.error(result.error);
      else {
        toast.success(`FIFO ${result.count}건 자동 배정`);
        await loadShipmentData();
        if (expandedProduct === productId) {
          const serials = await getAvailableSerials(productId, 200);
          setAvailableSerials(serials as unknown as AvailableSerial[]);
        }
      }
    });
  }

  // 배치 모드: diff 계산 후 일괄 저장
  function handleBatchSave(productId: string) {
    if (!shipSerial) return;

    const toAssign = [...checkedSerials].filter((id) => !originalChecked.has(id));
    const toUnassign = [...originalChecked].filter((id) => !checkedSerials.has(id));

    if (toAssign.length === 0 && toUnassign.length === 0) {
      toast.info('변경사항이 없습니다');
      return;
    }

    startTransition(async () => {
      let assignCount = 0;
      let unassignCount = 0;

      // 새로 체크된 항목 배정
      if (toAssign.length > 0) {
        const items = toAssign.map((inventory_item_id) => ({ inventory_item_id, product_id: productId }));
        const result = await assignSerials(shipSerial.shipmentId, items);
        if (result.error) { toast.error(result.error); return; }
        assignCount = toAssign.length;
      }

      // 체크 해제된 항목 배정 해제
      if (toUnassign.length > 0) {
        for (const inventoryId of toUnassign) {
          const assigned = assignedSerials.find((a) => a.inventory_items?.id === inventoryId);
          if (assigned) {
            const result = await unassignSerial(assigned.id);
            if (!result.error) unassignCount++;
          }
        }
      }

      const parts: string[] = [];
      if (assignCount > 0) parts.push(`${assignCount}건 배정`);
      if (unassignCount > 0) parts.push(`${unassignCount}건 해제`);
      toast.success(parts.join(', '));

      // 로컬 상태만 갱신 (전체 리렌더링 방지)
      const freshAssigned = await getShipmentSerials(shipSerial.shipmentId);
      setAssignedSerials(freshAssigned as unknown as AssignedSerial[]);
      const freshAvailable = await getAvailableSerials(productId, 200);
      setAvailableSerials(freshAvailable as unknown as AvailableSerial[]);

      // 체크 상태를 원본으로 설정
      setOriginalChecked(new Set(checkedSerials));
    });
  }

  function handleAssignQuantity(productId: string, quantity: number) {
    if (!shipSerial) return;
    startTransition(async () => {
      const result = await assignQuantityOnly(shipSerial.shipmentId, productId, quantity);
      if (result.error) toast.error(result.error);
      else { toast.success('수량 배정 완료'); await loadShipmentData(); }
    });
  }

  function handleTextAssign(productId: string) {
    if (!shipSerial || !serialText.trim()) return;
    const lines = serialText.split(/[\n,]+/).map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) { toast.error('시리얼을 입력하세요'); return; }
    startTransition(async () => {
      const result = await assignSerialsByText(shipSerial.shipmentId, productId, lines);
      if (result.error) { toast.error(result.error); }
      else {
        let msg = `${result.assigned}건 배정 완료`;
        if (result.skipped && result.skipped > 0) msg += `, ${result.skipped}건 이미 배정됨`;
        if (result.notFound && result.notFound.length > 0) msg += `\n미발견: ${result.notFound.join(', ')}`;
        toast.success(msg);
        setSerialText('');
        await loadShipmentData();
        if (expandedProduct === productId) {
          const serials = await getAvailableSerials(productId, 200);
          setAvailableSerials(serials as unknown as AvailableSerial[]);
        }
      }
    });
  }

  function handleUnassign(shipmentSerialId: string) {
    // 낙관적 업데이트: assigned → available 로컬 이동
    const removedAssigned = assignedSerials.find((a) => a.id === shipmentSerialId);
    if (removedAssigned?.inventory_items) {
      const inv = removedAssigned.inventory_items;
      setAvailableSerials((prev) => [...prev, {
        id: inv.id,
        serial_number: inv.serial_number,
        unit_barcode: inv.unit_barcode,
        manufacturer_serial: inv.manufacturer_serial,
        status: 'in_stock',
        product_lots: null,
      }]);
    }
    setAssignedSerials((prev) => prev.filter((a) => a.id !== shipmentSerialId));

    // 서버 동기화 (백그라운드)
    startTransition(async () => {
      const result = await unassignSerial(shipmentSerialId);
      if (result.error) {
        toast.error(result.error);
        // 롤백
        await loadShipmentData();
        if (expandedProduct) {
          const serials = await getAvailableSerials(expandedProduct, 200);
          setAvailableSerials(serials as unknown as AvailableSerial[]);
        }
      }
    });
  }

  function handleBatchUnassign() {
    if (selectionMode !== 'assigned' || selectedSerials.size === 0) return;
    startTransition(async () => {
      let count = 0;
      for (const id of selectedSerials) {
        const result = await unassignSerial(id);
        if (!result.error) count++;
      }
      toast.success(`${count}건 배정 해제`);
      setSelectedSerials(new Set());
      setSelectionMode(null);
      await loadShipmentData();
      if (expandedProduct) {
        const serials = await getAvailableSerials(expandedProduct, 200);
        setAvailableSerials(serials as unknown as AvailableSerial[]);
      }
    });
  }

  function handleMatchSerials() {
    if (!shipSerial || !matchText.trim()) return;
    const lines = matchText.split(/[\n,]+/).map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) { toast.error('시리얼을 입력하세요'); return; }
    startTransition(async () => {
      const result = await matchSerialsAcrossProducts(shipSerial.shipmentId, lines);
      if (result.error) { toast.error(result.error); }
      else {
        let msg = `${result.assigned}건 매칭 완료`;
        if (result.skipped && result.skipped > 0) msg += `, ${result.skipped}건 이미 배정됨`;
        if (result.notFound && result.notFound.length > 0) msg += `\n미발견: ${result.notFound.join(', ')}`;
        toast.success(msg);
        setMatchText('');
        await loadShipmentData();
      }
    });
  }

  function getAssignedCountForProduct(productId: string) {
    return assignedSerials
      .filter((a) => a.products?.id === productId)
      .reduce((sum, a) => sum + a.quantity, 0);
  }

  // ── 렌더 ──

  const isCancelled = order.status === 'cancelled';
  const contact = order.companies;
  const threadLabel = order.order_number ?? `${order.companies?.name ?? ''} 수주`;

  return (
    <div className="space-y-5">
      <DetailHeader
        backHref="/orders"
        backLabel="수주 관리"
        title={order.companies?.name ?? '-'}
        badges={<Badge variant={ORDER_STATUS_VARIANT[order.status]}>{ORDER_STATUS_LABEL[order.status]}</Badge>}
        meta={
          <>
            {order.order_number && <span className="mr-3">{order.order_number}</span>}
            {dayjs(order.created_at).format('YYYY.MM.DD HH:mm')} 접수
          </>
        }
      >
        <ShareToChat entityType="order" entityId={order.id} label={threadLabel} />
        {(order.status === 'pending' || order.status === 'confirmed') && (
          <Button variant="outline" onClick={handleCancel} disabled={isPending} className="h-11 text-red-700 hover:text-red-800 sm:h-9">
            수주 취소
          </Button>
        )}
        {order.status === 'pending' && (
          <Button onClick={handleConfirm} disabled={isPending} className="h-11 sm:h-9">
            <CheckCircle size={15} /> 수주 확정
          </Button>
        )}
        {order.status === 'confirmed' && (
          <Button onClick={handleShip} disabled={isPending} className="h-11 sm:h-9">
            <Truck size={15} /> 출고 지시
          </Button>
        )}
        {order.status === 'packed' && (
          <Button onClick={handleComplete} disabled={isPending} className="h-11 sm:h-9">
            <PackageCheck size={15} /> 출하 완료
          </Button>
        )}
        {order.status === 'completed' && (
          notified ? (
            <Button variant="outline" disabled className="h-11 text-emerald-700 sm:h-9">
              <MailCheck size={15} /> 출하 알림 보냄
            </Button>
          ) : (
            <Button onClick={handleSendShipmentNotification} disabled={isPending} className="h-11 sm:h-9">
              <Mail size={15} /> 출하 알림 보내기
            </Button>
          )
        )}
      </DetailHeader>

      <HeroPanel
        label="합계 (부가세 포함)"
        headline={formatMoney(subtotal + tax)}
        note={order.confirmed_at ? `${dayjs(order.confirmed_at).format('M월 D일 HH:mm')} 확정` : isCancelled ? undefined : '아직 확정하지 않았습니다'}
      >
        {isCancelled
          ? <p className="text-sm text-blue-100">취소된 수주입니다</p>
          : <StepTrack label="수주 진행 단계" steps={STEP_LABELS} current={currentStepIdx} />}
      </HeroPanel>

      {/* 승인 워크플로우 — 확정 대기중일 때만 의미 있음 */}
      {order.status === 'pending' && (
        <ApprovalPanel
          entityType="order"
          entityId={order.id}
          entityLabel={threadLabel}
          onChange={() => router.refresh()}
        />
      )}

      <TabBar
        label="수주 상세 화면"
        value={activeTab}
        onChange={setActiveTab}
        tabs={[{ key: 'order', label: '주문 내용' }, { key: 'shipment', label: '출고와 시리얼' }]}
      />

      {activeTab === 'order' && (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px] xl:items-start">
          <div className="min-w-0 space-y-5">
            <Panel title="수주 항목" caption={`${editItems.length}종`} flush>
              <DataTable
                columns={orderItemColumns}
                data={editItems}
                emptyMessage="수주 항목이 없습니다"
                renderCard={(item) => {
                  const index = editItems.findIndex((i) => i.id === item.id);
                  const amount = (parseInt(item.quantity, 10) || 0) * (parseFloat(item.unit_price) || 0);
                  return (
                    <>
                      <p className="text-sm font-medium text-gray-900">{item.product_name}</p>
                      <p className="text-[13px] text-gray-500">{item.barcode}</p>
                      <div className="mt-2 flex items-end gap-2">
                        {editable ? (
                          <>
                            <label className="w-28 text-[13px] text-gray-500">
                              단가
                              <Input type="number" min={0} value={item.unit_price} onChange={(e) => updateEditItem(index, 'unit_price', e.target.value)} className="mt-1 h-11 text-right text-gray-900" />
                            </label>
                            <label className="w-20 text-[13px] text-gray-500">
                              수량
                              <Input type="number" min={1} value={item.quantity} onChange={(e) => updateEditItem(index, 'quantity', e.target.value)} className="mt-1 h-11 text-right text-gray-900" />
                            </label>
                          </>
                        ) : (
                          <span className="text-[13px] text-gray-600">{formatMoney(parseFloat(item.unit_price) || 0)}, {item.quantity}개</span>
                        )}
                        <span className={cn('ml-auto text-sm font-semibold text-gray-900 tabular-nums', editable && 'pb-3')}>{formatMoney(amount)}</span>
                      </div>
                    </>
                  );
                }}
              />
              <div className="border-t border-gray-100 px-5 py-4">
                <AmountRows
                  className="ml-auto sm:max-w-xs"
                  rows={[
                    { label: '공급가액', value: formatMoney(subtotal) },
                    { label: '부가세 10%', value: formatMoney(tax) },
                    { label: '합계', value: formatMoney(subtotal + tax), tone: 'total' },
                  ]}
                />
              </div>
            </Panel>

            <Panel
              title="견적서"
              caption={quotations.length > 0 ? `${quotations.length}건` : undefined}
              action={!isCancelled && (
                <Button size="sm" variant="outline" onClick={handleCreateQuotation} disabled={isPending} className="h-11 sm:h-8">
                  <Plus size={14} /> 견적서 작성
                </Button>
              )}
            >
              {quotations.length === 0 ? (
                <p className="text-sm text-gray-500">견적서를 작성하면 수주 항목이 그대로 복사됩니다.</p>
              ) : (
                <>
                  <ul className="divide-y divide-gray-100">
                    {quotations.map((q) => (
                      <li key={q.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2.5 first:pt-0">
                        <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                          <Link href={`/quotations/${q.id}`} className="text-sm font-medium text-blue-700 hover:underline">{q.number}</Link>
                          <Badge variant={QUOTATION_STATUS_VARIANT[q.status]}>{QUOTATION_STATUS_LABEL[q.status]}</Badge>
                          <span className="text-[13px] text-gray-500">{dayjs(q.issued_at).format('YYYY.MM.DD HH:mm')}</span>
                        </span>
                        <span className="flex gap-2">
                          <Button asChild size="sm" variant="outline" className="h-11 sm:h-8">
                            <a href={`/api/quotations/${q.id}/pdf`} target="_blank" rel="noreferrer"><FileDown size={14} /> PDF</a>
                          </Button>
                          {!isCancelled && q.status !== 'confirmed' && (
                            <Button size="sm" variant="outline" className="h-11 sm:h-8" onClick={() => handleSendQuotationEmail(q.id)} disabled={isPending}>
                              <Send size={14} /> 이메일 발송
                            </Button>
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {quotationSummary && latestQuotation && (
                    <div className="mt-3 border-t border-gray-100 pt-4">
                      <p className="mb-2 text-[13px] text-gray-500">최신 견적 {latestQuotation.number} 기준</p>
                      <AmountRows
                        className="ml-auto sm:max-w-xs"
                        rows={[
                          { label: '제품 소계', value: formatMoney(quotationSummary.productTotal) },
                          ...(quotationSummary.customTotal > 0 ? [{ label: '기타 비용', value: formatMoney(quotationSummary.customTotal) }] : []),
                          ...(quotationSummary.discountTotal < 0 ? [{ label: '할인', value: formatMoney(quotationSummary.discountTotal), tone: 'discount' as const }] : []),
                          { label: '부가세 10%', value: formatMoney(quotationSummary.taxAmount) },
                          { label: '청구 합계', value: formatMoney(quotationSummary.total), tone: 'total' },
                        ]}
                      />
                    </div>
                  )}
                </>
              )}
            </Panel>
          </div>

          <div className="grid min-w-0 gap-5 md:grid-cols-3 xl:grid-cols-1">
            <Panel title="요청사항" className={order.notes ? 'bg-amber-50' : undefined}>
              <p className={cn('text-sm break-words whitespace-pre-wrap', order.notes ? 'text-amber-950' : 'text-gray-500')}>
                {order.notes || '남긴 요청사항이 없습니다'}
              </p>
            </Panel>
            <Panel title="거래처 담당자">
              <InfoRows
                rows={[
                  { label: '이름', value: [contact?.contact_name, contact?.contact_position].filter(Boolean).join(', ') },
                  { label: '연락처', value: contact?.contact_phone },
                  { label: '이메일', value: contact?.contact_email },
                ]}
              />
              {contact && (
                <Link href={`/companies/${contact.id}`} className="mt-3 inline-flex min-h-11 items-center text-[13px] font-medium text-blue-700 hover:underline sm:min-h-0">
                  거래처 정보 보기
                </Link>
              )}
            </Panel>
            <Panel title="수주 담당자">
              {order.confirmed_by ? (
                <InfoRows rows={[{ label: '이름', value: order.confirmed_by.split('@')[0] }, { label: '이메일', value: order.confirmed_by }]} />
              ) : (
                <p className="text-sm text-gray-500">확정하는 사람이 담당자가 됩니다</p>
              )}
            </Panel>
          </div>
        </div>
      )}

      {activeTab === 'shipment' && !shipment && (
        <Panel>
          <EmptyState title="아직 출고를 지시하지 않았습니다" description="수주를 확정한 뒤 출고 지시를 누르면 시리얼을 배정할 수 있습니다." className="py-8" />
        </Panel>
      )}

      {activeTab === 'shipment' && shipment && shipLoading && (
        <Panel>
          <p className="flex items-center justify-center gap-2 py-10 text-sm text-gray-500">
            <Loader2 size={16} className="animate-spin" /> 출고 정보를 불러오는 중
          </p>
        </Panel>
      )}

      {activeTab === 'shipment' && shipment && !shipLoading && (
        <>
          <Panel
            title="출고 품목"
            flush
            action={
              <select
                aria-label="시리얼 추적 방식"
                value={shipSerial?.level ?? 'L0'}
                disabled={isPending}
                onChange={(e) => handleLevelChange(e.target.value as SerialLevel)}
                className="h-11 rounded-md border border-input bg-white px-3 text-sm disabled:opacity-50 sm:h-9"
              >
                {SERIAL_LEVELS.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            }
          >
            <DataTable columns={shipmentItemColumns} data={shipOrderItems} emptyMessage="출고 품목이 없습니다" />
          </Panel>

          {/* L3: 물류팀 입력 현황 (뷰 전용) */}
          {shipSerial?.level === 'L3' && assignedSerials.length > 0 && (
            <Panel title="물류팀 입력 현황" caption={`${assignedSerials.length}건`} flush>
              <DataTable columns={l3AssignedColumns} data={assignedSerials} emptyMessage="배정된 시리얼이 없습니다" />
            </Panel>
          )}

          {/* L1/L2: 시리얼 매칭 & 배정 */}
          {(shipSerial?.level === 'L1' || shipSerial?.level === 'L2') && (
            <Panel
              title="시리얼 배정"
              caption={`${assignedSerials.reduce((s, a) => s + a.quantity, 0)} / ${shipOrderItems.reduce((s, i) => s + i.quantity, 0)}개 배정함`}
              flush
            >
              <div className="divide-y divide-gray-100 border-t border-gray-100">
                {shipOrderItems.map((item) => {
                  const product = item.products;
                  if (!product) return null;

                  const serialMode = product.serial_mode ?? 'pool';
                  const isExpanded = expandedProduct === product.id;
                  const assignedCount = getAssignedCountForProduct(product.id);
                  const remaining = item.quantity - assignedCount;
                  const isComplete = remaining <= 0;
                  const productAssigned = assignedSerials.filter((a) => a.products?.id === product.id);
                  const localRemaining = item.quantity - checkedSerials.size;
                  const newlyChecked = [...checkedSerials].filter((id) => !originalChecked.has(id)).length;
                  const newlyUnchecked = [...originalChecked].filter((id) => !checkedSerials.has(id)).length;
                  const inputCount = serialText.split(/[\n,]+/).filter((l) => l.trim()).length;

                  return (
                    <div key={item.id}>
                      <button
                        type="button"
                        aria-expanded={serialMode !== 'none' ? isExpanded : undefined}
                        onClick={() => (serialMode !== 'none' ? handleExpandProduct(product.id) : undefined)}
                        className="flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left transition-colors hover:bg-[#f5f7fb]"
                      >
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium text-gray-900">{product.name}</span>
                          <span className="block text-[13px] text-gray-500">
                            {serialMode === 'none' ? '수량만 관리' : serialMode === 'pool' ? '자체 시리얼' : '제조사 시리얼'}, 주문 {item.quantity}개
                          </span>
                        </span>
                        <span className="flex flex-shrink-0 items-center gap-2">
                          <Badge variant={isComplete ? 'success' : 'warning'}>
                            {isComplete && <Check />} {assignedCount} / {item.quantity}
                          </Badge>
                          {serialMode !== 'none' && (isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />)}
                        </span>
                      </button>

                      {/* none 모드: 수량 배정 */}
                      {serialMode === 'none' && !isComplete && (
                        <div className="px-5 pb-4">
                          <Button size="sm" variant="outline" className="h-11 sm:h-8" disabled={isPending} onClick={() => handleAssignQuantity(product.id, item.quantity)}>
                            <Check size={14} /> {item.quantity}개 배정
                          </Button>
                        </div>
                      )}

                      {isExpanded && serialMode !== 'none' && (
                        <div className="bg-[#f7f9fc]">
                          <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                            <div className="flex flex-wrap items-center gap-2">
                              <Segmented
                                label="시리얼 입력 방법"
                                value={inputMode}
                                onChange={setInputMode}
                                options={[['select', '목록에서 선택'], ['text', '직접 입력']]}
                              />
                              {inputMode === 'select' && localRemaining > 0 && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-11 sm:h-8"
                                  disabled={isPending}
                                  onClick={() => {
                                    const sorted = [...availableSerials].sort((a, b) => a.serial_number - b.serial_number);
                                    const toCheck = sorted.filter((s) => !checkedSerials.has(s.id)).slice(0, localRemaining);
                                    setCheckedSerials((prev) => {
                                      const next = new Set(prev);
                                      toCheck.forEach((s) => next.add(s.id));
                                      return next;
                                    });
                                  }}
                                >
                                  앞 번호부터 채우기
                                </Button>
                              )}
                            </div>
                            <div className="flex flex-1 items-center gap-1 sm:flex-none">
                              {inputMode === 'select' && (
                                <SearchInput value={serialSearch} onChange={setSerialSearch} placeholder="시리얼 검색" className="flex-1 sm:w-44" />
                              )}
                              <Button variant="ghost" size="sm" aria-label="시리얼 목록 새로고침" className="h-11 w-11 sm:h-9 sm:w-9" disabled={loadingSerials} onClick={() => handleExpandProduct(product.id)}>
                                <RefreshCw size={14} className={loadingSerials ? 'animate-spin' : ''} />
                              </Button>
                            </div>
                          </div>

                          {inputMode === 'select' ? (
                            <>
                              {loadingSerials ? (
                                <div className="py-6 text-center"><Loader2 size={16} className="mx-auto animate-spin text-gray-400" /></div>
                              ) : (
                                <div className="max-h-80 overflow-y-auto bg-white">
                                  <DataTable
                                    columns={buildSerialColumns(serialMode, product.id)}
                                    data={buildSerialRows(productAssigned, availableSerials)}
                                    globalFilter={serialSearch}
                                    emptyMessage={serialSearch ? '검색 결과가 없습니다' : '배정할 수 있는 시리얼이 없습니다'}
                                  />
                                </div>
                              )}
                              {(newlyChecked > 0 || newlyUnchecked > 0) && (
                                <div className="flex items-center justify-between gap-3 border-t border-gray-100 bg-blue-50 px-5 py-2.5">
                                  <span className="text-[13px] font-medium text-blue-800">
                                    {[newlyChecked > 0 && `${newlyChecked}건 배정`, newlyUnchecked > 0 && `${newlyUnchecked}건 해제`].filter(Boolean).join(', ')} 예정
                                  </span>
                                  <Button size="sm" className="h-11 sm:h-8" disabled={isPending} onClick={() => handleBatchSave(product.id)}>저장</Button>
                                </div>
                              )}
                            </>
                          ) : (
                            <div className="space-y-2 px-5 pb-4">
                              <label className="block text-[13px] text-gray-600">
                                제조사 시리얼이나 개별 바코드를 줄바꿈 또는 쉼표로 나눠 적으세요
                                <textarea
                                  value={serialText}
                                  onChange={(e) => setSerialText(e.target.value)}
                                  placeholder={'SN-001\nSN-002\nSN-003'}
                                  className="mt-1.5 h-28 w-full resize-none rounded-lg border border-input bg-white px-3 py-2 font-mono text-sm text-gray-900"
                                />
                              </label>
                              <div className="flex items-center justify-between gap-3">
                                <span className={cn('text-[13px]', inputCount > 0 && inputCount !== remaining ? 'text-amber-800' : 'text-gray-500')}>
                                  {inputCount > 0 && `${inputCount}건 입력함, 남은 수량 ${remaining}개`}
                                </span>
                                <Button size="sm" className="h-11 sm:h-8" disabled={isPending || !serialText.trim()} onClick={() => handleTextAssign(product.id)}>배정</Button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </Panel>
          )}
        </>
      )}

      {/* 레코드 스레드 — 이 수주에 붙는 대화 + 시스템 이벤트 + 역링크 */}
      <Panel>
        <RecordThread
          entityType="order"
          entityId={order.id}
          entityLabel={order.order_number ?? `수주 ${order.id.slice(0, 8)}`}
        />
      </Panel>

      {editable && dirty && <UnsavedBar saving={isPending} onSave={handleSaveItems} />}

      <Dialog open={shipDialogOpen} onOpenChange={setShipDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>출고 지시</DialogTitle>
            <DialogDescription>이 출고에서 시리얼을 어떻게 추적할지 고르세요.</DialogDescription>
          </DialogHeader>
          <div className="space-y-1">
            {SERIAL_LEVELS.map(([key, label]) => (
              <label key={key} className={cn('flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 text-sm', shipSerialLevel === key ? 'bg-blue-50 font-medium text-blue-900' : 'text-gray-700 hover:bg-[#f5f7fb]')}>
                <input type="radio" name="serial-level" checked={shipSerialLevel === key} onChange={() => setShipSerialLevel(key)} className="accent-primary" />
                {label}
              </label>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShipDialogOpen(false)}>닫기</Button>
            <Button onClick={handleShipConfirm} disabled={isPending}>출고 지시</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
