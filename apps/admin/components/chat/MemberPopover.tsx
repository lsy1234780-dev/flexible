'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { getWorkspaceMembers, type WorkspaceMember } from '@/actions/chat';
import type { PresenceMap } from '@/actions/presence';
import ChatAvatar from '@/components/chat/ChatAvatar';
import { PresenceBadge } from '@/components/chat/Presence';

const WIDTH = 288;
const HEIGHT = 380;

export interface PopoverCoords { left: number; top: number }

/** 누른 버튼 옆에 화면을 벗어나지 않게 놓일 자리 */
export function popoverCoords(rect: DOMRect): PopoverCoords {
  const below = rect.bottom + 4;
  return {
    left: Math.max(8, Math.min(rect.left, window.innerWidth - WIDTH - 8)),
    top: below + HEIGHT > window.innerHeight ? Math.max(8, rect.top - HEIGHT - 4) : below,
  };
}

interface MemberPopoverProps {
  title: string;
  coords: PopoverCoords;
  presence: PresenceMap;
  onPick: (userId: string) => void;
  onClose: () => void;
}

/** 이름이나 소속으로 찾아 한 사람을 고르는 작은 창. 목록의 스크롤에 잘리지 않게 body에 그린다. */
export default function MemberPopover({ title, coords, presence, onPick, onClose }: MemberPopoverProps) {
  const [members, setMembers] = useState<WorkspaceMember[] | null>(null);
  const [q, setQ] = useState('');

  useEffect(() => {
    getWorkspaceMembers().then(setMembers).catch(() => setMembers([]));
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const ql = q.trim().toLowerCase();
  const filtered = (members ?? []).filter((m) =>
    [m.name, m.email, m.department ?? ''].some((v) => v.toLowerCase().includes(ql)));

  return createPortal(
    <>
      <div className="fixed inset-0 z-[60]" onClick={onClose} />
      <div role="dialog" aria-label={title} className="fixed z-[61] rounded-xl bg-white p-1.5 shadow-xl" style={{ ...coords, width: WIDTH }}>
        <p className="px-2.5 pt-1 pb-2 text-sm font-semibold text-gray-900">{title}</p>
        <input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="이름이나 소속 검색"
          aria-label="이름이나 소속 검색"
          className="mb-1 h-11 w-full rounded-md border border-input px-3 text-sm outline-none focus:border-blue-400 focus:ring-3 focus:ring-blue-100 sm:h-9"
        />
        <div className="max-h-64 overflow-y-auto">
          {filtered.map((m) => (
            <button
              key={m.user_id}
              type="button"
              onClick={() => onPick(m.user_id)}
              className="flex min-h-12 w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left hover:bg-[#f5f7fb]"
            >
              <ChatAvatar name={m.name} />
              <span className="min-w-0 flex-1">
                <span className="flex min-w-0 items-center gap-1.5">
                  <span className="truncate text-sm font-medium text-gray-900">{m.name}</span>
                  <PresenceBadge info={presence[m.user_id]} />
                </span>
                <span className="block truncate text-[13px] text-gray-500">{m.department ?? '소속 없음'}</span>
              </span>
            </button>
          ))}
          {filtered.length === 0 && (
            <p className="px-2.5 py-3 text-[13px] text-gray-500">
              {members === null ? '불러오는 중...' : ql ? '찾는 사람이 없습니다' : '다른 멤버가 없습니다'}
            </p>
          )}
        </div>
      </div>
    </>,
    document.body,
  );
}
