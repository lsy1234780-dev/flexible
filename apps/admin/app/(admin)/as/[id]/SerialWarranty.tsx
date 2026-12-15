'use client';

import { useEffect, useState } from 'react';
import WarrantyBadge from '@/components/WarrantyBadge';
import { getWarrantyBySerial } from '@/actions/asRequests';

/** 시리얼로 출고 기록을 찾아 남은 보증을 보여준다. */
export default function SerialWarranty({ serial }: { serial: string }) {
  // undefined면 아직 찾는 중
  const [shippedAt, setShippedAt] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    let stale = false;
    getWarrantyBySerial(serial)
      .then((result) => { if (!stale) setShippedAt(result?.shippedAt ?? null); })
      .catch(() => { if (!stale) setShippedAt(null); });
    return () => { stale = true; };
  }, [serial]);

  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <span className="tabular-nums">{serial}</span>
      {shippedAt === undefined
        ? <span className="text-[13px] text-gray-500">보증 확인 중...</span>
        : <WarrantyBadge shippedAt={shippedAt} unknownLabel="보증 대상 아님" />}
    </span>
  );
}
