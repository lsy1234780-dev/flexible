import { ScanBarcode } from 'lucide-react';

interface BarcodeFieldProps {
  inputRef: React.RefObject<HTMLInputElement | null>;
  onScan: (barcode: string) => void;
}

/** 스캐너가 글자를 넣고 Enter를 보내는 칸. 손으로 쳐도 된다. */
export default function BarcodeField({ inputRef, onScan }: BarcodeFieldProps) {
  return (
    <div className="relative">
      <ScanBarcode size={22} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-soft" />
      <input
        ref={inputRef}
        type="text"
        aria-label="바코드"
        placeholder="바코드를 스캔하세요"
        autoComplete="off"
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return;
          e.preventDefault();
          onScan(e.currentTarget.value);
        }}
        className="h-14 w-full rounded-xl border-2 border-line bg-surface pr-4 pl-12 text-lg placeholder:text-soft focus:border-blue-400 focus:outline-none"
      />
    </div>
  );
}
