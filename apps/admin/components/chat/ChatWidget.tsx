'use client';

// 우측 하단 미니 채팅 위젯 (채널톡 스타일).
// 다른 업무 화면을 보면서 채팅을 병용. 공유 버튼으로 멘션하면 이 위젯이 떠서 바로 확인.
// 전체 채팅(/chat)과 메시지/작성 UI를 공유(ChatParts)한다.
//
// 답글(스레드): 메인 채팅은 그대로 두고, 왼쪽에 스레드 패널이 폭 트랜지션으로 슬라이드 열림
// (/chat의 사이드패널과 같은 구조 — 위젯이 좁아서 화면 전환하면 메인 대화가 끊겨 보이는 문제를 피함).

import { useState, useEffect, useCallback, useRef } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { MessageCircle, X, Maximize2, ChevronDown, Hash } from 'lucide-react';
import { cn } from '@/lib/utils';
import { createClient } from '@/lib/supabase/client';
import { useModuleEnabled } from '@/components/ModulesProvider';
import { useChatWidget } from '@/lib/chatWidgetStore';
import { MessageItem, Composer, type Message } from '@/components/chat/ChatParts';
import MessageList from '@/components/chat/MessageList';
import ChatAvatar from '@/components/chat/ChatAvatar';
import EmptyState from '@/components/EmptyState';
import { entityHref } from '@/lib/entityLink';
import {
  getChannels, getMessagesPage, getMessageById, sendMessage, markChannelRead, toggleReaction,
  getMyMentions,
} from '@/actions/chat';
import { getCurrentUser } from '@/actions/auth';
import { PresenceBadge, MyStatusControl } from '@/components/chat/Presence';
import { getPresenceMap, type PresenceMap } from '@/actions/presence';

interface Ch { id: string; name: string; kind: string; partner_id?: string | null; partner_name?: string | null; unread?: number }
const chLabel = (c: Ch | undefined | null) => (!c ? '' : c.kind === 'dm' ? (c.partner_name ?? '다이렉트 메시지') : c.name);

const ICON_BUTTON = 'flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-[#e6ebf4] hover:text-gray-900 sm:h-8 sm:w-8';

