'use client';

import { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import dayjs from 'dayjs';
import { ArrowLeft, Plus, Hash, X, Bell, BellOff, AtSign, PanelRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { createClient } from '@/lib/supabase/client';
import type { RealtimeChannel } from '@supabase/supabase-js';
import {
  getMessagesPage, getMessageById, getMessagesSince, sendMessage, createChannel, getChannels,
  markChannelRead, toggleReaction, startDirectMessage,
  getMyMentions, searchMessages, setChannelMuted,
  type MyMention, type AttachmentInput, type MessageSearchResult,
} from '@/actions/chat';
import PushToggle from '@/components/chat/PushToggle';
import DndControl from '@/components/chat/DndControl';
import { entityHref } from '@/lib/entityLink';
import { MessageItem, Composer, ContextPanel, type Message, type Mention, type QuotedMessage } from '@/components/chat/ChatParts';
import { PresenceBadge, MyStatusControl } from '@/components/chat/Presence';
import { getPresenceMap, type PresenceMap, type PresenceInfo } from '@/actions/presence';
import type { Channel } from './page';
import ChatAvatar from '@/components/chat/ChatAvatar';
import MessageList from '@/components/chat/MessageList';
import MemberPopover, { popoverCoords, type PopoverCoords } from '@/components/chat/MemberPopover';
import NewChannelDialog from '@/components/chat/NewChannelDialog';
import EmptyState from '@/components/EmptyState';
import SearchInput from '@/components/SearchInput';

const ICON_BUTTON = 'flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-[#e6ebf4] hover:text-gray-900 md:h-8 md:w-8';

interface Props {
  channels: Channel[];
  meId: string | null;
  meName: string;
  initialChannelId?: string | null;
  workspaceId?: string | null;
}

const channelLabel = (c: Channel) => (c.kind === 'dm' ? (c.partner_name ?? '다이렉트 메시지') : c.name);

export default function ChatClient({ channels: initialChannels, meId, meName, initialChannelId, workspaceId }: Props) {
  const router = useRouter();
  const [channels, setChannels] = useState<Channel[]>(initialChannels);
  const [activeId, setActiveId] = useState<string | null>(
    (initialChannelId && initialChannels.some((c) => c.id === initialChannelId) ? initialChannelId : null)
      ?? initialChannels[0]?.id
      ?? null,
  );
  const [messages, setMessages] = useState<Message[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [threadParent, setThreadParent] = useState<string | null>(null);
  const [mentions, setMentions] = useState<MyMention[]>([]);
  const [mentionsOpen, setMentionsOpen] = useState(false);
  const [forwardState, setForwardState] = useState<{ msg: Message; coords: PopoverCoords } | null>(null);
  const [newChannelOpen, setNewChannelOpen] = useState(false);
  const [pickerCoords, setPickerCoords] = useState<PopoverCoords | null>(null);
  const [composerQuote, setComposerQuote] = useState<QuotedMessage | null>(null);
  const [contextOpen, setContextOpen] = useState(false);
  // 휴대폰에서는 목록과 대화를 한 화면씩 본다 (링크로 채널을 지정해 들어오면 바로 대화)
  const [mobileListOpen, setMobileListOpen] = useState(!initialChannelId);
  const openChannel = useCallback((id: string) => {
    setActiveId(id);
    setMobileListOpen(false);
  }, []);
  const [presence, setPresence] = useState<PresenceMap>({});
  const scrollRef = useRef<HTMLDivElement>(null);
  // 스크롤 의도: initial=맨 아래로, append=바닥 근처였으면 따라가기, prepend=보던 위치 유지
  const scrollIntentRef = useRef<'initial' | 'append' | 'prepend' | null>(null);
  const prependAnchorRef = useRef(0);     // prepend 직전 (scrollHeight - scrollTop)
  const stickToBottomRef = useRef(true);  // append 시 바닥에 붙어 있었는지
  const loadingOlderRef = useRef(false);
  const messageIdsRef = useRef<Set<string>>(new Set());
  const lastMessageAtRef = useRef<string | null>(null); // 재연결 백필 기준점
  useEffect(() => {
    messageIdsRef.current = new Set(messages.map((m) => m.id));
    lastMessageAtRef.current = messages.length > 0 ? messages[messages.length - 1].created_at : null;
  }, [messages]);

  // 부재 표시 (휴가 자동 + 본인 설정 상태) — 자주 안 바뀌므로 진입 시 1회
  const loadPresence = useCallback(() => {
    getPresenceMap().then(setPresence).catch(() => {});
  }, []);
  useEffect(() => { loadPresence(); }, [loadPresence]);

  const loadMentions = useCallback(async () => {
    try { setMentions(await getMyMentions()); } catch { /* noop */ }
  }, []);
  const unreadMentions = mentions.filter((m) => m.is_unread).length;

  const active = channels.find((c) => c.id === activeId) ?? null;
  const publicChannels = channels.filter((c) => c.kind === 'channel');
  const dms = channels.filter((c) => c.kind === 'dm');

  const refreshChannels = useCallback(async () => {
    const rows = await getChannels();
    setChannels(rows as Channel[]);
  }, []);

  // 사이드바(채널 목록+멘션) 갱신 — 메시지 폭주 시에도 묶어서 한 번만 (디바운스)
  const sidebarTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const refreshSidebarDebounced = useCallback(() => {
    if (sidebarTimer.current) clearTimeout(sidebarTimer.current);
    sidebarTimer.current = setTimeout(() => { refreshChannels(); loadMentions(); }, 700);
  }, [refreshChannels, loadMentions]);
  useEffect(() => () => { if (sidebarTimer.current) clearTimeout(sidebarTimer.current); }, []);

  const isNearBottom = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return true;
    return el.scrollHeight - el.scrollTop - el.clientHeight < 150;
  }, []);

  // 단건 upsert(있으면 교체, 없으면 append) — realtime·본인 액션 공용. id로 중복 제거.
  const upsertMessage = useCallback((row: Message, opts?: { forceScroll?: boolean }) => {
    const isNew = !messageIdsRef.current.has(row.id);
    if (isNew) {
      stickToBottomRef.current = opts?.forceScroll || isNearBottom();
      scrollIntentRef.current = 'append';
    }
    setMessages((prev) => {
      const i = prev.findIndex((m) => m.id === row.id);
      if (i >= 0) { const next = [...prev]; next[i] = row; return next; }
      return [...prev, row];
    });
  }, [isNearBottom]);

  const removeMessage = useCallback((id: string) => {
    setMessages((prev) => prev.filter((m) => m.id !== id));
  }, []);

  // realtime 이벤트 → 그 메시지 한 건만 다시 그림 (기존: 채널 100개 전체 재조회 → 제거)
  const patchMessage = useCallback(async (id: string, opts?: { forceScroll?: boolean }) => {
    try {
      const row = await getMessageById(id);
      if (row) upsertMessage(row as unknown as Message, opts);
      else removeMessage(id); // 삭제됨
    } catch { /* noop */ }
  }, [upsertMessage, removeMessage]);

  const loadInitial = useCallback(async (channelId: string) => {
    const page = await getMessagesPage(channelId);
    scrollIntentRef.current = 'initial';
    setMessages(page.messages as unknown as Message[]);
    setHasMore(page.hasMore);
  }, []);

  // 위로 스크롤 → 이전 페이지 이어붙이기 (보던 위치 유지)
  const loadOlder = useCallback(async () => {
    const el = scrollRef.current;
    const oldest = messages[0]?.created_at;
    if (!activeId || !el || !oldest || loadingOlderRef.current) return;
    loadingOlderRef.current = true;
    try {
      const page = await getMessagesPage(activeId, oldest);
      prependAnchorRef.current = el.scrollHeight - el.scrollTop;
      scrollIntentRef.current = 'prepend';
      setMessages((prev) => {
        const seen = new Set(prev.map((m) => m.id));
        return [...(page.messages as unknown as Message[]).filter((m) => !seen.has(m.id)), ...prev];
      });
      setHasMore(page.hasMore);
    } finally {
      loadingOlderRef.current = false;
    }
  }, [activeId, messages]);

  function handleScroll() {
    const el = scrollRef.current;
    if (el && el.scrollTop < 80 && hasMore && !loadingOlderRef.current) loadOlder();
  }

  // 재연결 백필 — 끊긴 사이의 신규 메시지만 이어붙임 (보던 위치·불러온 과거 대화는 리셋하지 않음).
  // 너무 많이 놓쳤으면(100개+) 그때만 최신 페이지로 리셋.
  const backfillMissed = useCallback(async (channelId: string) => {
    const after = lastMessageAtRef.current;
    if (!after) { loadInitial(channelId); return; }
    try {
      const rows = await getMessagesSince(channelId, after);
      if (rows.length >= 100) { loadInitial(channelId); return; }
      for (const r of rows) upsertMessage(r as unknown as Message);
    } catch { /* noop — 다음 이벤트에서 복구 */ }
  }, [loadInitial, upsertMessage]);

  // 채널 열면: 첫 페이지 로드 + 읽음 처리 + 로컬 안읽음 0
  useEffect(() => {
    if (!activeId) return;
    setThreadParent(null);
    loadInitial(activeId);
    markChannelRead(activeId).then(refreshChannels);
    setChannels((prev) => prev.map((c) => (c.id === activeId ? { ...c, unread: 0 } : c)));
  }, [activeId, loadInitial, refreshChannels]);

  // realtime: 활성 채널은 단건 반영(필터 구독), 다른 채널은 사이드바만 디바운스 갱신
  useEffect(() => {
    const supabase = createClient();
    let lost = false; // 연결이 끊겼다 붙으면 놓친 메시지를 백필

    const rt = supabase.channel(`chat-rt-${activeId ?? 'none'}`);
    if (activeId) {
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
            if (id) patchMessage(id); // 수정이면 교체, 소프트삭제면 제거
          });
    }
    rt.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (payload) => {
        const row = payload.new as { channel_id?: string } | null;
        if (!activeId || row?.channel_id !== activeId) refreshSidebarDebounced();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'message_reactions' }, (payload) => {
        // replica identity full(095) 덕에 DELETE 페이로드에도 message_id가 있다
        const mid = ((payload.new ?? payload.old) as { message_id?: string } | null)?.message_id;
        if (mid && messageIdsRef.current.has(mid)) patchMessage(mid);
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED' && lost) {
          lost = false;
          if (activeId) backfillMissed(activeId); // 놓친 것만 이어붙임 — 화면 리셋 없음
          refreshSidebarDebounced();
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          lost = true;
        }
      });

    return () => { supabase.removeChannel(rt); };
  }, [activeId, patchMessage, refreshSidebarDebounced, backfillMissed]);

  // 멘션 알림 최초 로드
  useEffect(() => { loadMentions(); }, [loadMentions]);

  // ─── presence(온라인) + 타이핑 인디케이터 — 워크스페이스 단일 realtime 채널, DB 안 거침 ───
  const [onlineIds, setOnlineIds] = useState<Set<string>>(new Set());
  const [typing, setTyping] = useState<Record<string, { name: string; channelId: string; at: number }>>({});
  const presenceRef = useRef<RealtimeChannel | null>(null);
  const lastTypingSentRef = useRef(0);

  useEffect(() => {
    if (!workspaceId || !meId) return;
    const supabase = createClient();
    const ch = supabase.channel(`ws-presence-${workspaceId}`, { config: { presence: { key: meId } } });
    presenceRef.current = ch;
    ch.on('presence', { event: 'sync' }, () => {
      setOnlineIds(new Set(Object.keys(ch.presenceState())));
    })
      .on('broadcast', { event: 'typing' }, ({ payload }) => {
        const p = payload as { channelId?: string; userId?: string; name?: string };
        if (!p.userId || !p.channelId || p.userId === meId) return;
        setTyping((prev) => ({ ...prev, [p.userId!]: { name: p.name ?? '누군가', channelId: p.channelId!, at: Date.now() } }));
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') ch.track({ at: new Date().toISOString() });
      });
    return () => { presenceRef.current = null; supabase.removeChannel(ch); };
  }, [workspaceId, meId]);

  // 타이핑 표시 만료 청소 (3초)
  useEffect(() => {
    if (Object.keys(typing).length === 0) return;
    const t = setInterval(() => {
      setTyping((prev) => {
        const now = Date.now();
        const entries = Object.entries(prev).filter(([, v]) => now - v.at < 3000);
        return entries.length === Object.keys(prev).length ? prev : Object.fromEntries(entries);
      });
    }, 1000);
    return () => clearInterval(t);
  }, [typing]);

  // 입력 중 브로드캐스트 (1.5초 스로틀)
  const sendTyping = useCallback(() => {
    const now = Date.now();
    if (!activeId || !meId || now - lastTypingSentRef.current < 1500) return;
    lastTypingSentRef.current = now;
    presenceRef.current?.send({
      type: 'broadcast',
      event: 'typing',
      payload: { channelId: activeId, userId: meId, name: meName },
    });
  }, [activeId, meId, meName]);

  const typingNames = Object.values(typing)
    .filter((t) => t.channelId === activeId && Date.now() - t.at < 3000)
    .map((t) => t.name);

  // ─── 메시지 검색 (300ms 디바운스, 2자 이상) ───
  const [searchQ, setSearchQ] = useState('');
  const [searchResults, setSearchResults] = useState<MessageSearchResult[] | null>(null);
  useEffect(() => {
    const q = searchQ.trim();
    if (q.length < 2) { setSearchResults(null); return; }
    const t = setTimeout(() => {
      searchMessages(q).then(setSearchResults).catch(() => setSearchResults([]));
    }, 300);
    return () => clearTimeout(t);
  }, [searchQ]);

  // 스크롤 반영 — 의도별 (항상 바닥으로 끌어내리던 기존 동작은 무한 스크롤과 충돌)
  useLayoutEffect(() => {
    const el = scrollRef.current;
    const intent = scrollIntentRef.current;
    scrollIntentRef.current = null;
    if (!el || !intent) return;
    if (intent === 'initial') el.scrollTop = el.scrollHeight;
    else if (intent === 'append' && stickToBottomRef.current) el.scrollTop = el.scrollHeight;
    else if (intent === 'prepend') el.scrollTop = el.scrollHeight - prependAnchorRef.current;
  }, [messages]);

  async function handleSend(body: string, mentions: Mention[], attachments: AttachmentInput[], replyTo: string | null = null) {
    if (!activeId) return;
    const result = await sendMessage(activeId, body, mentions, replyTo, attachments);
    if (result?.error) { toast.error(result.error); return; }
    if (result.id) patchMessage(result.id, { forceScroll: true }); // realtime과 겹쳐도 upsert가 중복 제거
  }

  function jump(entityType: string, entityId: string) {
    const href = entityHref(entityType, entityId);
    if (href && href !== '#') router.push(href);
  }

  async function handleReact(messageId: string, emoji: string) {
    const result = await toggleReaction(messageId, emoji);
    if (result?.error) { toast.error(result.error); return; }
    patchMessage(messageId);
  }

  async function handleToggleMute() {
    if (!active) return;
    const next = !active.muted;
    const res = await setChannelMuted(active.id, next);
    if (res?.error) { toast.error(res.error); return; }
    setChannels((prev) => prev.map((c) => (c.id === active.id ? { ...c, muted: next } : c)));
    toast.success(next ? '이 채널 알림을 껐습니다' : '이 채널 알림을 다시 받습니다');
  }

  async function handleCreateChannel(name: string) {
    const result = await createChannel(name);
    if (result?.error) { toast.error(result.error); return; }
    setNewChannelOpen(false);
    await refreshChannels();
    if (result.id) openChannel(result.id);
  }

  async function handleStartDM(userId: string) {
    const result = await startDirectMessage(userId);
    if (result?.error) { toast.error(result.error); return; }
    await refreshChannels();
    if (result.id) openChannel(result.id);
  }

  function handleForwardClick(msg: Message, rect: DOMRect) {
    setForwardState({ msg, coords: popoverCoords(rect) });
  }

  async function handleForwardPick(userId: string) {
    if (!forwardState) return;
    const channelName = active?.name ?? active?.partner_name ?? '채널';
    const quote: QuotedMessage = {
      body: forwardState.msg.body,
      author: forwardState.msg.author_name ?? '사용자',
      channelName,
    };
    setForwardState(null);
    const result = await startDirectMessage(userId);
    if (result?.error) { toast.error(result.error); return; }
    await refreshChannels();
    if (result.id) openChannel(result.id);
    setComposerQuote(quote);
  }

  const topLevel = messages.filter((m) => !m.reply_to);
  const replyCount = (parentId: string) => messages.filter((m) => m.reply_to === parentId).length;
  const authorPresence = (m: Message) => (m.author_id ? presence[m.author_id] ?? null : null);
  const threadMsg = threadParent ? messages.find((m) => m.id === threadParent) ?? null : null;
  const threadReplies = threadParent ? messages.filter((m) => m.reply_to === threadParent) : [];

  return (
    <div className="relative -m-4 -mb-20 flex h-[calc(100dvh-3.5rem)] bg-white md:m-0 md:-mb-14 md:h-[calc(100vh-3rem)] md:rounded-2xl md:shadow-sm">
      {/* 대화 목록 */}
      <aside className={cn('w-full flex-shrink-0 flex-col bg-[#f7f9fc] md:flex md:w-72 md:rounded-l-2xl md:border-r md:border-gray-100', mobileListOpen ? 'flex' : 'hidden')}>
        <div className="flex h-14 flex-shrink-0 items-center justify-between pr-2 pl-4">
          <h1 className="text-lg font-semibold tracking-tight text-gray-900">채팅</h1>
          <div className="flex items-center">
            <MyStatusControl onChanged={loadPresence} />
            <PushToggle />
            <DndControl />
            <div className="relative">
              <button
                type="button"
                onClick={() => setMentionsOpen((v) => !v)}
                aria-expanded={mentionsOpen}
                aria-label={unreadMentions > 0 ? `나를 언급한 글, 안 읽음 ${unreadMentions}개` : '나를 언급한 글'}
                title="나를 언급한 글"
                className={cn(ICON_BUTTON, 'relative', mentionsOpen && 'bg-[#e6ebf4] text-gray-900')}
              >
                <AtSign size={16} />
                {unreadMentions > 0 && (
                  <span className="absolute top-0.5 right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[11px] leading-none font-semibold text-white md:-top-1 md:-right-1">
                    {unreadMentions > 9 ? '9+' : unreadMentions}
                  </span>
                )}
              </button>
              {mentionsOpen && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setMentionsOpen(false)} />
                  <div className="absolute top-full right-0 z-20 mt-1 w-80 max-w-[calc(100vw-1rem)] rounded-xl bg-white p-1.5 shadow-xl md:right-auto md:left-0">
                    <p className="px-2.5 pt-1 pb-2 text-sm font-semibold text-gray-900">나를 언급한 글</p>
                    <div className="max-h-96 overflow-y-auto">
                      {mentions.length === 0 && <p className="px-2.5 py-3 text-[13px] text-gray-500">아직 없습니다</p>}
                      {mentions.map((mn) => (
                        <button
                          key={mn.message_id}
                          type="button"
                          onClick={() => { if (mn.channel_id) openChannel(mn.channel_id); setMentionsOpen(false); }}
                          className="flex w-full gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-[#f5f7fb]"
                        >
                          <span className={cn('mt-1.5 h-2 w-2 flex-shrink-0 rounded-full', mn.is_unread ? 'bg-blue-600' : 'bg-transparent')} />
                          <span className="min-w-0 flex-1">
                            <SourceLine author={mn.author_name} kind={mn.channel_kind} channel={mn.entity_label ?? mn.channel_name} at={dayjs(mn.created_at).format('MM.DD HH:mm')} />
                            {mn.body && <span className={cn('mt-0.5 line-clamp-2 text-sm', mn.is_unread ? 'text-gray-900' : 'text-gray-600')}>{mn.body}</span>}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex-shrink-0 px-3 pb-2">
          <SearchInput value={searchQ} onChange={setSearchQ} placeholder="메시지 검색" className="w-full" />
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-2 pt-2 pb-4">
          {/* 2자 이상 입력하면 목록 대신 검색 결과 */}
          {searchResults !== null ? (
            <div>
              <p className="mb-1 px-2.5 text-[13px] text-gray-500">검색 결과 {searchResults.length}건</p>
              {searchResults.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => { openChannel(r.channel_id); setSearchQ(''); }}
                  className="block w-full rounded-lg px-2.5 py-2 text-left hover:bg-[#e9eef6]"
                >
                  <SourceLine author={r.author_name} kind={r.channel_kind} channel={r.channel_name} at={dayjs(r.created_at).format('MM.DD')} />
                  <span className="mt-0.5 line-clamp-2 text-sm text-gray-800">{r.body}</span>
                </button>
              ))}
              {searchResults.length === 0 && <p className="px-2.5 py-2 text-sm break-keep text-gray-500">다른 낱말로 찾아보세요.</p>}
            </div>
          ) : (
            <>
              <section>
                <ListHeading title="채널" action="새 채널" onAction={() => setNewChannelOpen(true)} />
                {publicChannels.map((c) => (
                  <ChannelRow key={c.id} c={c} active={activeId === c.id} onClick={() => openChannel(c.id)} />
                ))}
                {publicChannels.length === 0 && <p className="px-2.5 py-2 text-[13px] text-gray-500">아직 채널이 없습니다</p>}
              </section>

              <section>
                <ListHeading title="1:1 대화" action="새 1:1 대화" onAction={(rect) => setPickerCoords(popoverCoords(rect))} />
                {dms.map((c) => (
                  <ChannelRow
                    key={c.id} c={c} active={activeId === c.id} onClick={() => openChannel(c.id)}
                    badge={c.partner_id ? presence[c.partner_id] : null}
                    online={c.partner_id ? onlineIds.has(c.partner_id) : false}
                  />
                ))}
                {dms.length === 0 && <p className="px-2.5 py-2 text-[13px] text-gray-500">아직 나눈 대화가 없습니다</p>}
              </section>
            </>
          )}
        </div>
      </aside>

      {/* 대화 */}
      <section className={cn('min-w-0 flex-1 flex-col md:flex', mobileListOpen ? 'hidden' : 'flex')}>
        <div className="flex h-14 flex-shrink-0 items-center gap-2 border-b border-gray-100 pr-2 pl-4">
          <button
            type="button"
            onClick={() => setMobileListOpen(true)}
            aria-label="대화 목록으로"
            className="-ml-3 flex h-11 w-9 flex-shrink-0 items-center justify-center text-gray-600 md:hidden"
          >
            <ArrowLeft size={18} />
          </button>
          {active?.kind === 'dm'
            ? <ChatAvatar name={channelLabel(active)} size="sm" online={!!active.partner_id && onlineIds.has(active.partner_id)} />
            : <Hash size={16} className="flex-shrink-0 text-gray-500" />}
          <h2 className="truncate font-semibold text-gray-900">{active ? channelLabel(active) : '채널 선택'}</h2>
          {active?.kind === 'dm' && active.partner_id && <PresenceBadge info={presence[active.partner_id]} />}
          <div className="ml-auto flex flex-shrink-0 items-center">
            {active && (
              <button
                type="button"
                onClick={handleToggleMute}
                aria-pressed={!!active.muted}
                aria-label="이 대화 알림 끄기"
                title={active.muted ? '이 대화 알림 켜기' : '이 대화 알림 끄기'}
                className={cn(ICON_BUTTON, active.muted && 'text-amber-700 hover:text-amber-800')}
              >
                {active.muted ? <BellOff size={16} /> : <Bell size={16} />}
              </button>
            )}
            <button
              type="button"
              onClick={() => { setContextOpen((v) => !v); setThreadParent(null); }}
              aria-pressed={contextOpen}
              aria-label="언급된 항목"
              title="언급된 항목"
              className={cn(ICON_BUTTON, contextOpen && 'bg-[#eaf0fb] text-[#17305f]')}
            >
              <PanelRight size={16} />
            </button>
          </div>
        </div>

        <div ref={scrollRef} onScroll={handleScroll} className={cn('overflow-y-auto px-4 pb-3', activeId ? 'flex-1' : 'hidden')}>
          {hasMore && <p className="py-2 text-center text-[13px] text-gray-500">위로 올리면 이전 메시지를 불러옵니다</p>}
          <MessageList
            messages={topLevel}
            meId={meId}
            meName={meName}
            presence={presence}
            replyCount={replyCount}
            onReact={handleReact}
            onJump={jump}
            onOpenThread={(id) => { setThreadParent(id); setContextOpen(false); }}
            onForward={active?.kind === 'channel' ? handleForwardClick : undefined}
          />
          {topLevel.length === 0 && activeId && (
            <EmptyState className="h-full" title="아직 메시지가 없습니다" description="첫 메시지를 남겨보세요." />
          )}
        </div>

        {!activeId && (
          <EmptyState
            className="flex-1"
            title="대화를 시작해 보세요"
            description="왼쪽 목록에서 채널을 고르거나, 채널 옆 + 버튼으로 새로 만들 수 있습니다."
          />
        )}
        {activeId && (
          <>
            <p aria-live="polite" className="h-5 flex-shrink-0 truncate px-4 text-xs text-gray-500">
              {typingNames.length > 0 && `${typingNames.join(', ')} 님이 입력 중...`}
            </p>
            <Composer
              channelId={activeId}
              placeholder={active?.kind === 'dm' ? `${channelLabel(active)} 님에게 보내기` : `#${active ? channelLabel(active) : ''}에 보내기`}
              onSend={(body, mentions, attachments) => handleSend(body, mentions, attachments, null)}
              quotedMessage={composerQuote}
              onDismissQuote={() => setComposerQuote(null)}
              onTyping={sendTyping}
            />
          </>
        )}
      </section>

      {newChannelOpen && <NewChannelDialog onCreate={handleCreateChannel} onClose={() => setNewChannelOpen(false)} />}
      {pickerCoords && (
        <MemberPopover
          title="누구와 대화할까요?"
          coords={pickerCoords}
          presence={presence}
          onPick={(userId) => { setPickerCoords(null); handleStartDM(userId); }}
          onClose={() => setPickerCoords(null)}
        />
      )}
      {forwardState && (
        <MemberPopover
          title="누구에게 전달할까요?"
          coords={forwardState.coords}
          presence={presence}
          onPick={handleForwardPick}
          onClose={() => setForwardState(null)}
        />
      )}

      {contextOpen && !threadMsg && <ContextPanel messages={messages} onClose={() => setContextOpen(false)} />}

      {/* 답글 — 폭 0에서 384px로 늘어나며 열린다 (목록과 본문은 그대로) */}
      <aside
        className={cn(
          'flex flex-shrink-0 flex-col overflow-hidden bg-white transition-[width] duration-200 ease-out md:rounded-r-2xl',
          threadMsg ? 'absolute inset-0 z-30 w-full md:static md:w-96 md:border-l md:border-gray-100' : 'w-0',
        )}
      >
        {threadMsg && (
          <>
            <div className="flex h-14 w-full flex-shrink-0 items-center justify-between border-b border-gray-100 pr-2 pl-4 md:w-96">
              <h2 className="font-semibold text-gray-900">답글</h2>
              <button type="button" onClick={() => setThreadParent(null)} aria-label="답글 닫기" className={ICON_BUTTON}>
                <X size={16} />
              </button>
            </div>
            <div className="w-full flex-1 overflow-y-auto px-4 py-2 md:w-96">
              <MessageItem m={threadMsg} meId={meId} meName={meName} onReact={handleReact} onJump={jump} presence={authorPresence(threadMsg)} withDate />
              {threadReplies.length > 0 && (
                <div className="flex items-center gap-3 pt-3 pb-1 text-[13px] text-gray-500">
                  답글 {threadReplies.length}개
                  <span className="h-px flex-1 bg-gray-100" />
                </div>
              )}
              {threadReplies.map((r) => (
                <MessageItem key={r.id} m={r} meId={meId} meName={meName} onReact={handleReact} onJump={jump} presence={authorPresence(r)} withDate />
              ))}
            </div>
            <div className="w-full flex-shrink-0 md:w-96">
              <Composer channelId={activeId!} placeholder="답글 남기기" onSend={(body, mentions, attachments) => handleSend(body, mentions, attachments, threadMsg.id)} onTyping={sendTyping} />
            </div>
          </>
        )}
      </aside>
    </div>
  );
}

