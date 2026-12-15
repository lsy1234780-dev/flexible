'use client';

// 대화와 멘션 — 나를 멘션한 메시지 + 레코드(수주·A/S 등)에 달린 대화. 누르면 그 자리로 이동.

import { useMemo, useState } from 'react';
import Link from 'next/link';
import dayjs from 'dayjs';
import { Bot } from 'lucide-react';
import EmptyState from '@/components/EmptyState';
import { TabBar } from '@/components/ui/tab-bar';
import { cn } from '@/lib/utils';
import { entityHref, ENTITY_LABEL } from '@/lib/entityLink';
import type { MyMention, RecordActivity } from '@/actions/chat';

const INITIAL_COUNT = 8;

type Tab = 'all' | 'mention' | 'record';

interface FeedItem {
  key: string;
  kind: 'mention' | 'record';
  author: string;
  where: string;            // 어디서 (#채널, 수주 ORD-…)
  body: string;
  time: string | null;      // ISO
  unread: boolean;
  isSystem: boolean;
  href: string | null;
}

function entityName(type: string, label: string | null): string {
  return [ENTITY_LABEL[type] ?? type, label].filter(Boolean).join(' ');
}

function recordHref(type: string | null, id: string | null): string | null {
  const href = type && id ? entityHref(type, id) : '#';
  return href === '#' ? null : href;
}

function buildFeed(mentions: MyMention[], activity: RecordActivity[]): FeedItem[] {
  const fromMentions = mentions.map((m): FeedItem => {
    const isRecord = !!m.entity_type && !!m.entity_id;
    const channel = m.channel_kind === 'dm' ? '개인 메시지' : (m.channel_name ? `#${m.channel_name}` : '채팅');
    return {
      key: `mention-${m.message_id}`,
      kind: 'mention',
      author: m.author_name ?? '사용자',
      where: isRecord ? entityName(m.entity_type!, m.entity_label ?? m.channel_name) : channel,
      body: m.body,
      time: m.created_at,
      unread: m.is_unread,
      isSystem: false,
      href: isRecord
        ? recordHref(m.entity_type, m.entity_id)
        : m.channel_id ? `/chat?channel=${m.channel_id}` : '/chat',
    };
  });

  // 멘션과 중복되는 메시지는 멘션 쪽만 남긴다
  const mentionIds = new Set(mentions.map((m) => m.message_id));
  const fromRecords = activity.filter((a) => !mentionIds.has(a.message_id)).map((a): FeedItem => ({
    key: `record-${a.message_id}`,
    kind: 'record',
    author: a.author_name ?? '사용자',
    where: a.entity_type ? entityName(a.entity_type, a.entity_label) : (a.entity_label ?? '업무 대화'),
    body: a.body,
    time: a.created_at,
    unread: a.is_unread,
    isSystem: a.is_system,
    href: recordHref(a.entity_type, a.entity_id),
  }));

  return [...fromMentions, ...fromRecords]
    .sort((x, y) => dayjs(y.time ?? 0).valueOf() - dayjs(x.time ?? 0).valueOf());
}

function formatTime(time: string): string {
  const t = dayjs(time);
  return t.isSame(dayjs(), 'day') ? t.format('HH:mm') : t.format('M월 D일 HH:mm');
}

export default function InboxFeed({ mentions, activity }: { mentions: MyMention[]; activity: RecordActivity[] }) {
  const [tab, setTab] = useState<Tab>('all');
  const [expanded, setExpanded] = useState(false);
  const items = useMemo(() => buildFeed(mentions, activity), [mentions, activity]);

  const matched = tab === 'all' ? items : items.filter((i) => i.kind === tab);
  const shown = expanded ? matched : matched.slice(0, INITIAL_COUNT);
  const hiddenCount = matched.length - shown.length;

  return (
    <section className="rounded-2xl bg-white px-5 pt-5 pb-3 shadow-sm">
      <h2 className="font-semibold tracking-tight text-gray-900">대화와 멘션</h2>
      <div className="mt-2">
        <TabBar
          label="대화 종류"
          value={tab}
          onChange={setTab}
          tabs={[
            { key: 'all', label: '전체', count: items.length },
            { key: 'mention', label: '나를 멘션', count: items.filter((i) => i.kind === 'mention').length },
            { key: 'record', label: '업무 대화', count: items.filter((i) => i.kind === 'record').length },
          ]}
        />
      </div>

      {matched.length === 0 && (
        <EmptyState
          title={tab === 'mention' ? '나를 멘션한 메시지가 없습니다' : '새로운 대화가 없습니다'}
          description="수주나 A/S 화면에서 나눈 대화도 여기에 모입니다."
          className="py-10"
        />
      )}

      <ul className="divide-y divide-gray-100">
        {shown.map((item) => (
          <li key={item.key}>
            {item.href
              ? <Link href={item.href} className="-mx-2 block rounded-lg px-2 transition-colors hover:bg-[#f5f7fb]"><FeedRow item={item} /></Link>
              : <FeedRow item={item} />}
          </li>
        ))}
      </ul>

      {hiddenCount > 0 && (
        <button type="button" onClick={() => setExpanded(true)} className="mt-1 min-h-11 w-full rounded-lg text-sm font-medium text-gray-600 hover:bg-[#f5f7fb] hover:text-gray-900">
          {hiddenCount}건 더 보기
        </button>
      )}
    </section>
  );
}

function FeedRow({ item }: { item: FeedItem }) {
  return (
    <span className="flex items-center gap-3 py-3">
      <span
        aria-hidden
        className={cn(
          'grid h-9 w-9 flex-shrink-0 place-items-center rounded-full text-sm font-semibold',
          item.isSystem ? 'bg-gray-100 text-gray-500' : 'bg-[#dfe8f8] text-primary',
        )}
      >
        {item.isSystem ? <Bot size={16} /> : item.author.slice(0, 1)}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          <span className={cn('flex-shrink-0 text-sm text-gray-900', item.unread ? 'font-semibold' : 'font-medium')}>{item.author}</span>
          <span className="truncate text-[13px] text-gray-500">{item.where}</span>
          {item.time && <span className="ml-auto flex-shrink-0 text-[13px] text-gray-500 tabular-nums">{formatTime(item.time)}</span>}
        </span>
        <span className="mt-0.5 flex items-center gap-2">
          <span className={cn('truncate text-sm', item.unread ? 'text-gray-900' : 'text-gray-600')}>{item.body}</span>
          {item.unread && (
            <span className="ml-auto h-2 w-2 flex-shrink-0 rounded-full bg-blue-600">
              <span className="sr-only">안 읽음</span>
            </span>
          )}
        </span>
      </span>
    </span>
  );
}