export default function ChatWidget() {
  const chatEnabled = useModuleEnabled('chat');
  const pathname = usePathname();
  const router = useRouter();
  const { open, channelId, openWidget, closeWidget, unreadMentions, setUnreadMentions } = useChatWidget();

  const [me, setMe] = useState<{ id: string | null; name: string }>({ id: null, name: '나' });
  const [channels, setChannels] = useState<Ch[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [threadParent, setThreadParent] = useState<string | null>(null);
  const [presence, setPresence] = useState<PresenceMap>({});
  const bottomRef = useRef<HTMLDivElement>(null);
  const threadBottomRef = useRef<HTMLDivElement>(null);

  const active = channels.find((c) => c.id === activeId) ?? null;
  // 답글 스레드 (ChatClient와 동일한 flat 모델)
  const topLevel = messages.filter((m) => !m.reply_to);
  const replyCount = (parentId: string) => messages.filter((m) => m.reply_to === parentId).length;
  const threadMsg = threadParent ? messages.find((m) => m.id === threadParent) ?? null : null;
  const threadReplies = threadParent ? messages.filter((m) => m.reply_to === threadParent) : [];
  const authorPresence = (m: Message) => (m.author_id ? presence[m.author_id] ?? null : null);

  const messageIdsRef = useRef<Set<string>>(new Set());
  useEffect(() => { messageIdsRef.current = new Set(messages.map((m) => m.id)); }, [messages]);

  const loadChannels = useCallback(async () => {
    const rows = (await getChannels()) as Ch[];
    setChannels(rows);
    return rows;
  }, []);
  const loadMessages = useCallback(async (id: string) => {
    const page = await getMessagesPage(id); // 최신 50개 (위젯은 무한 스크롤 없이 최근 대화만)
    setMessages(page.messages as unknown as Message[]);
  }, []);
  const loadMentions = useCallback(async () => {
    try { setUnreadMentions((await getMyMentions()).filter((m) => m.is_unread).length); } catch { /* noop */ }
  }, [setUnreadMentions]);

  // 배지 갱신 디바운스 — 메시지 폭주 시에도 한 번만
  const mentionTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const loadMentionsDebounced = useCallback(() => {
    if (mentionTimer.current) clearTimeout(mentionTimer.current);
    mentionTimer.current = setTimeout(loadMentions, 700);
  }, [loadMentions]);
  useEffect(() => () => { if (mentionTimer.current) clearTimeout(mentionTimer.current); }, []);

  // 단건 반영 — 전체 재조회 없음 (upsert가 id 중복 제거)
  const patchMessage = useCallback(async (id: string) => {
    try {
      const row = await getMessageById(id);
      if (row) {
        setMessages((prev) => {
          const i = prev.findIndex((m) => m.id === row.id);
          if (i >= 0) { const next = [...prev]; next[i] = row as unknown as Message; return next; }
          return [...prev, row as unknown as Message];
        });
      } else {
        setMessages((prev) => prev.filter((m) => m.id !== id));
      }
    } catch { /* noop */ }
  }, []);

  // 최초: 나 + 멘션 배지 (닫혀 있어도 배지는 보여야 함)
  useEffect(() => {
    if (!chatEnabled) return;
    getCurrentUser().then((u) => u && setMe({ id: u.id, name: u.name }));
    loadMentions();
  }, [chatEnabled, loadMentions]);

  // realtime: 배지(디바운스) + 열려 있는 활성 채널만 단건 반영
  useEffect(() => {
    if (!chatEnabled) return;
    const supabase = createClient();
    const rt = supabase.channel(`chat-widget-rt-${open && activeId ? activeId : 'closed'}`);
    if (open && activeId) {
      rt.on('postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `channel_id=eq.${activeId}` },
        (payload) => {
          const id = (payload.new as { id?: string })?.id;
          if (id) { patchMessage(id); markChannelRead(activeId); }
        })
        .on('postgres_changes',
          { event: 'UPDATE', schema: 'public', table: 'messages', filter: `channel_id=eq.${activeId}` },
          (payload) => {
            const id = (payload.new as { id?: string })?.id;
            if (id) patchMessage(id);
          })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'message_reactions' }, (payload) => {
          const mid = ((payload.new ?? payload.old) as { message_id?: string } | null)?.message_id;
          if (mid && messageIdsRef.current.has(mid)) patchMessage(mid);
        });
    }
    let lost = false; // 재연결 시 놓친 메시지 복구
    rt.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, () => {
      loadMentionsDebounced();
    }).subscribe((status) => {
      if (status === 'SUBSCRIBED' && lost) {
        lost = false;
        if (open && activeId) loadMessages(activeId); // 위젯은 최신 50개만 보여주므로 재로드로 충분
        loadMentionsDebounced();
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        lost = true;
      }
    });
    return () => { supabase.removeChannel(rt); };
  }, [chatEnabled, open, activeId, loadMentionsDebounced, patchMessage, loadMessages]);

  // 위젯 열리면 채널 로드 + 활성 채널 결정 (store.channelId 우선 = 공유로 연 경우)
  useEffect(() => {
    if (!open) return;
    loadChannels().then((rows) => {
      setActiveId((prev) => channelId ?? prev ?? rows[0]?.id ?? null);
    });
    getPresenceMap().then(setPresence).catch(() => {});
  }, [open, channelId, loadChannels]);

  // 활성 채널 메시지 로드 + 읽음 (채널 전환 시 보던 스레드 패널은 닫음 — /chat과 동일 동작)
  useEffect(() => {
    if (!open || !activeId) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- activeId가 store(공유 버튼)로도 바뀔 수 있어 effect에서 처리하는 게 맞음
    setThreadParent(null);
    loadMessages(activeId);
    markChannelRead(activeId).then(loadMentions);
  }, [open, activeId, loadMessages, loadMentions]);

  // 새 메시지(개수 변화)일 때만 바닥으로 — 반응 등 단건 패치에는 스크롤 안 움직임
  const messageCount = messages.length;
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    threadBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messageCount]);

  function jump(type: string, id: string) {
    const href = entityHref(type, id);
    if (href && href !== '#') router.push(href);
  }
  // 메인 채팅 작성 — 항상 최상위 메시지 (스레드 패널이 옆에 열려 있어도 이건 채널에 바로 씀)
  async function handleSend(body: string, mentions: { entity_type: string; entity_id: string; label: string }[], attachments: import('@/actions/chat').AttachmentInput[]) {
    if (!activeId) return;
    const r = await sendMessage(activeId, body, mentions, null, attachments);
    if (r?.error) { toast.error(r.error); return; }
    if (r.id) patchMessage(r.id);
  }
  // 스레드 패널 작성 — 항상 그 스레드에 답글 (075/076 트리거가 부모의 레코드 멘션을 자동 상속)
  async function handleThreadSend(body: string, mentions: { entity_type: string; entity_id: string; label: string }[], attachments: import('@/actions/chat').AttachmentInput[]) {
    if (!activeId || !threadParent) return;
    const r = await sendMessage(activeId, body, mentions, threadParent, attachments);
    if (r?.error) { toast.error(r.error); return; }
    if (r.id) patchMessage(r.id);
  }
  async function handleReact(id: string, emoji: string) {
    const r = await toggleReaction(id, emoji);
    if (r?.error) { toast.error(r.error); return; }
    patchMessage(id);
  }
  // chat 모듈 꺼졌거나 채팅 전체화면(/chat)에서는 위젯 숨김
  if (!chatEnabled || pathname.startsWith('/chat')) return null;

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col items-end gap-2">
      {/* 미니 패널 */}
      {open && (
        <div className="flex h-[70vh] max-h-[600px] max-w-[calc(100vw-2rem)] flex-row overflow-hidden rounded-2xl bg-white shadow-2xl">
          {/* 메인 채팅 컬럼 — /chat과 동일하게 왼쪽. 스레드 열리면 이 컬럼이 왼쪽으로 밀리며 확장 */}
          <div className={cn('w-[min(calc(100vw-2rem),380px)] flex-shrink-0 flex-col overflow-hidden sm:flex', threadMsg ? 'hidden' : 'flex')}>
            {/* 헤더 */}
            <div className="relative flex h-14 flex-shrink-0 items-center gap-1 bg-[#f7f9fc] px-2">
              <button
                onClick={() => setSwitcherOpen((v) => !v)}
                type="button"
                aria-expanded={switcherOpen}
                className="flex h-11 min-w-0 items-center gap-1.5 rounded-lg px-2 hover:bg-[#e6ebf4] sm:h-9"
              >
                {active?.kind === 'dm' ? <ChatAvatar name={chLabel(active)} size="sm" /> : <Hash size={15} className="flex-shrink-0 text-gray-500" />}
                <span className="truncate text-sm font-semibold text-gray-900">{active ? chLabel(active) : '채널 선택'}</span>
                {active?.kind === 'dm' && active.partner_id && (
                  <PresenceBadge info={presence[active.partner_id]} />
                )}
                <ChevronDown size={15} className="flex-shrink-0 text-gray-500" />
              </button>
              <div className="ml-auto flex flex-shrink-0 items-center">
                <MyStatusControl onChanged={() => getPresenceMap().then(setPresence).catch(() => {})} />
                <button onClick={() => router.push(activeId ? `/chat?channel=${activeId}` : '/chat')} className={ICON_BUTTON} aria-label="전체 화면으로 보기" title="전체 화면으로 보기">
                  <Maximize2 size={15} />
                </button>
                <button onClick={closeWidget} className={ICON_BUTTON} aria-label="채팅 닫기" title="닫기">
                  <X size={16} />
                </button>
              </div>

              {/* 채널 전환 드롭다운 */}
              {switcherOpen && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setSwitcherOpen(false)} />
                  <div className="absolute top-13 left-2 z-20 max-h-80 w-64 overflow-y-auto rounded-xl bg-white p-1.5 shadow-xl">
                    {channels.map((c) => (
                      <button
                        key={c.id}
                        onClick={() => { setActiveId(c.id); setSwitcherOpen(false); }}
                        className={cn('flex h-11 w-full items-center gap-2 rounded-md px-2 text-left text-sm text-gray-800 hover:bg-[#f5f7fb] sm:h-9', activeId === c.id && 'bg-[#eaf0fb] font-semibold text-[#17305f]')}
                      >
                        {c.kind === 'dm'
                          ? <ChatAvatar name={chLabel(c)} size="sm" />
                          : <span className="flex w-6 flex-shrink-0 justify-center"><Hash size={15} className="text-gray-500" /></span>}
                        <span className="truncate flex-1">{chLabel(c)}</span>
                        {c.kind === 'dm' && c.partner_id && <PresenceBadge info={presence[c.partner_id]} />}
                        {(c.unread ?? 0) > 0 && activeId !== c.id && (
                          <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1.5 text-xs font-semibold text-white tabular-nums">{c.unread}</span>
                        )}
                      </button>
                    ))}
                    {channels.length === 0 && <p className="px-2 py-3 text-[13px] text-gray-500">아직 채널이 없습니다</p>}
                  </div>
                </>
              )}
            </div>

            {/* 최상위 메시지 목록 — 항상 이 컬럼에 유지, 답글 누르면 오른쪽에 패널이 열림 */}
            <div className="flex-1 overflow-y-auto px-3 pb-2">
              <MessageList
                messages={topLevel}
                meId={me.id}
                meName={me.name}
                presence={presence}
                replyCount={replyCount}
                onReact={handleReact}
                onJump={jump}
                onOpenThread={setThreadParent}
              />
              {topLevel.length === 0 && (
                <EmptyState
                  className="h-full"
                  title={activeId ? '아직 메시지가 없습니다' : '채널을 골라 주세요'}
                  description={activeId ? '첫 메시지를 남겨보세요.' : '위쪽 이름을 누르면 대화 목록이 열립니다.'}
                />
              )}
              <div ref={bottomRef} />
            </div>

            {/* 작성 */}
            {activeId && (
              <Composer channelId={activeId} placeholder={active?.kind === 'dm' ? `${chLabel(active)} 님에게 보내기` : `#${chLabel(active)}에 보내기`} onSend={handleSend} />
            )}
          </div>

          {/* 스레드 컬럼 — /chat과 동일하게 오른쪽. 폭 0↔320px 트랜지션으로 슬라이드 열림/닫힘 */}
          <div
            className={cn(
              'flex flex-shrink-0 flex-col overflow-hidden transition-[width] duration-200 ease-out',
              threadMsg ? 'w-[min(calc(100vw-2rem),380px)] sm:w-80 sm:border-l sm:border-gray-100' : 'w-0',
            )}
          >
            {threadMsg && (
              <>
                <div className="flex h-14 flex-shrink-0 items-center bg-[#f7f9fc] pr-2 pl-4">
                  <span className="text-sm font-semibold whitespace-nowrap text-gray-900">답글</span>
                  <button onClick={() => setThreadParent(null)} className={cn(ICON_BUTTON, 'ml-auto')} aria-label="답글 닫기" title="답글 닫기">
                    <X size={16} />
                  </button>
                </div>
                <div className="flex-1 overflow-y-auto px-3 py-2 sm:w-80">
                  <MessageItem m={threadMsg} meId={me.id} meName={me.name} onReact={handleReact} onJump={jump} presence={authorPresence(threadMsg)} withDate />
                  {threadReplies.length > 0 && (
                    <div className="flex items-center gap-3 pt-3 pb-1 text-[13px] text-gray-500">
                      답글 {threadReplies.length}개
                      <span className="h-px flex-1 bg-gray-100" />
                    </div>
                  )}
                  {threadReplies.map((r) => (
                    <MessageItem key={r.id} m={r} meId={me.id} meName={me.name} onReact={handleReact} onJump={jump} presence={authorPresence(r)} withDate />
                  ))}
                  <div ref={threadBottomRef} />
                </div>
                <div className="flex-shrink-0 sm:w-80">
                  <Composer channelId={activeId!} placeholder="답글 남기기" onSend={handleThreadSend} />
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* 플로팅 버튼 */}
      <button
        onClick={() => (open ? closeWidget() : openWidget())}
        className="relative flex h-12 w-12 items-center justify-center rounded-full bg-primary text-white shadow-lg transition-transform hover:scale-105"
        aria-label={open ? '채팅 닫기' : '채팅 열기'}
        title="채팅"
      >
        {open ? <ChevronDown size={20} /> : <MessageCircle size={20} />}
        {!open && unreadMentions > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-xs leading-none font-semibold text-white ring-2 ring-white">
            {unreadMentions > 9 ? '9+' : unreadMentions}
          </span>
        )}
      </button>
    </div>
  );
}
