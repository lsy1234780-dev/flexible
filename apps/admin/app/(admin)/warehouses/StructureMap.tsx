'use client';

import { Warehouse as WarehouseIcon } from 'lucide-react';
import { getLocationTypeLabel } from '@/lib/warehouseUtils';
import { cn } from '@/lib/utils';
import type { Warehouse } from '@/types/database';
import type { LocationNode } from './warehouseTypes';

interface Props {
  warehouse: Warehouse;
  nodes: LocationNode[];
  /** null이면 창고 자체를 고른 상태 */
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}

const LINE = 'bg-[#c9d3e6]';

function PlaceCard({ node, selected, onSelect }: { node: LocationNode; selected: boolean; onSelect: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={cn(
        'w-32 shrink-0 rounded-xl border px-3 py-2 text-left transition-colors',
        selected ? 'border-primary bg-primary text-white' : 'border-gray-200 bg-white text-gray-900 hover:border-blue-300 hover:bg-blue-50/50',
      )}
    >
      <span className="block truncate text-sm font-medium">{node.name}</span>
      <span className={cn('mt-0.5 block truncate text-[13px]', selected ? 'text-blue-200' : 'text-gray-500')}>
        {getLocationTypeLabel(node.type)} {node.code}
      </span>
    </button>
  );
}

function Branch({ nodes, selectedId, onSelect }: Pick<Props, 'nodes' | 'selectedId' | 'onSelect'>) {
  return (
    <div className="inline-flex flex-col">
      {nodes.map((node, i) => (
        <div key={node.id} className="flex items-stretch">
          {/* 형제를 잇는 세로선은 첫째 위쪽과 막내 아래쪽에서 끊는다 */}
          <div aria-hidden className="flex w-5 shrink-0 flex-col">
            <span className={cn('w-px flex-1', i > 0 && LINE)} />
            <span className={cn('h-px w-full shrink-0', LINE)} />
            <span className={cn('w-px flex-1', i < nodes.length - 1 && LINE)} />
          </div>
          <div className="flex items-center py-1.5">
            <PlaceCard node={node} selected={selectedId === node.id} onSelect={() => onSelect(node.id)} />
            {node.children.length > 0 && (
              <>
                <span aria-hidden className={cn('h-px w-5 shrink-0', LINE)} />
                <Branch nodes={node.children} selectedId={selectedId} onSelect={onSelect} />
              </>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

/** 창고에서 칸까지 왼쪽에서 오른쪽으로 펼친 구조도. */
export default function StructureMap({ warehouse, nodes, selectedId, onSelect }: Props) {
  return (
    <div className="inline-flex items-center">
      <button
        type="button"
        aria-pressed={selectedId === null}
        onClick={() => onSelect(null)}
        className={cn(
          'w-36 shrink-0 rounded-xl border px-3 py-3 text-left transition-colors',
          selectedId === null ? 'border-primary bg-primary text-white' : 'border-gray-200 bg-white text-gray-900 hover:border-blue-300 hover:bg-blue-50/50',
        )}
      >
        <WarehouseIcon size={18} className={selectedId === null ? 'text-sky-300' : 'text-blue-700'} />
        <span className="mt-2 block text-sm font-semibold break-keep">{warehouse.name}</span>
        <span className={cn('mt-0.5 block text-[13px]', selectedId === null ? 'text-blue-200' : 'text-gray-500')}>{warehouse.code}</span>
      </button>
      {nodes.length > 0 && (
        <>
          <span aria-hidden className={cn('h-px w-5 shrink-0', LINE)} />
          <Branch nodes={nodes} selectedId={selectedId} onSelect={onSelect} />
        </>
      )}
    </div>
  );
}
