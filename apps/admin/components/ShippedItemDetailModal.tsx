'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import dayjs from 'dayjs';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import WarrantyBadge from '@/components/WarrantyBadge';
import { getShippedItemDetail } from '@/actions/products';
import { SERIAL_STATUS_LABEL } from '@/lib/serialStatus';
import { cn } from '@/lib/utils';
import { getWarranty } from '@/lib/warranty';
import type { SerialStatus } from '@/types/database';

type DetailItem = Awaited<ReturnType<typeof getShippedItemDetail>>;

interface Inventory {
  serial_number: number | null;
  unit_barcode: string | null;
  manufacturer_serial: string | null;
  status: string;
}

interface Shipment {
  shipped_at: string | null;
  packed_at: string | null;
  completed_at: string | null;
  orders: {
    id: string;
    order_number: string | null;
    confirmed_at: string | null;
    confirmed_by: string | null;
    notes: string | null;
    companies: {
      name: string;
      contact_name: string | null;
      contact_phone: string | null;
      contact_email: string | null;
      contact_position: string | null;
    } | null;
    quotations: { id: string; number: string; issued_at: string | null; issued_by: string | null }[] | null;
  } | null;
}

interface Props {
  id: string;
  onClose: () => void;
}

const formatDate = (date: string | null | undefined) => (date ? dayjs(date).format('YYYY.MM.DD') : null);

/** 값이 있는 줄만 보인다. 모두 비면 칸째 빠진다. */
function Section({ title, rows }: { title: string; rows: [string, React.ReactNode][] }) {
  const filled = rows.filter(([, value]) => value);
  if (filled.length === 0) return null;
  return (
    <section className="border-t border-gray-100 pt-4">
      <h3 className="mb-2.5 text-sm font-semibold text-gray-900">{title}</h3>
      <dl className="space-y-2 text-sm">
        {filled.map(([label, value]) => (
          <div key={label} className="flex gap-3">
            <dt className="w-20 shrink-0 text-[13px] leading-5 text-gray-500">{label}</dt>
            <dd className="min-w-0 flex-1 break-words text-gray-900">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** 출고된 물건 하나의 보증, 업체, 수주, 견적서. */
export default function ShippedItemDetailModal({ id, onClose }: Props) {
  // undefined면 아직 불러오는 중
  const [detail, setDetail] = useState<DetailItem | null | undefined>(undefined);

  useEffect(() => {
    let stale = false;
    getShippedItemDetail(id)
      .then((data) => { if (!stale) setDetail(data); })
      .catch(() => { if (!stale) setDetail(null); });
    return () => { stale = true; };
  }, [id]);

  const inv = (detail?.inventory_items ?? null) as unknown as Inventory | null;
  const product = (detail?.products ?? null) as unknown as { id: string; name: string; barcode: string } | null;
  const shipment = (detail?.shipments ?? null) as unknown as Shipment | null;
  const order = shipment?.orders ?? null;
  const company = order?.companies ?? null;
  const quotation = order?.quotations?.[0] ?? null;
  const shippedAt = shipment?.shipped_at ?? shipment?.completed_at ?? null;
  const pdfUrl = quotation && `/api/quotations/${quotation.id}/pdf`;

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className={cn('max-h-[calc(100dvh-2rem)] grid-cols-1 gap-0 overflow-hidden p-0', quotation ? 'sm:max-w-lg lg:max-w-5xl lg:grid-cols-[360px_minmax(0,1fr)]' : 'sm:max-w-lg')}>
        <div className="max-h-[calc(100dvh-2rem)] min-w-0 space-y-4 overflow-y-auto p-6">
          <div className="pr-8">
            <DialogTitle className="text-left text-lg leading-snug font-semibold">{product?.name ?? '출고 상세'}</DialogTitle>
            {product && <p className="mt-0.5 text-[13px] text-gray-500 tabular-nums">{product.barcode}</p>}
          </div>

          {!detail ? (
            <p className="py-12 text-center text-sm text-gray-500">{detail === undefined ? '불러오는 중...' : '내용을 찾을 수 없습니다'}</p>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <WarrantyBadge shippedAt={shippedAt} />
                {shippedAt && <span className="text-[13px] text-gray-500 tabular-nums">{getWarranty(shippedAt).expiresAt}까지</span>}
              </div>
              <Section
                title="제품"
                rows={[
                  ['개별 바코드', inv?.unit_barcode ?? (inv?.serial_number != null ? `${inv.serial_number}번` : null)],
                  ['제조사 시리얼', inv?.manufacturer_serial],
                  ['상태', inv && (SERIAL_STATUS_LABEL[inv.status as SerialStatus] ?? inv.status)],
                ]}
              />
              <Section
                title="납품 업체"
                rows={[
                  ['업체', company?.name],
                  ['담당자', [company?.contact_name, company?.contact_position].filter(Boolean).join(' ')],
                  ['연락처', company?.contact_phone && <a href={`tel:${company.contact_phone}`} className="text-blue-700 hover:underline">{company.contact_phone}</a>],
                  ['이메일', company?.contact_email && <a href={`mailto:${company.contact_email}`} className="text-blue-700 hover:underline">{company.contact_email}</a>],
                ]}
              />
              <Section
                title="수주와 출고"
                rows={[
                  ['수주번호', order?.order_number && <Link href={`/orders/${order.id}`} className="text-blue-700 hover:underline">{order.order_number}</Link>],
                  ['확정', [formatDate(order?.confirmed_at), order?.confirmed_by].filter(Boolean).join(', ')],
                  ['포장', formatDate(shipment?.packed_at)],
                  ['출고', formatDate(shipment?.shipped_at)],
                  ['배송 완료', formatDate(shipment?.completed_at)],
                  ['메모', order?.notes],
                ]}
              />
              {quotation && pdfUrl && (
                <>
                  <Section title="견적서" rows={[['번호', quotation.number], ['발행', [formatDate(quotation.issued_at), quotation.issued_by].filter(Boolean).join(', ')]]} />
                  <Button asChild variant="outline" className="h-11 w-full sm:h-9"><a href={pdfUrl} download><Download size={16} /> 견적서 내려받기</a></Button>
                </>
              )}
            </>
          )}
        </div>

        {pdfUrl && (
          <iframe src={`${pdfUrl}?inline`} title={`견적서 ${quotation.number}`} className="hidden h-[min(720px,calc(100dvh-2rem))] w-full border-l border-gray-100 bg-[#f7f9fc] lg:block" />
        )}
      </DialogContent>
    </Dialog>
  );
}
