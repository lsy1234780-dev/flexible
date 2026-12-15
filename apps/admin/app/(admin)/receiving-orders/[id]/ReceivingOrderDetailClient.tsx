'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import dayjs from 'dayjs';
import { Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import DetailHeader from '@/components/DetailHeader';
import HeroPanel from '@/components/HeroPanel';
import Panel from '@/components/Panel';
import RecordThread from '@/components/RecordThread';
import ShareToChat from '@/components/ShareToChat';
import { deleteReceivingOrder, receiveItems } from '@/actions/receiving';
import { confirmDialog } from '@/lib/confirmDialog';
import { cn } from '@/lib/utils';
import ReceivingConfirmPanel from '../../receiving/ReceivingConfirmPanel';
import { getReceivingProgress, getReceivingTitle, RECEIVING_STATUS_LABEL, RECEIVING_STATUS_VARIANT, toReceivingStatus } from '../receivingStatus';

interface ReceivingItem {
  id: string;
  product_id: string;
  expected_quantity: number;
  received_quantity: number;
  products: { id: string; name: string; barcode: string } | null;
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

interface Props {
  order: ReceivingOrder;
}

/** 덜 받음, 딱 맞음, 더 받음을 글과 색으로 같이 알려준다 */
function ItemState({ item }: { item: ReceivingItem }) {
  const gap = item.received_quantity - item.expected_quantity;
  if (gap > 0) return <Badge variant="warning">{gap}개 더 받음</Badge>;
  if (gap === 0) return <Badge variant="success">다 받음</Badge>;
  return <span className="text-[13px] whitespace-nowrap text-gray-600 tabular-nums">{-gap}개 남음</span>;
}

export default function ReceivingOrderDetailClient({ order }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [confirmOrderId, setConfirmOrderId] = useState<string | null>(null);
  const [checked, setChecked] = useState<Set<string>>(new Set());

  const { expected, received, percent } = getReceivingProgress(order.receiving_items);
  const status = toReceivingStatus(order.status);
  const title = getReceivingTitle(order);

  // 입고 가능한 항목만 체크 가능
  const receivableItems = order.receiving_items.filter((i) => i.received_quantity < i.expected_quantity);
  const canReceive = ['pending', 'in_progress'].includes(order.status) && receivableItems.length > 0;
  const allChecked = checked.size === receivableItems.length && receivableItems.length > 0;

  function toggleCheck(itemId: string) {
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(itemId)) next.delete(itemId);
      else next.add(itemId);
      return next;
    });
  }

  function toggleAll() {
    setChecked(allChecked ? new Set() : new Set(receivableItems.map((i) => i.id)));
  }

  async function handleReceive() {
    if (checked.size === 0) { toast.error('입고할 품목을 선택하세요'); return; }
    const items = [...checked].map((id) => {
      const item = order.receiving_items.find((i) => i.id === id)!;
      const remaining = item.expected_quantity - item.received_quantity;
      return { receivingItemId: id, quantity: remaining };
    });
    const summary = items.length === 1
      ? `${order.receiving_items.find((i) => i.id === items[0].receivingItemId)?.products?.name} ${items[0].quantity}개`
      : `${items.length}개 품목`;
    if (!await confirmDialog(`${summary} 입고 처리하시겠습니까?`)) return;
    startTransition(async () => {
      const result = await receiveItems(order.id, items);
      if (result.error) toast.error(result.error);
      else {
        toast.success('입고 처리 완료');
        setChecked(new Set());
        router.refresh();
      }
    });
  }

  async function handleDelete() {
    const msg = order.status === 'completed'
      ? '확정된 지시서를 취소하시겠습니까?\n시리얼이 삭제되고 재고가 복원됩니다.'
      : order.status === 'in_progress' || order.status === 'awaiting_confirmation'
        ? '이 입고지시서를 취소하시겠습니까?'
        : '이 입고지시서를 삭제하시겠습니까?';
    if (!await confirmDialog(msg)) return;
    startTransition(async () => {
      const result = await deleteReceivingOrder(order.id);
      if (result.error) toast.error(result.error);
      else {
        toast.success(order.status === 'in_progress' ? '취소 완료' : '삭제 완료');
        router.push('/receiving-orders');
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-5">
      <DetailHeader
        backHref="/receiving-orders"
        backLabel="입고 작업"
        title={title}
        badges={<Badge variant={RECEIVING_STATUS_VARIANT[status]}>{RECEIVING_STATUS_LABEL[status]}</Badge>}
        meta={`${dayjs(order.created_at).format('YYYY.MM.DD HH:mm')} 등록${order.completed_at ? `, ${dayjs(order.completed_at).format('YYYY.MM.DD HH:mm')} 완료` : ''}`}
      >
        <ShareToChat entityType="receiving" entityId={order.id} label={title} />
        {['pending', 'in_progress', 'awaiting_confirmation'].includes(order.status) && (
          <Button variant="outline" className="h-11 text-red-700 hover:bg-red-50 hover:text-red-700 sm:h-9" onClick={handleDelete} disabled={isPending}>
            <Trash2 size={15} /> {order.status === 'pending' ? '삭제' : '취소'}
          </Button>
        )}
        {order.status === 'awaiting_confirmation' && (
          <Button className="h-11 sm:h-9" onClick={() => setConfirmOrderId(order.id)}>입고 확정</Button>
        )}
      </DetailHeader>

      <HeroPanel
        label={`받은 수량, ${order.receiving_items.length}종`}
        headline={`${received.toLocaleString()}개`}
        note={order.status === 'awaiting_confirmation' ? '확정하면 재고에 반영됩니다' : undefined}
      >
        <div className="w-full max-w-md">
          <div
            role="progressbar"
            aria-label="입고 진행률"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(percent)}
            className="h-2.5 overflow-hidden rounded-full bg-white/15"
          >
            <div className="h-full rounded-full bg-sky-400" style={{ width: `${percent}%` }} />
          </div>
          <p className="mt-2 flex flex-wrap justify-between gap-x-4 text-[13px] text-blue-100 tabular-nums">
            <span>지시 {expected.toLocaleString()}개</span>
            <span>{received >= expected ? '남은 수량 없음' : `${(expected - received).toLocaleString()}개 남음`}</span>
          </p>
        </div>
      </HeroPanel>

      {order.memo && (
        <Panel title="메모"><p className="text-sm leading-relaxed break-keep whitespace-pre-wrap text-gray-700">{order.memo}</p></Panel>
      )}

      <Panel
        title="입고 품목"
        caption={canReceive ? '받은 품목을 골라 입고 처리하세요' : undefined}
        flush
        action={canReceive && (
          <Button className="h-11 sm:h-9" onClick={handleReceive} disabled={isPending || checked.size === 0}>
            {checked.size > 0 ? `${checked.size}개 품목 입고` : '입고 처리'}
          </Button>
        )}
      >
        {canReceive && (
          <label className="flex min-h-11 cursor-pointer items-center gap-3 border-y border-gray-100 bg-[#f7f9fc] px-5 text-[13px] text-gray-600 sm:min-h-10">
            <input type="checkbox" checked={allChecked} onChange={toggleAll} className="h-4 w-4 accent-primary" />
            남은 품목 모두 고르기
          </label>
        )}
        <ul className={cn('divide-y divide-gray-100', !canReceive && 'border-t border-gray-100')}>
          {order.receiving_items.map((item) => {
            const selectable = canReceive && item.received_quantity < item.expected_quantity;
            const name = item.products?.name ?? '-';
            return (
              <li key={item.id}>
                <label className={cn('flex items-center gap-3 px-5 py-3', selectable && 'cursor-pointer hover:bg-[#f5f7fb]', checked.has(item.id) && 'bg-blue-50/60')}>
                  {canReceive && (
                    selectable
                      ? <input type="checkbox" aria-label={`${name} 고르기`} checked={checked.has(item.id)} onChange={() => toggleCheck(item.id)} className="h-4 w-4 shrink-0 accent-primary" />
                      : <span className="w-4 shrink-0" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium break-keep text-gray-900">{name}</span>
                    <span className="mt-0.5 block text-[13px] text-gray-500 tabular-nums">{item.products?.barcode ?? '-'}</span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-6">
                    <span className="text-sm text-gray-600 tabular-nums">
                      {item.expected_quantity.toLocaleString()}개 중 <strong className="font-semibold text-gray-900">{item.received_quantity.toLocaleString()}개</strong>
                    </span>
                    <span className="text-right sm:w-24"><ItemState item={item} /></span>
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      </Panel>

      <Panel>
        <RecordThread entityType="receiving" entityId={order.id} entityLabel={title} />
      </Panel>

      {confirmOrderId && (
        <ReceivingConfirmPanel
          orderId={confirmOrderId}
          onClose={() => setConfirmOrderId(null)}
          onConfirmed={() => {
            setConfirmOrderId(null);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
