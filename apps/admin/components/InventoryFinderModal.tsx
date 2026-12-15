'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Search, MapPin } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { searchInventoryLocation } from '@/actions/warehouses';
import { SERIAL_STATUS_LABEL, SERIAL_STATUS_VARIANT } from '@/lib/serialStatus';
import type { SerialStatus } from '@/types/database';

interface SearchResult {
  id: string;
  serial_number: number | null;
  unit_barcode: string | null;
  manufacturer_serial: string | null;
  status: SerialStatus;
  products: { id: string; name: string; barcode: string } | null;
  warehouses: { id: string; name: string; code: string } | null;
  warehouse_locations: { id: string; name: string; code: string; full_path: string } | null;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function InventoryFinderModal({ open, onOpenChange }: Props) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searched, setSearched] = useState(false);
  const [isPending, startTransition] = useTransition();

  function handleSearch() {
    if (!query.trim()) return;
    startTransition(async () => {
      const data = await searchInventoryLocation(query);
      setResults(data as unknown as SearchResult[]);
      setSearched(true);
    });
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSearch();
    }
  }

  function handleClose() {
    onOpenChange(false);
    setQuery('');
    setResults([]);
    setSearched(false);
  }

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-lg max-h-[80vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>재고 위치 찾기</DialogTitle>
        </DialogHeader>

        {/* 검색 입력 */}
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="시리얼, 개별 바코드 입력"
              className="h-11 pl-9 sm:h-9"
              aria-label="시리얼 또는 개별 바코드"
              autoFocus
            />
          </div>
          <Button className="h-11 shrink-0 sm:h-9" onClick={handleSearch} disabled={isPending || !query.trim()}>
            {isPending ? '찾는 중...' : '찾기'}
          </Button>
        </div>

        {/* 결과 */}
        <div className="flex-1 overflow-y-auto min-h-0">
          {!searched && (
            <div className="py-8 text-center text-sm text-gray-500">
              시리얼이나 바코드를 넣으면 어느 창고에 있는지 알려줍니다
            </div>
          )}

          {searched && results.length === 0 && (
            <div className="py-8 text-center text-sm text-gray-500">
              검색 결과가 없습니다
            </div>
          )}

          {results.length > 0 && (
            <>
              <p className="pb-2 text-[13px] text-gray-500">{results.length}건 찾음</p>
              <ul className="-mx-2 divide-y divide-gray-100">
                {results.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => {
                        if (!item.products?.id) return;
                        handleClose();
                        router.push(`/products/${item.products.id}`);
                      }}
                      className="w-full rounded-lg px-2 py-3 text-left hover:bg-[#f5f7fb]"
                    >
                      <span className="flex items-center gap-1.5 text-sm font-semibold text-gray-900">
                        <MapPin size={15} className="shrink-0 text-blue-700" />
                        <span className="min-w-0 truncate">
                          {item.warehouses
                            ? [item.warehouses.name, item.warehouse_locations?.full_path || item.warehouse_locations?.name].filter(Boolean).join(' > ')
                            : '위치가 정해지지 않았습니다'}
                        </span>
                      </span>
                      <span className="mt-1 flex items-center gap-2 text-sm text-gray-700">
                        <span className="min-w-0 truncate">{item.products?.name ?? '-'}</span>
                        <Badge variant={SERIAL_STATUS_VARIANT[item.status]}>{SERIAL_STATUS_LABEL[item.status]}</Badge>
                      </span>
                      <span className="mt-0.5 block truncate text-[13px] text-gray-500">
                        {[item.manufacturer_serial && `시리얼 ${item.manufacturer_serial}`, `바코드 ${item.unit_barcode || item.products?.barcode || '없음'}`].filter(Boolean).join(', ')}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
