import type { WarehouseLocation } from '@/types/database';

export const WAREHOUSE_TYPES: { value: string; label: string }[] = [
  { value: 'general', label: '일반' },
  { value: 'cold', label: '냉장' },
  { value: 'frozen', label: '냉동' },
  { value: 'hazardous', label: '위험물' },
  { value: 'outdoor', label: '야외' },
];

export function getWarehouseTypeLabel(type: string): string {
  return WAREHOUSE_TYPES.find((t) => t.value === type)?.label ?? type;
}

export interface LocationNode extends WarehouseLocation {
  children: LocationNode[];
}

export function countLocations(nodes: LocationNode[]): number {
  return nodes.reduce((sum, node) => sum + 1 + countLocations(node.children), 0);
}

export function findLocation(nodes: LocationNode[], id: string | null): LocationNode | null {
  if (!id) return null;
  for (const node of nodes) {
    if (node.id === id) return node;
    const found = findLocation(node.children, id);
    if (found) return found;
  }
  return null;
}
