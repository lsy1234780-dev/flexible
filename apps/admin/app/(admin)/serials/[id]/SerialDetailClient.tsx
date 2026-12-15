'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import DetailHeader from '@/components/DetailHeader';
import HeroCounts from '@/components/HeroCounts';
import HeroPanel from '@/components/HeroPanel';
import SerialTable, { type SerialFilter } from '@/components/serials/SerialTable';
import { formatProductSize } from '@/lib/productSize';
import { SERIAL_STATUSES, SERIAL_STATUS_LABEL } from '@/lib/serialStatus';

interface Product {
  id: string;
  name: string;
  barcode: string;
  base_stock: number;
  width_cm: number | null;
  height_cm: number | null;
  depth_cm: number | null;
  weight_kg: number | null;
  categories: { id: string; name: string } | null;
}

interface Props {
  product: Product;
  statusCounts: Record<string, number>;
}

export default function SerialDetailClient({ product, statusCounts }: Props) {
  const router = useRouter();
  const [status, setStatus] = useState<SerialFilter>('all');

  const total = Object.values(statusCounts).reduce((sum, count) => sum + count, 0);
  const size = formatProductSize(product);
  const meta = [
    `바코드 ${product.barcode}`,
    size && `규격 ${size}`,
    product.weight_kg != null && `무게 ${product.weight_kg}kg`,
  ].filter(Boolean).join(', ');

  return (
    <div className="space-y-5">
      <DetailHeader backHref="/serials" backLabel="시리얼 관리" title={product.name} meta={meta} />

      <HeroPanel
        label="등록된 시리얼"
        headline={`${total.toLocaleString()}건`}
        note={`현재고 ${product.base_stock.toLocaleString()}개`}
      >
        <HeroCounts
          label="시리얼 상태"
          value={status === 'all' ? null : status}
          onSelect={(next) => setStatus(next === status ? 'all' : next)}
          items={SERIAL_STATUSES.map((key) => ({ key, label: SERIAL_STATUS_LABEL[key], count: statusCounts[key] ?? 0 }))}
        />
      </HeroPanel>

      <SerialTable
        productId={product.id}
        productName={product.name}
        productBarcode={product.barcode}
        status={status}
        onStatusChange={setStatus}
        pageSize={50}
        keepExistingBarcodes
        onChanged={() => router.refresh()}
      />
    </div>
  );
}
