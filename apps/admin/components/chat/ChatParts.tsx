'use client';

// 채팅 공용 파츠 — 전체 채팅(/chat)과 미니 위젯이 함께 쓰는 메시지/작성 UI.
// (모듈화 원칙: 복제하지 않고 한 곳에서 정의해 양쪽이 import.)

import { useState, useEffect, useRef, useMemo } from 'react';
import { toast } from 'sonner';
import dayjs from 'dayjs';
import {
  Send, AtSign, X, SmilePlus, MessageSquare,
  ChevronLeft, Paperclip, FileText, Download, Share2,
  ChevronRight, Loader2, Bot,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { createClient } from '@/lib/supabase/client';
import {
  getMentionCandidates, getMentionCategories, uploadChatFile, getChatEntityDetails,
  type MentionInput, type AttachmentInput, type EntityDetail,
} from '@/actions/chat';
import { entityChipClass, ENTITY_LABEL } from '@/lib/entityLink';
import { PresenceBadge } from '@/components/chat/Presence';
import ChatAvatar from '@/components/chat/ChatAvatar';
import type { PresenceInfo } from '@/actions/presence';

export const EMOJIS = ['👍', '❤️', '😂', '🎉', '👀', '🙏'];

export interface Mention { entity_type: string; entity_id: string; label: string }
export interface Reaction { emoji: string; user_id: string | null }
export interface Attachment { id: string; storage_path: string; file_name: string; mime_type: string | null; size_bytes: number | null }
export interface Message {
  id: string;
  author_id: string | null;
  author_name: string | null;
  body: string;
  is_system?: boolean;   // ERP 봇 시스템 메시지 (상태 전이 자동 기록)
  created_at: string;
  edited_at: string | null;
  reply_to: string | null;
  message_mentions: Mention[];
  message_reactions: Reaction[];
  message_attachments: Attachment[];
}

// ─── 첨부 파일 뷰 (서명 URL로 이미지 인라인 / 파일 다운로드) ───
function formatSize(n: number): string {
  if (n < 1024) return `${n}B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)}KB`;
  return `${(n / 1024 / 1024).toFixed(1)}MB`;
}

function AttachmentView({ att }: { att: Attachment }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    const supabase = createClient();
    supabase.storage.from('chat-attachments').createSignedUrl(att.storage_path, 3600)
      .then(({ data }) => { if (alive) setUrl(data?.signedUrl ?? null); });
    return () => { alive = false; };
  }, [att.storage_path]);

  const isImage = (att.mime_type ?? '').startsWith('image/');
  if (isImage) {
    return url
      ? (
        <a href={url} target="_blank" rel="noreferrer" className="block">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt={att.file_name} className="max-h-60 max-w-full rounded-lg object-cover shadow-sm sm:max-w-xs" />
        </a>
      )
      : <div className="h-32 w-48 animate-pulse rounded-md bg-gray-100" />;
  }
  return (
    <a
      href={url ?? '#'}
      target="_blank"
      rel="noreferrer"
      download={att.file_name}
      className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-lg bg-white px-3 text-sm text-gray-700 shadow-sm hover:bg-[#f5f7fb]"
    >
      <FileText size={15} className="text-gray-400" />
      <span className="min-w-0 truncate">{att.file_name}</span>
      {att.size_bytes != null && <span className="flex-shrink-0 text-xs text-gray-500">{formatSize(att.size_bytes)}</span>}
      <Download size={13} className="text-gray-400" />
    </a>
  );
}

// ─── 메시지 한 줄 ───
export interface MessageItemProps {
  m: Message;
  meId: string | null;
  meName: string;
  onReact: (messageId: string, emoji: string) => void;
  onJump: (entityType: string, entityId: string) => void;
  onOpenThread?: () => void;
  onForward?: (msg: Message, rect: DOMRect) => void;
  replyCount?: number;
  presence?: PresenceInfo | null; // 작성자의 부재 정보 (휴가/자리비움) — 있으면 이름 옆 배지
  /** 바로 앞 글에 이어 쓴 글이면 이름과 얼굴을 생략한다 */
  grouped?: boolean;
  /** 날짜 구분선이 없는 곳에서 시각 앞에 날짜를 붙인다 */
  withDate?: boolean;
}

