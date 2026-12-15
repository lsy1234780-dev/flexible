'use client';

import { Pencil, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import InfoRows from '@/components/InfoRows';
import Panel from '@/components/Panel';
import { getChildType, getLocationTypeLabel } from '@/lib/warehouseUtils';
import type { WarehouseLocation } from '@/types/database';

interface Props {
  location: WarehouseLocation;
  disabled: boolean;
  onAddChild: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

/** 고른 위치의 정보와 할 수 있는 일. */
export default function LocationInfoPanel({ location, disabled, onAddChild, onEdit, onDelete }: Props) {
  const childType = getChildType(location.type);
  return (
    <Panel
      title={location.name}
      caption={getLocationTypeLabel(location.type)}
      action={
        <div className="flex flex-wrap gap-2">
          {childType && (
            <Button variant="outline" size="sm" className="h-11 sm:h-8" onClick={onAddChild} disabled={disabled}>
              <Plus size={15} /> {getLocationTypeLabel(childType)} 추가
            </Button>
          )}
          <Button variant="outline" size="sm" className="h-11 sm:h-8" onClick={onEdit} disabled={disabled}><Pencil size={14} /> 수정</Button>
          <Button variant="outline" size="sm" className="h-11 text-red-700 hover:bg-red-50 hover:text-red-700 sm:h-8" onClick={onDelete} disabled={disabled}>
            <Trash2 size={14} /> 삭제
          </Button>
        </div>
      }
    >
      <InfoRows
        rows={[
          { label: '경로', value: location.full_path },
          { label: '코드', value: location.code },
          { label: '설명', value: location.description },
        ]}
      />
    </Panel>
  );
}
