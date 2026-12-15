// PREVIEW_MODE=true 일 때 쓰는 채팅 예시 — 오늘을 기준으로 만든다
import dayjs from 'dayjs';
import { previewMembers } from '@/lib/previewAttendance';
import { ENTITY_REGISTRY, entityHref } from '@/lib/moduleRegistry';
import type { EntityDetail, MentionInput } from '@/actions/chat';

const at = (daysAgo: number, hour: number, minute: number) =>
  dayjs().subtract(daysAgo, 'day').hour(hour).minute(minute).second(0).toISOString();

export function previewChannels() {
  const members = previewMembers();
  return [
    { id: 'prev-ch-0', name: '전체 공지', kind: 'channel', partner_id: null, partner_name: null, unread: 0, muted: false },
    { id: 'prev-ch-1', name: '영업팀', kind: 'channel', partner_id: null, partner_name: null, unread: 0, muted: false },
    { id: 'prev-ch-2', name: '물류·출고', kind: 'channel', partner_id: null, partner_name: null, unread: 4, muted: false },
    { id: 'prev-ch-3', name: 'A/S 접수', kind: 'channel', partner_id: null, partner_name: null, unread: 0, muted: true },
    ...members.slice(0, 3).map((m, i) => ({
      id: `prev-dm-${i + 1}`, name: '', kind: 'dm', partner_id: m.user_id, partner_name: m.name, unread: i === 1 ? 2 : 0, muted: false,
    })),
  ];
}

interface Draft {
  who: number; // 0 = 나, 1~ = 팀원
  at: string;
  body: string;
  mentions?: MentionInput[];
  reactions?: [string, number][];
  replyTo?: number;
  system?: boolean;
}

const order: MentionInput = { entity_type: 'order', entity_id: 'prev-ord-001', label: 'ORD-2026-031' };
const company: MentionInput = { entity_type: 'company', entity_id: 'prev-comp-0000-0000-000000000002', label: 'BB전자' };
const product: MentionInput = { entity_type: 'product', entity_id: 'prev-prod-0000-0000-000000000001', label: '무선 바코드 스캐너 BT-100' };

const SALES: Draft[] = [
  { who: 1, at: at(1, 16, 4), body: 'BB전자에서 스캐너 추가 견적을 요청했어요. 수량은 40대입니다.', mentions: [company, product] },
  { who: 1, at: at(1, 16, 6), body: '지난번 단가 그대로 가도 될까요?' },
  { who: 0, at: at(1, 16, 21), body: '30대 넘으면 5% 낮춰서 보내 주세요.', reactions: [['👍', 2]] },
  { who: 2, at: at(1, 16, 40), body: '재고는 25대 있고, 나머지는 다음 주 화요일에 들어옵니다.' },
  { who: 0, at: at(0, 9, 2), body: 'ORD-2026-031 수주가 확정되었습니다.', system: true },
  { who: 2, at: at(0, 9, 14), body: 'AA유통 건 오늘 오후에 출고 나갑니다. 송장 번호 나오면 여기에 남길게요.', mentions: [order], reactions: [['🙏', 1], ['👀', 1]] },
  { who: 1, at: at(0, 9, 18), body: '확인했습니다. 거래처에 먼저 안내해 둘게요.' },
  { who: 0, at: at(0, 9, 25), body: '출고 전에 수량 한 번만 더 확인해 주세요.', replyTo: 5 },
  { who: 2, at: at(0, 9, 31), body: '방금 확인했고 이상 없습니다.', replyTo: 5 },
  { who: 3, at: at(0, 10, 2), body: '다음 주 전시회 자료는 공유 폴더에 올려 두었습니다.\n수정할 부분 있으면 금요일까지 알려 주세요.' },
];

const SHORT: Draft[] = [
  { who: 2, at: at(0, 8, 50), body: '오늘 오전 입고 두 건 있습니다.' },
  { who: 0, at: at(0, 8, 55), body: '네, 창고에 전달하겠습니다.' },
];

export function previewMessages(channelId: string) {
  if (channelId === 'prev-ch-0') return [];
  const members = previewMembers();
  const drafts = channelId === 'prev-ch-1' ? SALES : SHORT;
  return drafts.map((d, i) => ({
    id: `${channelId}-m${i}`,
    channel_id: channelId,
    author_id: d.who === 0 ? 'preview' : members[d.who - 1].user_id,
    author_name: d.who === 0 ? '홍길동' : members[d.who - 1].name,
    body: d.body,
    is_system: d.system ?? false,
    created_at: d.at,
    edited_at: null,
    reply_to: d.replyTo == null ? null : `${channelId}-m${d.replyTo}`,
    message_mentions: d.mentions ?? [],
    message_reactions: (d.reactions ?? []).flatMap(([emoji, count]) =>
      Array.from({ length: count }, (_, n) => ({ emoji, user_id: n === 0 ? 'preview' : members[0].user_id }))),
    message_attachments: [],
  }));
}

export const previewMessageById = (id: string) =>
  previewMessages(id.replace(/-m\d+$/, '')).find((m) => m.id === id) ?? null;

export const previewMentionCategories = () => ENTITY_REGISTRY.map((e) => ({ type: e.type, label: e.label }));

export function previewMentionCandidates(query: string, type: string): MentionInput[] {
  const all: MentionInput[] = type === 'user'
    ? previewMembers().map((m) => ({ entity_type: 'user', entity_id: m.user_id, label: m.name }))
    : [order, company, product].filter((m) => m.entity_type === type);
  return all.filter((m) => m.label.includes(query.trim()));
}

const DETAIL: Record<string, string> = { order: '확정, 4,280,000원', company: '활성', product: '재고 25개' };

export const previewEntityDetails = (mentions: MentionInput[]): EntityDetail[] =>
  mentions.map((m) => ({ ...m, info: DETAIL[m.entity_type] ?? '', href: entityHref(m.entity_type, m.entity_id) }));