// 마우스가 있으면 올렸을 때만, 터치 화면에서는 늘 보인다
const ACTION = 'inline-flex h-11 items-center gap-1 rounded-md px-1.5 text-xs font-medium text-gray-500 transition-[color,opacity] hover:text-gray-900 sm:h-6';
const ON_HOVER = 'sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 sm:[@media(hover:none)]:opacity-100';

// 업무 기록 불변 원칙: 메시지 수정/삭제는 지원하지 않는다 (097).
// 한 번 보낸 메시지는 업무 근거로 남는다 — 오타는 정정 메시지로.
export function MessageItem({ m, meId, meName, onReact, onJump, onOpenThread, onForward, replyCount = 0, presence = null, grouped = false, withDate = false }: MessageItemProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const time = dayjs(m.created_at).format(withDate ? 'MM.DD HH:mm' : 'HH:mm');
  const name = m.author_id === meId ? meName : (m.author_name ?? '사용자');

  // 시스템(ERP 봇) 메시지 — 상태 전이 자동 기록. 회색 한 줄로 컴팩트하게.
  if (m.is_system) {
    return (
      <div className="flex items-center gap-3 py-1.5 text-[13px] text-gray-500">
        <span className="flex w-9 flex-shrink-0 justify-center"><Bot size={15} /></span>
        <span className="min-w-0 break-words">{m.body}</span>
        <span className="flex-shrink-0 text-xs tabular-nums">{time}</span>
      </div>
    );
  }

  const agg = new Map<string, { count: number; mine: boolean }>();
  for (const r of m.message_reactions ?? []) {
    const cur = agg.get(r.emoji) ?? { count: 0, mine: false };
    cur.count += 1;
    if (r.user_id === meId) cur.mine = true;
    agg.set(r.emoji, cur);
  }

  return (
    <div className={cn('group flex gap-3', !grouped && 'pt-2')}>
      {grouped ? (
        <span className="w-9 flex-shrink-0 pt-0.5 text-center text-xs text-gray-500 tabular-nums opacity-0 group-hover:opacity-100">
          {time}
        </span>
      ) : (
        <ChatAvatar name={name} />
      )}
      <div className="min-w-0 flex-1">
        {!grouped && (
          <div className="flex flex-wrap items-center gap-x-2">
            <span className="text-sm font-semibold text-gray-900">{name}</span>
            {presence && <PresenceBadge info={presence} />}
            <span className="text-xs text-gray-500 tabular-nums">{time}</span>
            {m.edited_at && <span className="text-xs text-gray-500">수정됨</span>}
          </div>
        )}

        {m.body && <p className="text-sm leading-relaxed break-keep whitespace-pre-wrap text-gray-800 [overflow-wrap:anywhere]">{m.body}</p>}

        {m.message_attachments?.length > 0 && (
          <div className="mt-1 flex flex-wrap gap-2">
            {m.message_attachments.map((a) => <AttachmentView key={a.id} att={a} />)}
          </div>
        )}

        {m.message_mentions?.length > 0 && (
          <div className="mt-1 flex flex-wrap gap-1">
            {m.message_mentions.map((mn, i) => (
              <button
                key={i}
                onClick={() => onJump(mn.entity_type, mn.entity_id)}
                className={cn('inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-md border px-2.5 text-[13px] font-medium transition-colors sm:min-h-7', entityChipClass(mn.entity_type))}
                title={`${ENTITY_LABEL[mn.entity_type] ?? mn.entity_type} 보기`}
              >
                <span className="flex-shrink-0 font-normal opacity-75">{ENTITY_LABEL[mn.entity_type] ?? mn.entity_type}</span>
                <span className="truncate">{mn.label}</span>
              </button>
            ))}
          </div>
        )}

        {agg.size > 0 && (
          <div className="mt-1.5 flex flex-wrap gap-1">
            {[...agg.entries()].map(([emoji, info]) => (
              <button
                key={emoji}
                type="button"
                onClick={() => onReact(m.id, emoji)}
                aria-pressed={info.mine}
                aria-label={`${emoji} 반응 ${info.count}개`}
                className={cn(
                  'inline-flex h-11 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium transition-colors sm:h-7 sm:px-2.5',
                  info.mine ? 'bg-blue-50 text-blue-800 ring-1 ring-blue-200' : 'bg-gray-100 text-gray-700 hover:bg-gray-200',
                )}
              >
                <span>{emoji}</span>
                <span className="tabular-nums">{info.count}</span>
              </button>
            ))}
          </div>
        )}

        <div className="-ml-1.5 flex flex-wrap items-center gap-x-1">
          {onOpenThread && (
            // 숨기지 않고 항상 노출 — 답글은 멘션 자동 상속(075)이 걸린 핵심 동선이다
            <button type="button" onClick={onOpenThread} className={cn(ACTION, replyCount > 0 && 'text-blue-700 hover:text-blue-900')}>
              <MessageSquare size={13} />
              {replyCount > 0 ? `답글 ${replyCount}개` : '답글'}
            </button>
          )}
          <button type="button" onClick={() => setPickerOpen((v) => !v)} aria-expanded={pickerOpen} className={cn(ACTION, !pickerOpen && ON_HOVER)}>
            <SmilePlus size={13} />
            반응
          </button>
          {onForward && (
            <button type="button" onClick={(e) => onForward(m, e.currentTarget.getBoundingClientRect())} title="DM으로 전달" className={cn(ACTION, ON_HOVER)}>
              <Share2 size={13} />
              전달
            </button>
          )}
          {pickerOpen && (
            <span className="inline-flex items-center rounded-full bg-white px-1 shadow-md">
              {EMOJIS.map((e) => (
                <button
                  key={e}
                  type="button"
                  aria-label={`${e} 반응`}
                  onClick={() => { onReact(m.id, e); setPickerOpen(false); }}
                  className="h-11 w-11 rounded-full text-lg hover:bg-gray-100 sm:h-8 sm:w-8 sm:text-base"
                >
                  {e}
                </button>
              ))}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── 작성 컴포넌트 (채널/스레드/미니위젯 공용) — 엔티티 멘션 2단 메뉴 ───
export interface QuotedMessage { body: string; author: string; channelName: string }

export interface ComposerProps {
  channelId: string;
  placeholder: string;
  onSend: (body: string, mentions: Mention[], attachments: AttachmentInput[]) => Promise<void> | void;
  quotedMessage?: QuotedMessage | null;
  onDismissQuote?: () => void;
  /** 입력 중 이벤트 — 타이핑 인디케이터 브로드캐스트용 (스로틀은 호출부 책임) */
  onTyping?: () => void;
}

const TOOL = 'flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-900 disabled:opacity-50 sm:h-8 sm:w-8';

export function Composer({ channelId, placeholder, onSend, quotedMessage, onDismissQuote, onTyping }: ComposerProps) {
  const [body, setBody] = useState('');
  const [pending, setPending] = useState<Mention[]>([]);
  const [files, setFiles] = useState<AttachmentInput[]>([]);
  const [uploading, setUploading] = useState(false);
  const [sending, setSending] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  // @ 인라인 트리거: textarea에서 @ 입력 시 멘션 메뉴 자동 오픈
  const [atIndex, setAtIndex] = useState<number | null>(null);

  async function handleFiles(list: FileList | null) {
    if (!list || list.length === 0) return;
    setUploading(true);
    for (const file of Array.from(list)) {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('channelId', channelId);
      const res = await uploadChatFile(fd);
      if (res?.error) { toast.error(res.error); continue; }
      if (res.attachment) setFiles((prev) => [...prev, res.attachment]);
    }
    setUploading(false);
    if (fileRef.current) fileRef.current.value = '';
  }

  // 멘션 메뉴: open → (카테고리 선택) → 항목 리스트
  const [menuOpen, setMenuOpen] = useState(false);
  const [categories, setCategories] = useState<{ type: string; label: string }[] | null>(null);
  const [activeCat, setActiveCat] = useState<{ type: string; label: string } | null>(null);
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<MentionInput[]>([]);
  const [highlightedCat, setHighlightedCat] = useState(-1);
  const [highlightedItem, setHighlightedItem] = useState(-1);
  const [atQuery, setAtQuery] = useState('');
  const filteredCats = useMemo(() => {
    if (!atQuery) return categories ?? [];
    const q = atQuery.replace(/\s/g, '').toLowerCase();
    return (categories ?? []).filter((c) => {
      // "멤버 멘션" → "멤버멘션" 으로 정규화 후 매칭
      const normalized = (c.label + '멘션').replace(/\s/g, '').toLowerCase();
      return normalized.includes(q) || c.label.replace(/\s/g, '').toLowerCase().includes(q);
    });
  }, [categories, atQuery]);
  const catListRef = useRef<HTMLDivElement>(null);
  const itemListRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen || categories) return;
    getMentionCategories().then(setCategories);
  }, [menuOpen, categories]);

  useEffect(() => {
    if (!activeCat) return;
    const t = setTimeout(async () => {
      const rows = await getMentionCandidates(query, activeCat.type);
      setItems(rows);
      setHighlightedItem(-1);
    }, 180);
    return () => clearTimeout(t);
  }, [activeCat, query]);

  useEffect(() => {
    if (highlightedItem < 0 || !itemListRef.current) return;
    const el = itemListRef.current.children[highlightedItem] as HTMLElement | undefined;
    el?.scrollIntoView({ block: 'nearest' });
  }, [highlightedItem]);

  function openMenu() {
    setMenuOpen((v) => !v);
    setActiveCat(null);
    setQuery('');
    setItems([]);
    setAtIndex(null);
  }

  function selectCategory(cat: { type: string; label: string }) {
    setActiveCat(cat);
    setQuery('');
    setItems([]);
    setHighlightedCat(-1);
    setHighlightedItem(-1);
  }

  function closeMenu() {
    // @ 인라인 트리거로 열린 경우 → @+쿼리 텍스트 제거
    if (atIndex !== null) {
      const removeEnd = atIndex + 1 + atQuery.length; // '@' 1자 + 쿼리 길이
      setBody((prev) => prev.slice(0, atIndex) + prev.slice(removeEnd));
      setTimeout(() => {
        if (textareaRef.current) {
          textareaRef.current.setSelectionRange(atIndex, atIndex);
          textareaRef.current.focus();
        }
      }, 0);
    }
    setMenuOpen(false);
    setActiveCat(null);
    setQuery('');
    setItems([]);
    setHighlightedCat(-1);
    setHighlightedItem(-1);
    setAtIndex(null);
    setAtQuery('');
  }

  function addMention(m: MentionInput) {
    if (!pending.some((p) => p.entity_type === m.entity_type && p.entity_id === m.entity_id)) {
      setPending((prev) => [...prev, m]);
    }
    // 인라인 @ 트리거였으면 @ + 이후 타이핑된 텍스트 제거
    if (atIndex !== null) {
      const cursor = textareaRef.current?.selectionStart ?? body.length;
      const before = body.slice(0, atIndex);
      const after = body.slice(cursor);
      setBody(before + after);
      // 커서를 @ 위치로 복원
      setTimeout(() => {
        textareaRef.current?.setSelectionRange(atIndex, atIndex);
        textareaRef.current?.focus();
      }, 0);
    }
    closeMenu();
  }

  function handleBodyChange(e: React.ChangeEvent<HTMLTextAreaElement>) {
    const val = e.target.value;
    setBody(val);
    if (val.trim()) onTyping?.();

    const cursor = e.target.selectionStart ?? val.length;
    const before = val.slice(0, cursor);
    // @ 뒤에 공백·줄바꿈이 없으면 인라인 트리거로 간주
    const match = /@([^\s@]*)$/.exec(before);
    if (match) {
      const idx = match.index;
      setAtIndex(idx);
      setAtQuery(match[1]);
      setHighlightedCat(-1);
      if (!menuOpen) {
        setMenuOpen(true);
        setActiveCat(null);
        setQuery('');
        setItems([]);
      }
    } else if (menuOpen && atIndex !== null) {
      // 공백 입력 또는 @ 삭제 → 메뉴 닫기
      closeMenu();
    }
  }

  const hasContent = !!body.trim() || pending.length > 0 || files.length > 0 || !!quotedMessage;

  async function submit() {
    if (!hasContent) return;
    setSending(true);
    const finalBody = quotedMessage
      ? `> [#${quotedMessage.channelName}] ${quotedMessage.author}: ${quotedMessage.body}${body.trim() ? `\n\n${body}` : ''}`
      : body;
    await onSend(finalBody, pending, files);
    setSending(false);
    setBody('');
    setPending([]);
    setFiles([]);
    onDismissQuote?.();
  }

  return (
    <div className="@container relative px-3 pt-1 pb-3">
      {quotedMessage && (
        <div className="mb-2 flex items-start gap-2 rounded-lg bg-[#f1f4f9] py-2 pr-1 pl-3">
          <div className="min-w-0 flex-1">
            <p className="mb-0.5 text-xs font-medium text-gray-600">#{quotedMessage.channelName}, {quotedMessage.author}</p>
            <p className="line-clamp-3 text-sm break-keep whitespace-pre-wrap text-gray-800 [overflow-wrap:anywhere]">{quotedMessage.body}</p>
          </div>
          <button type="button" onClick={onDismissQuote} aria-label="인용 빼기" className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-md text-gray-500 hover:text-gray-900 sm:h-8 sm:w-8">
            <X size={15} />
          </button>
        </div>
      )}
      {pending.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1">
          {pending.map((m, i) => (
            <span key={i} className={cn('inline-flex max-w-full items-center gap-1.5 rounded-md border pl-2.5 text-[13px] font-medium', entityChipClass(m.entity_type))}>
              <span className="flex-shrink-0 font-normal opacity-75">{ENTITY_LABEL[m.entity_type] ?? m.entity_type}</span>
              <span className="truncate">{m.label}</span>
              <button type="button" aria-label={`${m.label} 빼기`} onClick={() => setPending((prev) => prev.filter((_, j) => j !== i))} className="flex h-11 w-11 flex-shrink-0 items-center justify-center hover:opacity-70 sm:h-7 sm:w-7">
                <X size={13} />
              </button>
            </span>
          ))}
        </div>
      )}

      {(files.length > 0 || uploading) && (
        <div className="mb-2 flex flex-wrap gap-1">
          {files.map((f, i) => (
            <span key={i} className="inline-flex max-w-full items-center gap-1.5 rounded-md bg-gray-100 pl-2.5 text-[13px] text-gray-700">
              <Paperclip size={13} className="flex-shrink-0 opacity-70" />
              <span className="truncate">{f.file_name}</span>
              <button type="button" aria-label={`${f.file_name} 빼기`} onClick={() => setFiles((prev) => prev.filter((_, j) => j !== i))} className="flex h-11 w-11 flex-shrink-0 items-center justify-center hover:opacity-70 sm:h-7 sm:w-7">
                <X size={13} />
              </button>
            </span>
          ))}
          {uploading && <span className="self-center text-[13px] text-gray-500">올리는 중...</span>}
        </div>
      )}

      {menuOpen && (
        <div
          className="absolute bottom-full left-3 z-20 mb-1 w-72 max-w-[calc(100%-1.5rem)] overflow-hidden rounded-xl bg-white shadow-xl"
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              closeMenu();
              textareaRef.current?.focus();
            }
          }}
        >
          {!activeCat ? (
            <div className="max-h-80 overflow-y-auto p-1.5" ref={catListRef}>
              <p className="px-2.5 pt-1 pb-1.5 text-[13px] text-gray-500">
                {atQuery ? `"${atQuery}"(으)로 찾는 중` : '무엇을 언급할까요?'}
              </p>
              {filteredCats.map((cat, i) => (
                <button
                  key={cat.type}
                  onClick={() => selectCategory(cat)}
                  className={cn('flex h-11 w-full items-center rounded-md px-2.5 text-left text-sm text-gray-800 sm:h-9', highlightedCat === i ? 'bg-[#eef2f9]' : 'hover:bg-[#f5f7fb]')}
                >
                  <span className={cn('rounded-md border px-2 py-0.5 text-[13px] font-medium', entityChipClass(cat.type))}>{cat.label}</span>
                </button>
              ))}
              {categories && filteredCats.length === 0 && (
                <p className="px-2.5 py-3 text-[13px] text-gray-500">{atQuery ? `"${atQuery}"에 맞는 종류가 없습니다` : '언급할 수 있는 항목이 없습니다'}</p>
              )}
              {!categories && <p className="px-2.5 py-3 text-[13px] text-gray-500">불러오는 중...</p>}
            </div>
          ) : (
            <div>
              <div className="flex items-center border-b border-gray-100 pr-3">
                <button type="button" aria-label="종류 다시 고르기" onClick={() => { setActiveCat(null); setHighlightedItem(-1); }} className="flex h-11 w-11 flex-shrink-0 items-center justify-center text-gray-500 hover:text-gray-900">
                  <ChevronLeft size={16} />
                </button>
                <span className={cn('mr-2 flex-shrink-0 rounded-md border px-2 py-0.5 text-[13px] font-medium', entityChipClass(activeCat.type))}>{activeCat.label}</span>
                <input
                  autoFocus
                  value={query}
                  onChange={(e) => { setQuery(e.target.value); setHighlightedItem(-1); }}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowDown') {
                      e.preventDefault();
                      setHighlightedItem((p) => Math.min(p + 1, items.length - 1));
                    } else if (e.key === 'ArrowUp') {
                      e.preventDefault();
                      setHighlightedItem((p) => Math.max(p - 1, -1));
                    } else if (e.key === 'Enter') {
                      e.preventDefault();
                      if (highlightedItem >= 0 && items[highlightedItem]) {
                        addMention(items[highlightedItem]);
                      } else if (items.length === 1) {
                        addMention(items[0]);
                      }
                    } else if (e.key === 'Escape') {
                      e.preventDefault();
                      setActiveCat(null);
                      setHighlightedItem(-1);
                    }
                  }}
                  placeholder={`${activeCat.label} 검색`}
                  aria-label={`${activeCat.label} 검색`}
                  className="h-11 min-w-0 flex-1 text-sm outline-none"
                />
              </div>
              <div ref={itemListRef} className="max-h-56 overflow-y-auto p-1.5">
                {items.map((c, i) => (
                  <button
                    key={`${c.entity_type}-${c.entity_id}`}
                    onClick={() => addMention(c)}
                    className={cn('flex h-11 w-full items-center rounded-md px-2.5 text-left text-sm text-gray-800 sm:h-9', highlightedItem === i ? 'bg-[#eef2f9]' : 'hover:bg-[#f5f7fb]')}
                  >
                    <span className="truncate">{c.label}</span>
                  </button>
                ))}
                {items.length === 0 && (
                  <p className="px-2.5 py-3 text-[13px] text-gray-500">{query ? '찾는 항목이 없습니다' : '항목이 없습니다'}</p>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      <div className="rounded-xl border border-input bg-white transition-shadow focus-within:border-blue-400 focus-within:ring-3 focus-within:ring-blue-100">
        <input ref={fileRef} type="file" multiple className="hidden" onChange={(e) => handleFiles(e.target.files)} />
        <textarea
          ref={textareaRef}
          value={body}
          onChange={handleBodyChange}
          onKeyDown={(e) => {
            if (menuOpen && !activeCat && filteredCats.length > 0) {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setHighlightedCat((p) => Math.min(p + 1, filteredCats.length - 1));
                return;
              }
              if (e.key === 'ArrowUp') {
                e.preventDefault();
                setHighlightedCat((p) => Math.max(p - 1, 0));
                return;
              }
              if (e.key === 'Enter') {
                e.preventDefault();
                if (highlightedCat >= 0) {
                  selectCategory(filteredCats[highlightedCat]);
                } else if (filteredCats.length === 1) {
                  selectCategory(filteredCats[0]);
                }
                return;
              }
            }
            if (e.key === 'Escape' && menuOpen) { e.preventDefault(); closeMenu(); return; }
            if (e.key === 'Enter' && !e.shiftKey && !menuOpen) { e.preventDefault(); submit(); }
          }}
          placeholder={placeholder}
          aria-label={placeholder}
          rows={1}
          className="field-sizing-content block max-h-40 min-h-11 w-full resize-none bg-transparent px-3.5 pt-3 pb-1 text-sm leading-relaxed outline-none placeholder:text-gray-500"
        />
        <div className="flex items-center gap-0.5 p-1.5">
          <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading} aria-label="파일 첨부" title="파일 첨부" className={TOOL}>
            <Paperclip size={17} />
          </button>
          <button
            type="button"
            onClick={openMenu}
            aria-expanded={menuOpen}
            aria-label="거래처, 제품, 수주 등 언급하기"
            title="거래처, 제품, 수주 등 언급하기"
            className={cn(TOOL, menuOpen && 'bg-[#eaf0fb] text-[#17305f]')}
          >
            <AtSign size={17} />
          </button>
          <span className="ml-1.5 hidden text-xs text-gray-500 @md:block">Enter로 전송, Shift+Enter로 줄바꿈</span>
          <button
            type="button"
            onClick={submit}
            disabled={sending || !hasContent}
            aria-label="보내기"
            className="ml-auto flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-lg bg-primary text-white transition-colors hover:bg-primary/90 disabled:bg-gray-100 disabled:text-gray-400 sm:h-8 sm:w-8"
          >
            <Send size={15} />
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── 맥락 패널 ───
// 현재 채널 메시지에서 언급된 엔티티를 수집해 실시간 정보를 보여준다.

