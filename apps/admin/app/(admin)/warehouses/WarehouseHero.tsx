import HeroPanel from '@/components/HeroPanel';
import type { Warehouse } from '@/types/database';
import { getWarehouseTypeLabel } from './warehouseTypes';

interface Props {
  warehouse: Warehouse;
  locationCount: number;
}

/** 창고 하나의 요약. 면적을 적지 않았으면 위치 수를 앞세운다. */
export default function WarehouseHero({ warehouse, locationCount }: Props) {
  const { usable_area, total_area, manager_name, manager_contact, address, warehouse_type, memo } = warehouse;
  const facts = [
    { label: '유형', value: getWarehouseTypeLabel(warehouse_type) },
    { label: '주소', value: address },
    { label: '관리자', value: [manager_name, manager_contact].filter(Boolean).join(', ') },
    { label: '메모', value: memo },
  ].filter((fact) => fact.value);

  return (
    <HeroPanel
      label={usable_area ? '사용 가능 면적' : '등록된 위치'}
      headline={usable_area ? `${usable_area.toLocaleString()}m²` : `${locationCount}곳`}
      note={[total_area && `총 면적 ${total_area.toLocaleString()}m²`, usable_area && `위치 ${locationCount}곳`].filter(Boolean).join(', ') || undefined}
    >
      <dl className="grid gap-x-10 gap-y-2 text-sm sm:grid-cols-[repeat(2,auto)]">
        {facts.map((fact) => (
          <div key={fact.label} className="flex gap-3">
            <dt className="w-12 shrink-0 text-blue-200">{fact.label}</dt>
            <dd className="min-w-0 break-keep">{fact.value}</dd>
          </div>
        ))}
      </dl>
    </HeroPanel>
  );
}
