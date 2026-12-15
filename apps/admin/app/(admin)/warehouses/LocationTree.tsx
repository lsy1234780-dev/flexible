'use client';

import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { getLocationTypeLabel } from '@/lib/warehouseUtils';
import { cn } from '@/lib/utils';
import type { LocationNode } from './warehouseTypes';

interface Props {
  nodes: LocationNode[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}

function idsWithChildren(nodes: LocationNode[]): string[] {
  return nodes.flatMap((node) => (node.children.length > 0 ? [node.id, ...idsWithChildren(node.children)] : []));
}

/** 창고 안 위치를 들여쓴 목록으로 보여준다. 고른 위치를 다시 누르면 풀린다. */
export default function LocationTree({ nodes, selectedId, onSelect }: Props) {
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const parents = idsWithChildren(nodes);
  const allCollapsed = parents.length > 0 && parents.every((id) => collapsed.has(id));

  function toggle(id: string) {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function renderNodes(list: LocationNode[], depth: number): React.ReactNode {
    return list.map((node) => {
      const hasChildren = node.children.length > 0;
      const isOpen = !collapsed.has(node.id);
      const selected = node.id === selectedId;
      return (
        <li key={node.id}>
          <div
            className={cn('flex items-center rounded-lg', selected ? 'bg-primary text-white' : 'text-gray-900 hover:bg-[#f5f7fb]')}
            style={{ paddingLeft: depth * 18 }}
          >
            {hasChildren ? (
              <button
                type="button"
                onClick={() => toggle(node.id)}
                aria-expanded={isOpen}
                aria-label={`${node.name} ${isOpen ? '접기' : '펼치기'}`}
                className="grid h-11 w-8 shrink-0 place-items-center sm:h-9"
              >
                <ChevronRight size={15} className={cn('transition-transform', isOpen && 'rotate-90', selected ? 'text-blue-200' : 'text-gray-500')} />
              </button>
            ) : (
              <span className="w-8 shrink-0" />
            )}
            <button
              type="button"
              aria-pressed={selected}
              onClick={() => onSelect(selected ? null : node.id)}
              className="flex min-h-11 min-w-0 flex-1 items-center gap-2 pr-3 text-left text-sm sm:min-h-9"
            >
              <span className={cn('min-w-0 truncate', depth === 0 && 'font-semibold')}>{node.name}</span>
              <span className={cn('shrink-0 text-[13px]', selected ? 'text-blue-200' : 'text-gray-500')}>{node.code}</span>
              <span className={cn('ml-auto shrink-0 text-[13px]', selected ? 'text-blue-200' : 'text-gray-500')}>{getLocationTypeLabel(node.type)}</span>
            </button>
          </div>
          {hasChildren && isOpen && <ul>{renderNodes(node.children, depth + 1)}</ul>}
        </li>
      );
    });
  }

  return (
    <div>
      <ul className="-mx-2">{renderNodes(nodes, 0)}</ul>
      {parents.length > 0 && (
        <button
          type="button"
          onClick={() => setCollapsed(allCollapsed ? new Set() : new Set(parents))}
          className="mt-2 min-h-11 text-[13px] font-medium text-blue-700 hover:underline sm:min-h-8"
        >
          {allCollapsed ? '모두 펼치기' : '모두 접기'}
        </button>
      )}
    </div>
  );
}