export interface ContextPanelProps {
  messages: Message[];
  onClose: () => void;
}

export function ContextPanel({ messages, onClose }: ContextPanelProps) {
  // 전체 메시지에서 고유 멘션 수집 (렌더 파생값 — effect에서 동기 setState 금지)
  const unique = useMemo(() => {
    const seen = new Set<string>();
    const arr: { entity_type: string; entity_id: string; label: string }[] = [];
    for (const m of messages) {
      for (const mn of m.message_mentions ?? []) {
        const key = `${mn.entity_type}:${mn.entity_id}`;
        if (!seen.has(key)) {
          seen.add(key);
          arr.push(mn);
        }
      }
    }
    return arr;
  }, [messages]);

  const [fetched, setFetched] = useState<EntityDetail[] | null>(null);

  useEffect(() => {
    if (unique.length === 0) return;
    let alive = true;
    getChatEntityDetails(unique).then((d) => { if (alive) setFetched(d); });
    return () => { alive = false; };
  }, [unique]);

  const details = unique.length === 0 ? [] : (fetched ?? []);
  const loading = unique.length > 0 && fetched === null;

  // entity_type별로 그룹핑
  const grouped = new Map<string, EntityDetail[]>();
  for (const d of details) {
    const cur = grouped.get(d.entity_type) ?? [];
    cur.push(d);
    grouped.set(d.entity_type, cur);
  }

  return (
    <aside className="absolute inset-0 z-30 flex flex-shrink-0 flex-col bg-white md:static md:w-72 md:rounded-r-2xl md:border-l md:border-gray-100">
      <div className="flex h-14 items-center justify-between border-b border-gray-100 pr-2 pl-4">
        <h2 className="text-sm font-semibold text-gray-900">언급된 항목</h2>
        <button type="button" onClick={onClose} aria-label="닫기" className="flex h-11 w-11 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-900 md:h-8 md:w-8">
          <X size={16} />
        </button>
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {loading && (
          <div className="flex items-center justify-center py-8 text-gray-500">
            <Loader2 size={16} className="animate-spin mr-2" />
            <span className="text-sm">불러오는 중...</span>
          </div>
        )}

        {!loading && details.length === 0 && (
          <div className="px-4 py-8 text-center">
            <p className="text-sm font-medium text-gray-700">아직 언급된 항목이 없습니다</p>
            <p className="mt-1 text-[13px] break-keep text-gray-500">글을 쓸 때 @ 버튼으로 거래처나 수주를 고르면 여기에 모입니다.</p>
          </div>
        )}

        {!loading && [...grouped.entries()].map(([type, items]) => (
          <div key={type}>
            <h3 className="mb-1 px-2 text-[13px] font-medium text-gray-500">{ENTITY_LABEL[type] ?? type}</h3>
            <div>
              {items.map((item) => (
                <a
                  key={item.entity_id}
                  href={item.href}
                  className="flex min-h-11 items-center justify-between gap-2 rounded-lg px-2 py-2 transition-colors hover:bg-[#f5f7fb]"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-gray-900">{item.label}</p>
                    {item.info && (
                      <p className="mt-0.5 text-[13px] text-gray-500">{item.info}</p>
                    )}
                  </div>
                  <ChevronRight size={16} className="flex-shrink-0 text-gray-400" />
                </a>
              ))}
            </div>
          </div>
        ))}
      </div>
    </aside>
  );
}
