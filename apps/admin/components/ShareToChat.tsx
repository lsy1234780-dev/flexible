'use client';

// 레코드 → 채팅 공유 버튼 (모듈화 OS 프리미티브).
// 어느 레코드 화면이든 <ShareToChat entityType entityId label /> 한 줄로 꽂는다.
// "이해 안 가는 부분 있으면 → 공유 → 메모 적고 → 사람/채널로 전송".
//
// 엔티티 종류를 직접 알 필요 없음: 호출 측이 type/id/label만 넘기면 된다.
// (멘션 칩 색/라벨은 채팅 화면에서 moduleRegistry로 렌더됨.)

import { useState } from 'react';
import { toast } from 'sonner';
import { Share2, Hash, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { entityChipClass } from '@/lib/entityLink';
import ChatAvatar from '@/components/chat/ChatAvatar';
import { useModuleEnabled } from '@/components/ModulesProvider';
import { useChatWidget } from '@/lib/chatWidgetStore';
import { getChannels, getWorkspaceMembers, shareToChat } from '@/actions/chat';

interface Props {
  entityType: string;
  entityId: string;
  label: string;
  className?: string;
}

interface Dest {
  kind: 'channel' | 'user';
  id: string;
  name: string;
}

export default function ShareToChat({ entityType, entityId, label, className }: Props) {
  const chatEnabled = useModuleEnabled('chat');
  const openWidget = useChatWidget((s) => s.openWidget);
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [dests, setDests] = useState<Dest[] | null>(null);
  const [q, setQ] = useState('');
  const [sending, setSending] = useState<string | null>(null);

  async function load() {
    const [channels, members] = await Promise.all([getChannels(), getWorkspaceMembers()]);
    const cd: Dest[] = (channels as { id: string; name: string; kind: string }[])
      .filter((c) => c.kind === 'channel')
      .map((c) => ({ kind: 'channel', id: c.id, name: c.name }));
    const md: Dest[] = members.map((m) => ({ kind: 'user', id: m.user_id, name: m.name }));
    setDests([...cd, ...md]);
  }

  function toggle() {
    setOpen((o) => !o);
    if (!dests) load();
  }

  async function send(d: Dest) {
    setSending(d.id);
    const res = await shareToChat({
      dest: { type: d.kind, id: d.id },
      note,
      mention: { entity_type: entityType, entity_id: entityId, label },
    });
    setSending(null);
    if (res?.error) { toast.error(res.error); return; }
    toast.success(`${d.kind === 'channel' ? '#' : '@'}${d.name} 으로 공유했어요`);
    setOpen(false);
    setNote('');
    setQ('');
    // 공유한 대화를 우측 하단 미니 위젯으로 바로 띄움 (업무 중에도 확인)
    if (res.channelId) openWidget(res.channelId);
  }

  const filtered = (dests ?? []).filter((d) => !q || d.name.toLowerCase().includes(q.toLowerCase()));
  const channels = filtered.filter((d) => d.kind === 'channel');
  const users = filtered.filter((d) => d.kind === 'user');

  // chat 모듈이 꺼진 워크스페이스에선 공유 버튼 자체를 숨김
  if (!chatEnabled) return null;

  return (
    <div className={cn('relative inline-block', className)}>
      <button
        type="button"
        onClick={toggle}
        className="inline-flex h-11 items-center gap-1.5 rounded-md border bg-white px-3.5 text-sm font-medium text-gray-700 shadow-xs hover:bg-gray-50 sm:h-9"
        aria-expanded={open}
        title="채팅으로 공유"
      >
        <Share2 size={15} />
        공유
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div role="dialog" aria-label="채팅으로 공유" className="absolute right-0 z-40 mt-1 w-80 rounded-xl bg-white shadow-xl max-sm:fixed max-sm:inset-x-4 max-sm:top-20 max-sm:mt-0 max-sm:w-auto">
            <div className="flex items-center justify-between pt-1.5 pr-1.5 pl-4">
              <span className="font-semibold text-gray-900">채팅으로 공유</span>
              <button type="button" aria-label="닫기" onClick={() => setOpen(false)} className="flex h-11 w-11 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-900 sm:h-8 sm:w-8">
                <X size={16} />
              </button>
            </div>

            <div className="space-y-2 px-4 pt-1 pb-3">
              <p className={cn('truncate rounded-md border px-2.5 py-1.5 text-[13px] font-medium', entityChipClass(entityType))}>{label}</p>
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="함께 보낼 말 (선택)"
                aria-label="함께 보낼 말"
                rows={2}
                className="block w-full resize-none rounded-md border border-input px-3 py-2 text-sm outline-none placeholder:text-gray-500 focus:border-blue-400 focus:ring-3 focus:ring-blue-100"
              />
            </div>

            {/* 대상 선택 */}
            <div className="border-t border-gray-100 p-1.5">
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="보낼 채널이나 사람 검색"
                aria-label="보낼 채널이나 사람 검색"
                className="h-11 w-full px-2.5 text-sm outline-none placeholder:text-gray-500"
              />
              <div className="max-h-60 overflow-y-auto">
                {dests === null && <p className="px-2.5 py-3 text-[13px] text-gray-500">불러오는 중...</p>}

                {channels.length > 0 && <p className="px-2.5 pt-1 pb-0.5 text-[13px] text-gray-500">채널</p>}
                {channels.map((d) => (
                  <button
                    key={d.id}
                    disabled={sending !== null}
                    onClick={() => send(d)}
                    className="flex h-11 w-full items-center gap-2.5 rounded-md px-2.5 text-left text-sm text-gray-800 hover:bg-[#f5f7fb] disabled:opacity-50 sm:h-9"
                  >
                    <span className="flex w-6 justify-center"><Hash size={15} className="text-gray-500" /></span>
                    <span className="truncate">{d.name}</span>
                  </button>
                ))}

                {users.length > 0 && <p className="px-2.5 pt-2 pb-0.5 text-[13px] text-gray-500">사람에게 1:1로</p>}
                {users.map((d) => (
                  <button
                    key={d.id}
                    disabled={sending !== null}
                    onClick={() => send(d)}
                    className="flex h-11 w-full items-center gap-2.5 rounded-md px-2.5 text-left text-sm text-gray-800 hover:bg-[#f5f7fb] disabled:opacity-50 sm:h-9"
                  >
                    <ChatAvatar name={d.name} size="sm" />
                    <span className="truncate">{d.name}</span>
                  </button>
                ))}

                {dests !== null && filtered.length === 0 && (
                  <p className="px-2.5 py-3 text-[13px] text-gray-500">찾는 채널이나 사람이 없습니다</p>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
