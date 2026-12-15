'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import HeroCounts from '@/components/HeroCounts';
import HeroPanel from '@/components/HeroPanel';
import SearchInput from '@/components/SearchInput';
import type { PurchaseOrder } from '@/actions/purchaseOrders';
import { formatMoney } from '@/lib/money';
import PurchaseOrderTable from './components/PurchaseOrderTable';
import CreatePurchaseOrderDialog from './components/CreatePurchaseOrderDialog';
import { PAYMENT_STATUSES, PAYMENT_STATUS_LABEL, paymentStatusOf, unpaidInWon, type PaymentStatus } from './paymentStatus';

interface Supplier {
  id: string;
  name: string;
  contact_name: string | null;
  contact_phone: string | null;
  contact_email: string | null;
  country: string | null;
}

interface Props {
  purchaseOrders: PurchaseOrder[];
  suppliers: Supplier[];
}

export default function InboundManagementClient({ purchaseOrders, suppliers }: Props) {
  const router = useRouter();
  const [showCreate, setShowCreate] = useState(false);
  const [search, setSearch] = useState('');
  const [payment, setPayment] = useState<PaymentStatus | null>(null);

  const unpaid = purchaseOrders.map(unpaidInWon);
  const unknownCount = unpaid.filter((amount) => amount === null).length;
  const hasForeign = purchaseOrders.some((po) => (po.currency ?? 'KRW') !== 'KRW');

  const query = search.trim().toLowerCase();
  const filtered = purchaseOrders.filter((po) => {
    if (payment && paymentStatusOf(po) !== payment) return false;
    return !query || [po.title, po.po_number, po.companies?.name, po.supplier].some((text) => text?.toLowerCase().includes(query));
  });

  let note: string | undefined;
  if (unknownCount > 0) note = `환율을 적지 않은 외화 발주 ${unknownCount}건은 빠져 있습니다`;
  else if (hasForeign) note = '외화는 발주에 적은 환율로 계산했습니다';

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight text-gray-900 sm:text-2xl">발주 관리</h1>
        <Button className="h-11 sm:h-9" onClick={() => setShowCreate(true)}>
          <Plus size={16} /> 새 발주
        </Button>
      </div>

      <HeroPanel
        label="아직 치르지 않은 금액"
        headline={formatMoney(unpaid.reduce<number>((sum, amount) => sum + (amount ?? 0), 0))}
        note={note}
      >
        <HeroCounts
          label="결제 상태"
          value={payment}
          onSelect={(status) => setPayment(status === payment ? null : status)}
          items={PAYMENT_STATUSES.map((key) => ({
            key, label: PAYMENT_STATUS_LABEL[key], count: purchaseOrders.filter((po) => paymentStatusOf(po) === key).length,
          }))}
        />
      </HeroPanel>

      <div className="flex items-center gap-2">
        <SearchInput value={search} onChange={setSearch} placeholder="발주 제목, 번호, 공급처 검색" className="flex-1" />
        {payment && (
          <Button variant="ghost" className="h-11 shrink-0 text-blue-700 sm:h-9" onClick={() => setPayment(null)}>전체 보기</Button>
        )}
      </div>

      <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
        <PurchaseOrderTable
          orders={filtered}
          onRowClick={(po) => router.push(`/receiving/${po.id}`)}
          emptyMessage={query || payment ? '조건에 맞는 발주가 없습니다' : undefined}
        />
      </div>

      <CreatePurchaseOrderDialog
        open={showCreate}
        suppliers={suppliers}
        onClose={() => setShowCreate(false)}
        onCreated={() => router.refresh()}
      />
    </div>
  );
}
