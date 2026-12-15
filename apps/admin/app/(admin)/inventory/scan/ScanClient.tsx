'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, ScanBarcode, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Segmented } from '@/components/ui/segmented';
import DetailHeader from '@/components/DetailHeader';
import Panel from '@/components/Panel';
import StockLogTable from '@/components/StockLogTable';
import WarehouseLocationPicker from '@/components/WarehouseLocationPicker';
import { processBarcodeScan } from '@/actions/inventory';
import { cn } from '@/lib/utils';

interface LogItem {
  id: string;
  type: 'in' | 'out';
  quantity: number;
  memo: string | null;
  created_at: string;
  products: { name: string; barcode: string } | null;
}

interface Props {
  recentLogs: LogItem[];
}

interface ScanResult {
  success: boolean;
  message: string;
}

export default function ScanClient({ recentLogs }: Props) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const qtyRef = useRef<HTMLInputElement>(null);
  const memoRef = useRef<HTMLInputElement>(null);
  const salePriceRef = useRef<HTMLInputElement>(null);
  const [type, setType] = useState<'in' | 'out'>('in');
  const [warehouseId, setWarehouseId] = useState<string | null>(null);
  const [locationId, setLocationId] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<ScanResult | null>(null);
  const [isPending, startTransition] = useTransition();

  // 페이지 진입 시 자동 포커스
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  function submitScan() {
    const barcode = inputRef.current?.value.trim();
    if (!barcode || isPending) return;
    const quantity = parseInt(qtyRef.current?.value ?? '1', 10) || 1;
    const memo = memoRef.current?.value.trim() ?? '';
    const salePriceVal = salePriceRef.current?.value.trim() ?? '';
    const formData = new FormData();
    formData.set('barcode', barcode);
    formData.set('quantity', String(quantity));
    formData.set('type', type);
    formData.set('memo', memo);
    if (type === 'out' && salePriceVal) formData.set('sale_price', salePriceVal);
    if (warehouseId) formData.set('warehouse_id', warehouseId);
    if (locationId) formData.set('location_id', locationId);

    startTransition(async () => {
      const result = await processBarcodeScan(formData);

      if (result.error) {
        setLastResult({ success: false, message: result.error });
        if (result.error.includes('제품을 찾을 수 없습니다')) {
          toast.error(result.error, {
            duration: 8000,
            action: {
              label: '제품 추가',
              onClick: () => {
                window.open(`/products?newBarcode=${encodeURIComponent(barcode)}`, '_blank');
              },
            },
          });
        } else {
          toast.error(result.error);
        }
      } else {
        setLastResult({ success: true, message: result.message! });
        toast.success(result.message);
        router.refresh();
      }

      // 입력 초기화 후 재포커스
      if (memoRef.current) memoRef.current.value = '';
      if (salePriceRef.current) salePriceRef.current.value = '';
      if (inputRef.current) {
        inputRef.current.value = '';
        inputRef.current.focus();
      }
    });
  }

  const ResultIcon = lastResult?.success ? CheckCircle2 : XCircle;

  return (
    <div className="space-y-5">
      <DetailHeader backHref="/inventory" backLabel="재고 현황" title="바코드 스캔" meta="스캐너로 찍으면 바로 처리되고, 다음 바코드를 기다립니다." />

      <div className="grid gap-5 lg:grid-cols-[400px_minmax(0,1fr)]">
        <Panel className="self-start">
          <div className="space-y-4">
            <Segmented
              label="처리 구분"
              value={type}
              onChange={setType}
              options={[['in', '입고'], ['out', '출고']]}
              className="[&>button]:sm:flex-1"
            />

            <div className="space-y-1.5">
              <Label htmlFor="barcode">바코드</Label>
              <div className="relative">
                <ScanBarcode size={22} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-blue-700" />
                {/* 처리 중에도 커서를 잃지 않도록 disabled 대신 readOnly */}
                <Input
                  id="barcode"
                  ref={inputRef}
                  onKeyDown={(e) => { if (e.key === 'Enter') submitScan(); }}
                  placeholder="스캔하거나 직접 입력"
                  readOnly={isPending}
                  autoComplete="off"
                  className="h-14 rounded-xl pl-12 text-lg font-medium md:text-lg"
                />
              </div>
            </div>

            {lastResult && (
              <p
                role="status"
                className={cn(
                  'flex items-start gap-2 rounded-xl px-4 py-3 text-sm font-medium break-keep',
                  lastResult.success ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700',
                )}
              >
                <ResultIcon size={18} className="mt-px shrink-0" />
                {lastResult.message}
              </p>
            )}

            <div className="grid grid-cols-[88px_minmax(0,1fr)] gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="quantity">수량</Label>
                <Input id="quantity" ref={qtyRef} type="number" min={1} defaultValue={1} disabled={isPending} className="h-11 text-right sm:h-9" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="memo">비고</Label>
                <Input id="memo" ref={memoRef} placeholder="선택 사항" disabled={isPending} className="h-11 sm:h-9" />
              </div>
            </div>

            {type === 'out' && (
              <div className="space-y-1.5">
                <Label htmlFor="sale_price">판매가 (원)</Label>
                <Input id="sale_price" ref={salePriceRef} type="number" min={0} placeholder="손익 계산에 쓰입니다" disabled={isPending} className="h-11 sm:h-9" />
              </div>
            )}

            {type === 'in' && (
              <WarehouseLocationPicker
                warehouseId={warehouseId}
                locationId={locationId}
                onWarehouseChange={setWarehouseId}
                onLocationChange={setLocationId}
              />
            )}

            <Button onClick={submitScan} disabled={isPending} className="h-11 w-full">
              {isPending ? '처리 중...' : `${type === 'in' ? '입고' : '출고'} 처리`}
            </Button>
          </div>
        </Panel>

        <Panel title="최근 처리" flush className="self-start">
          <StockLogTable logs={recentLogs} showProduct emptyMessage="처리 이력이 없습니다" />
        </Panel>
      </div>
    </div>
  );
}
