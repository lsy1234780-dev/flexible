'use client';

// 부재 표시 공용 UI — 채팅(/chat)과 미니채팅 위젯이 같이 쓴다.
// PresenceBadge: 이름 옆에 붙는 작은 칩 (휴가=자동, 자리비움/외근=본인 설정).
// MyStatusControl: 내 상태 설정 버튼 + 드롭다운 (프리셋 + 직접 입력 + 해제).

import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { toast } from 'sonner';
import { CircleMinus, TreePalm } from 'lucide-react';
import { cn } from '@/lib/utils';
import { getMyStatus, setMyStatus, clearMyStatus, type PresenceInfo, type PresenceKind } from '@/actions/presence';

// 상태별 톤 — 출근(초록 점), 퇴근(회색 점), 휴가/자리비움(아이콘 칩)
const TONE: Record<PresenceKind, { cls: string; dot?: string; title: (label: string) => string }> = {
  leave: { cls: 'bg-blue-50 text-blue-800', title: (l) => `오늘 ${l} (휴가 승인됨)` },
  status: { cls: 'bg-amber-50 text-amber-800', title: (l) => `본인 설정: ${l}` },
  working: { cls: 'bg-emerald-50 text-emerald-800', dot: 'bg-emerald-500', title: () => '출근 완료' },
  done: { cls: 'bg-gray-100 text-gray-600', dot: 'bg-gray-400', title: () => '오늘 업무 종료' },
};

export function PresenceBadge({ info, className }: { info?: PresenceInfo | null; className?: string }) {
  if (!info) return null;
  const tone = TONE[info.kind] ?? TONE.status;
  return (
    <span
      className={cn(
        'inline-flex flex-shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs leading-4 font-medium',
        tone.cls,
        className,
      )}
      title={tone.title(info.label)}
    >
      {info.kind === 'leave' && <TreePalm size={12} />}
      {info.kind === 'status' && <CircleMinus size={12} />}
      {tone.dot && <span className={cn('h-1.5 w-1.5 rounded-full', tone.dot)} />}
      {info.label}
    </span>
  );
}

const PRESETS = ['자리비움', '외근', '회의 중', '점심'];

// 내 상태 설정 — 오늘 하루만 유효(다음날 자동 해제). 휴가는 여기서 설정하는 게 아니라
// 휴가 신청이 승인되면 그 날짜에 자동으로 표시된다.
export function MyStatusControl({ onChanged }: { onChanged?: () => void }) {
  const [status, setStatus] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState('');
  const [busy, setBusy] = useState(false);
  const [coords, setCoords] = useState({ left: 0, top: 0 });
  const btnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    getMyStatus().then(setStatus).catch(() => {});
  }, []);

  function toggle() {
    if (!open) {
      const r = btnRef.current?.getBoundingClientRect();
      if (r) {
        setCoords({
          left: Math.max(8, Math.min(r.left, window.innerWidth - 248)),
          top: Math.min(r.bottom + 4, window.innerHeight - 380),
        });
      }
      setCustom('');
    }
    setOpen((v) => !v);
  }

  async function apply(label: string) {
    setBusy(true);
    const res = await setMyStatus(label);
    setBusy(false);
    if (res?.error) { toast.error(res.error); return; }
    setStatus(label.trim());
    setOpen(false);
    onChanged?.();
  }

  async function clear() {
    setBusy(true);
    const res = await clearMyStatus();
    setBusy(false);
    if (res?.error) { toast.error(res.error); return; }
    setStatus(null);
    setOpen(false);
    onChanged?.();
  }

  return (
    <>
      <button
        ref={btnRef}
        onClick={toggle}
        className={cn(
          'flex h-11 max-w-32 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium transition-colors md:h-8',
          status
            ? 'bg-amber-50 text-amber-800 hover:bg-amber-100'
            : 'text-gray-600 hover:bg-[#e6ebf4] hover:text-gray-900',
        )}
        title={status ? `내 상태: ${status} (오늘만 유효)` : '내 상태 설정 (자리비움·외근 등)'}
      >
        <CircleMinus size={14} className="flex-shrink-0" />
        <span className="truncate">{status ?? '내 상태'}</span>
      </button>

      {open && typeof document !== 'undefined' && createPortal(
        <>
          <div className="fixed inset-0 z-[70]" onClick={() => setOpen(false)} />
          <div
            className="fixed z-[71] w-60 rounded-xl bg-white p-1.5 shadow-xl"
            style={{ left: coords.left, top: coords.top }}
          >
            <p className="px-2.5 pt-1 pb-1.5 text-[13px] text-gray-500">오늘 하루만 표시됩니다</p>
            {PRESETS.map((p) => (
              <button
                key={p}
                disabled={busy}
                onClick={() => apply(p)}
                className={cn(
                  'flex h-11 w-full items-center rounded-md px-2.5 text-left text-sm text-gray-800 hover:bg-[#f5f7fb] sm:h-9',
                  status === p && 'bg-amber-50 font-semibold text-amber-800',
                )}
              >
                {p}
              </button>
            ))}
            <div className="flex gap-1.5 p-1">
              <input
                value={custom}
                onChange={(e) => setCustom(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && custom.trim()) apply(custom); }}
                placeholder="직접 입력"
                aria-label="상태 직접 입력"
                maxLength={20}
                className="h-11 w-full min-w-0 flex-1 rounded-md border border-input px-2.5 text-sm outline-none focus:border-blue-400 focus:ring-3 focus:ring-blue-100 sm:h-9"
              />
              <button
                disabled={busy || !custom.trim()}
                onClick={() => apply(custom)}
                className="h-11 flex-shrink-0 rounded-md bg-primary px-3 text-sm font-medium text-white disabled:opacity-40 sm:h-9"
              >
                설정
              </button>
            </div>
            {status && (
              <button
                disabled={busy}
                onClick={clear}
                className="flex h-11 w-full items-center rounded-md px-2.5 text-left text-sm font-medium text-blue-700 hover:bg-[#f5f7fb] sm:h-9"
              >
                상태 지우기
              </button>
            )}
            <p className="px-2.5 py-1.5 text-xs leading-relaxed break-keep text-gray-500">
              휴가는 신청이 승인되면 그날 자동으로 표시됩니다.
            </p>
          </div>
        </>,
        document.body,
      )}
    </>
  );
}
