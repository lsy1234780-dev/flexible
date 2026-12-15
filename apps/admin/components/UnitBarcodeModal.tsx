'use client';

import { useState, useEffect, useRef, useTransition } from 'react';
import { toast } from 'sonner';
import { Download, Printer, Pencil, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { updateUnitBarcode } from '@/actions/products';
import ModalBase from './ModalBase';

interface Props {
  open: boolean;
  onClose: () => void;
  serialId: string;
  currentBarcode: string | null;
  productName: string;
  onSaved: () => void;
  /** 모달 제목 (기본: "바코드 정보") */
  title?: string;
  /** 필드 라벨 (기본: "바코드") */
  label?: string;
  /** 입력 placeholder (기본: "비워두면 바코드 제거") */
  placeholder?: string;
  /** 커스텀 저장 함수 — 미지정 시 updateUnitBarcode 사용 */
  onSave?: (serialId: string, value: string) => Promise<{ error?: string; success?: boolean }>;
}

export default function UnitBarcodeModal({
  open,
  onClose,
  serialId,
  currentBarcode,
  productName,
  onSaved,
  title: modalTitle = '바코드 정보',
  label = '바코드',
  placeholder = '비워두면 바코드 제거',
  onSave,
}: Props) {
  const [isPending, startTransition] = useTransition();
  const [editing, setEditing] = useState(false);
  const [inputValue, setInputValue] = useState(currentBarcode ?? '');
  const [displayBarcode, setDisplayBarcode] = useState(currentBarcode ?? '');
  const svgRef = useRef<SVGSVGElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // 다이얼로그 열릴 때 초기화
  useEffect(() => {
    if (open) {
      setDisplayBarcode(currentBarcode ?? '');
      setInputValue(currentBarcode ?? '');
      setEditing(false);
    }
  }, [open, currentBarcode]);

  // 바코드 SVG 렌더링 (debounce)
  const barcodeValue = editing ? inputValue : displayBarcode;
  useEffect(() => {
    if (!open) return;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      const value = barcodeValue.trim();
      if (!value || !svgRef.current) {
        if (svgRef.current) svgRef.current.innerHTML = '';
        return;
      }
      import('jsbarcode').then((mod) => {
        if (svgRef.current) {
          try {
            mod.default(svgRef.current, value, {
              format: 'CODE128',
              width: 2,
              height: 80,
              displayValue: true,
              fontSize: 14,
              margin: 10,
            });
          } catch {
            svgRef.current.innerHTML = '';
          }
        }
      });
    }, 300);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [barcodeValue, open]);

  function startEditing() {
    setInputValue(displayBarcode);
    setEditing(true);
    setTimeout(() => inputRef.current?.focus(), 50);
  }

  function handleConfirmEdit() {
    const newValue = inputValue.trim();
    const saveFn = onSave ?? updateUnitBarcode;
    startTransition(async () => {
      const result = await saveFn(serialId, newValue);
      if (result.error) {
        toast.error(result.error);
      } else {
        toast.success(`${label} 저장 완료`);
        setDisplayBarcode(newValue || '');
        setEditing(false);
        onSaved();
      }
    });
  }

  function handleDownload() {
    if (!svgRef.current || !barcodeValue.trim()) return;
    const svgData = new XMLSerializer().serializeToString(svgRef.current);
    const blob = new Blob([svgData], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `barcode_${barcodeValue.trim()}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handlePrint() {
    if (!svgRef.current || !barcodeValue.trim()) return;
    const svgData = new XMLSerializer().serializeToString(svgRef.current);
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;
    printWindow.document.write(`
      <html><head><title>${productName} 바코드</title></head>
      <body style="margin:0;display:flex;flex-direction:column;align-items:center;padding:20px;font-family:sans-serif;">
        <p style="margin-bottom:8px;font-size:14px;color:#333;">${productName}</p>
        ${svgData}
        <script>window.onload=()=>{window.print();window.close();}<\/script>
      </body></html>
    `);
    printWindow.document.close();
  }

  const hasBarcode = barcodeValue.trim().length > 0;

  return (
    <ModalBase
      open={open}
      onClose={onClose}
      title={modalTitle}
      footer={
        <>
          <Button className="h-11 flex-1 sm:h-9" variant="outline" onClick={handleDownload} disabled={!hasBarcode}>
            <Download size={14} />
            SVG 저장
          </Button>
          <Button className="h-11 flex-1 sm:h-9" onClick={handlePrint} disabled={!hasBarcode}>
            <Printer size={14} />
            프린트
          </Button>
        </>
      }
    >
      <div className="flex flex-col items-center gap-4">
        {hasBarcode ? (
          <svg ref={svgRef} />
        ) : (
          <div className="flex justify-center items-center min-h-[100px]">
            <span className="text-sm text-gray-500">{label} 없음</span>
          </div>
        )}

        {editing ? (
          <div className="flex items-center gap-2 w-full">
            <span className="shrink-0 text-sm text-gray-600">{label}</span>
            <Input
              ref={inputRef}
              type="text"
              aria-label={label}
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') handleConfirmEdit(); }}
              placeholder={placeholder}
              className="h-11 flex-1 sm:h-9"
            />
            <button
              type="button"
              onClick={handleConfirmEdit}
              disabled={isPending}
              aria-label="저장"
              className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-emerald-700 hover:bg-emerald-50 disabled:opacity-50 sm:h-9 sm:w-9"
            >
              <Check size={16} />
            </button>
          </div>
        ) : (
          <p className="flex items-center gap-1 text-sm text-gray-600">
            {label} {displayBarcode ? <span className="font-medium text-gray-900">{displayBarcode}</span> : '없음'}
            <button
              type="button"
              onClick={startEditing}
              aria-label={`${label} 고치기`}
              className="grid h-11 w-11 place-items-center rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-900 sm:h-8 sm:w-8"
            >
              <Pencil size={14} />
            </button>
          </p>
        )}
      </div>
    </ModalBase>
  );
}
