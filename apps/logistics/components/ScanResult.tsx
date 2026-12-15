import { CheckCircle2, XCircle } from 'lucide-react';

interface ScanResultProps {
  status: 'idle' | 'success' | 'error';
  message: string;
}

/** 방금 스캔이 됐는지 안 됐는지. 멀리서도 색으로 구분되게 크게 보인다. */
export default function ScanResult({ status, message }: ScanResultProps) {
  return (
    <div aria-live="assertive">
      {status !== 'idle' && (
        <div className={`flex items-center gap-3 rounded-xl px-4 py-3.5 text-base font-semibold break-keep ${status === 'success' ? 'bg-emerald-700' : 'bg-red-700'}`}>
          {status === 'success' ? <CheckCircle2 size={24} className="flex-shrink-0" /> : <XCircle size={24} className="flex-shrink-0" />}
          <span className="min-w-0 whitespace-pre-line [overflow-wrap:anywhere]">{message}</span>
        </div>
      )}
    </div>
  );
}
