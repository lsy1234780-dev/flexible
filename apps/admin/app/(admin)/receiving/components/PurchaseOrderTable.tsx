'use client';

import { type ColumnDef } from '@tanstack/react-table';
import dayjs from 'dayjs';
import { Badge } from '@/components/ui/badge';
import { DataTable } from '@/components/ui/data-table';
import type { PurchaseOrder } from '@/actions/purchaseOrders';
import { getStageConfig } from '@/lib/inboundStages';
import { formatMoney } from '@/lib/money';
import { PAYMENT_STATUS_LABEL, PAYMENT_STATUS_VARIANT, paymentStatusOf } from '../paymentStatus';

interface Props {
  orders: PurchaseOrder[];
  onRowClick: (order: PurchaseOrder) => void;
  emptyMessage?: string;
}

const supplierName = (po: PurchaseOrder) => po.companies?.name ?? po.supplier ?? '공급처 미지정';
const amountText = (po: PurchaseOrder) => (po.total_amount ? formatMoney(po.total_amount, po.currency) : '-');

function PaymentBadge({ po }: { po: PurchaseOrder }) {
  const status = paymentStatusOf(po);
  return <Badge variant={PAYMENT_STATUS_VARIANT[status]}>{PAYMENT_STATUS_LABEL[status]}</Badge>;
}

// 첫 번째 운송 건의 단계 + 나머지 건수
function ShipmentStage({ po }: { po: PurchaseOrder }) {
  const shipments = po.inbound_shipments ?? [];
  if (shipments.length === 0) return <span className="text-[13px] text-gray-500">운송 등록 전</span>;
  const stage = getStageConfig(shipments[0].stage);
  return (
    <span className="inline-flex items-center gap-1.5">
      <Badge className={stage.color}>{stage.label}</Badge>
      {shipments.length > 1 && <span className="text-[13px] text-gray-500">외 {shipments.length - 1}건</span>}
    </span>
  );
}

function receivingText(po: PurchaseOrder): string {
  const shipments = po.inbound_shipments ?? [];
  if (shipments.length === 0) return '-';
  return shipments.some((s) => s.receiving_order_id) ? '연결됨' : '미연결';
}

const columns: ColumnDef<PurchaseOrder, unknown>[] = [
  {
    accessorKey: 'title',
    header: '발주',
    cell: ({ row }) => (
      <span>
        <span className="block max-w-[320px] truncate font-medium text-gray-900">{row.original.title}</span>
        <span className="block text-[13px] text-gray-500">{row.original.po_number ?? '번호 없음'}</span>
      </span>
    ),
  },
  { id: 'supplier', header: '공급처', cell: ({ row }) => <span className="text-gray-700">{supplierName(row.original)}</span> },
  { id: 'payment_status', header: '결제', cell: ({ row }) => <PaymentBadge po={row.original} /> },
  { id: 'shipment_stage', header: '운송', cell: ({ row }) => <ShipmentStage po={row.original} /> },
  { id: 'receiving', header: '입고', cell: ({ row }) => <span className="text-gray-600">{receivingText(row.original)}</span> },
  {
    accessorKey: 'created_at',
    header: '등록일',
    cell: ({ row }) => <span className="text-gray-600 tabular-nums">{dayjs(row.original.created_at).format('YYYY.MM.DD')}</span>,
  },
  {
    id: 'amount',
    header: () => <span className="block w-full text-right">금액</span>,
    cell: ({ row }) => <span className="block text-right font-semibold text-gray-900 tabular-nums">{amountText(row.original)}</span>,
  },
];

export default function PurchaseOrderTable({ orders, onRowClick, emptyMessage = '등록된 발주가 없습니다' }: Props) {
  return (
    <DataTable
      columns={columns}
      data={orders}
      onRowClick={onRowClick}
      emptyMessage={emptyMessage}
      renderCard={(po) => (
        <>
          <span className="flex items-center justify-between gap-3">
            <span className="truncate font-medium text-gray-900">{po.title}</span>
            <PaymentBadge po={po} />
          </span>
          <span className="mt-1 block truncate text-[13px] text-gray-500">
            {supplierName(po)}, {dayjs(po.created_at).format('M월 D일')}
          </span>
          <span className="mt-1.5 flex items-center justify-between gap-3">
            <ShipmentStage po={po} />
            <span className="text-sm font-semibold text-gray-900 tabular-nums">{amountText(po)}</span>
          </span>
        </>
      )}
    />
  );
}