/** 글이 어디서 온 것인지 — 쓴 사람, 채널, 시각 */
function SourceLine({ author, kind, channel, at }: { author: string | null; kind: string | null; channel: string | null; at: string }) {
  return (
    <span className="flex items-baseline gap-1.5 text-[13px] text-gray-500">
      <span className="flex-shrink-0 font-medium text-gray-800">{author ?? '사용자'}</span>
      <span className="truncate">{kind === 'dm' ? '1:1 대화' : `#${channel ?? '채널'}`}</span>
      <span className="ml-auto flex-shrink-0 text-xs tabular-nums">{at}</span>
    </span>
  );
}

function ListHeading({ title, action, onAction }: { title: string; action: string; onAction: (rect: DOMRect) => void }) {
  return (
    <div className="mb-0.5 flex items-center justify-between pl-2.5">
      <h2 className="text-[13px] font-medium text-gray-500">{title}</h2>
      <button type="button" onClick={(e) => onAction(e.currentTarget.getBoundingClientRect())} aria-label={action} title={action} className={ICON_BUTTON}>
        <Plus size={16} />
      </button>
    </div>
  );
}

// ─── 채널/DM 한 줄 ───
function ChannelRow({ c, active, onClick, badge, online }: {
  c: Channel; active: boolean; onClick: () => void; badge?: PresenceInfo | null; online?: boolean;
}) {
  const unread = c.unread ?? 0;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active || undefined}
      className={cn(
        'flex h-11 w-full items-center gap-2 rounded-lg px-2.5 text-sm transition-colors md:h-9',
        active ? 'md:bg-primary md:text-white' : 'text-gray-700 hover:bg-[#e9eef6]',
        !active && unread > 0 && 'font-semibold text-gray-900',
      )}
    >
      {c.kind === 'dm'
        ? <ChatAvatar name={channelLabel(c)} size="sm" online={online} />
        : <span className="flex w-6 flex-shrink-0 justify-center"><Hash size={15} className="opacity-70" /></span>}
      <span className="flex-1 truncate text-left">{channelLabel(c)}</span>
      {c.muted && <BellOff size={13} aria-label="알림 꺼짐" className="flex-shrink-0 opacity-60" />}
      {badge && <PresenceBadge info={badge} />}
      {!active && unread > 0 && (
        <span className="flex h-5 min-w-5 flex-shrink-0 items-center justify-center rounded-full bg-red-600 px-1.5 text-xs font-semibold text-white tabular-nums">
          {unread > 99 ? '99+' : unread}
        </span>
      )}
    </button>
  );
}
