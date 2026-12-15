'use client';

import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { processBarcodeScan } from '@/actions/inventory';
import { useRouter } from 'next/navigation';
import BarcodeField from '@/components/BarcodeField';
import ScanResult from '@/components/ScanResult';

type ResultStatus = 'idle' | 'success' | 'error';

export default function ScanPage() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const qtyRef = useRef<HTMLInputElement>(null);
  const memoRef = useRef<HTMLInputElement>(null);
  const [type, setType] = useState<'in' | 'out'>('in');
  const [status, setStatus] = useState<ResultStatus>('idle');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  async function submit(barcode: string) {
    if (loading) return;
    const qty = parseInt(qtyRef.current?.value ?? '1', 10) || 1;
    const memo = memoRef.current?.value.trim() ?? '';
    const fd = new FormData();
    fd.set('barcode', barcode);
    fd.set('quantity', String(qty));
    fd.set('type', type);
    fd.set('memo', memo);

    setLoading(true);
    setStatus('idle');

    const result = await processBarcodeScan(fd);
    setLoading(false);

    if (result.error) {
      setStatus('error');
      setMessage(result.error);
      if (result.error.includes('제품을 찾을 수 없습니다')) {
        toast.error('등록되지 않은 바코드입니다');
      }
    } else {
      setStatus('success');
      setMessage(result.message!);
      router.refresh();
    }

    if (memoRef.current) memoRef.current.value = '';
    if (inputRef.current) {
      inputRef.current.value = '';
      inputRef.current.focus();
    }

    setTimeout(() => setStatus('idle'), 3000);
  }

  const isIn = type === 'in';

  return (
    <form
      className="mx-auto flex min-h-full max-w-2xl flex-col gap-5 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        const barcode = inputRef.current?.value.trim();
        if (barcode) submit(barcode);
      }}
    >
      <div>
        <h1 className="text-xl font-semibold">수동 입출고</h1>
        <p className="mt-0.5 text-sm break-keep text-soft">지시서 없이 재고를 바로 늘리거나 줄입니다.</p>
      </div>

      <div role="group" aria-label="입고인지 출고인지" className="grid grid-cols-2 gap-1 rounded-xl bg-deep p-1">
        <button type="button" aria-pressed={isIn} onClick={() => setType('in')} className={`h-14 rounded-lg text-lg font-semibold transition-colors ${isIn ? 'bg-blue-600' : 'text-soft active:text-white'}`}>입고</button>
        <button type="button" aria-pressed={!isIn} onClick={() => setType('out')} className={`h-14 rounded-lg text-lg font-semibold transition-colors ${isIn ? 'text-soft active:text-white' : 'bg-orange-700'}`}>출고</button>
      </div>

      {/* 스캐너의 Enter로는 처리하지 않는다 — 수량을 확인하고 아래 버튼을 눌러야 한다 */}
      <BarcodeField inputRef={inputRef} onScan={() => {}} />
      <ScanResult status={status} message={message} />

      <div className="grid grid-cols-[7rem_1fr] gap-3">
        <div>
          <label htmlFor="scan-qty" className="mb-1.5 block text-sm text-soft">수량</label>
          <input id="scan-qty" ref={qtyRef} type="number" inputMode="numeric" min={1} defaultValue={1} disabled={loading} onKeyDown={blockEnter} className={`${FIELD} px-3 text-center text-xl font-semibold tabular-nums`} />
        </div>
        <div className="min-w-0">
          <label htmlFor="scan-memo" className="mb-1.5 block text-sm text-soft">비고 (선택)</label>
          <input id="scan-memo" ref={memoRef} type="text" disabled={loading} onKeyDown={blockEnter} className={`${FIELD} px-4 text-base`} />
        </div>
      </div>

      <button type="submit" disabled={loading} className={`mt-auto h-16 flex-none rounded-xl text-xl font-semibold transition-colors disabled:opacity-60 ${isIn ? 'bg-blue-600 active:bg-blue-700' : 'bg-orange-700 active:bg-orange-800'}`}>
        {loading ? '처리 중...' : isIn ? '입고 처리' : '출고 처리'}
      </button>
    </form>
  );
}

const FIELD = 'h-14 w-full rounded-xl border-2 border-line bg-surface focus:border-blue-400 focus:outline-none';

function blockEnter(e: React.KeyboardEvent) {
  if (e.key === 'Enter') e.preventDefault();
}
