'use server';

import { after } from 'next/server';
import { createClient, createAdminClient } from '@/lib/supabase/server';
import { getCurrentWorkspaceId } from '@/lib/workspace';
import { getCurrentUser } from '@/actions/auth';
import { getEnabledModules } from '@/actions/modules';
import { entitiesForModules, getEntityDef } from '@/lib/moduleRegistry';
import { sendPushToUsers } from '@/lib/push/webPush';
import { formatMoney } from '@/lib/money';

export interface MentionInput {
  entity_type: string;
  entity_id: string;
  label: string;
}

// ─── 채널 ───

export async function getChannels() {
  if (process.env.PREVIEW_MODE === 'true') return (await import('@/lib/previewChat')).previewChannels();
  const supabase = await createClient();

  // 공개 채널 + 내 DM (상대 이름 + 안읽음 포함)
  let { data, error } = await supabase.rpc('get_my_channels');
  if (error) throw new Error(error.message);

  // chat 모듈 켜고 처음 들어오면 #general 자동 생성(멱등)
  if (!data || data.length === 0) {
    const ws = await getCurrentWorkspaceId();
    await supabase.rpc('seed_default_channels', { p_ws: ws });
    ({ data, error } = await supabase.rpc('get_my_channels'));
    if (error) throw new Error(error.message);
  }
  return data ?? [];
}

// 채널 진입 시 읽음 처리
export async function markChannelRead(channelId: string) {
  if (process.env.PREVIEW_MODE === 'true') return;
  const supabase = await createClient();
  await supabase.rpc('mark_channel_read', { p_channel: channelId });
}

// 채널별 알림 끄기/켜기 — 푸시만 끄고 안읽음 표시는 유지
export async function setChannelMuted(channelId: string, muted: boolean) {
  if (process.env.PREVIEW_MODE === 'true') return { success: true };
  const supabase = await createClient();
  const { error } = await supabase.rpc('set_channel_muted', { p_channel: channelId, p_muted: muted });
  if (error) return { error: error.message };
  return { success: true };
}

// ─── 메시지 검색 (pg_trgm + ilike, RLS가 내가 볼 수 있는 메시지만 필터) ───

export interface MessageSearchResult {
  id: string;
  channel_id: string;
  body: string;
  author_name: string | null;
  created_at: string;
  channel_name: string | null;
  channel_kind: string | null;
}

export async function searchMessages(query: string, limit = 20): Promise<MessageSearchResult[]> {
  if (process.env.PREVIEW_MODE === 'true') return [];
  const q = query.trim();
  if (q.length < 2) return [];
  const supabase = await createClient();
  // ilike 와일드카드 이스케이프 (%, _, \)
  const escaped = q.replace(/[\\%_]/g, (c) => `\\${c}`);
  const { data, error } = await supabase
    .from('messages')
    .select('id, channel_id, body, author_name, created_at, channels(name, kind)')
    .ilike('body', `%${escaped}%`)
    .is('deleted_at', null)
    .not('channel_id', 'is', null)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);

  type Row = {
    id: string; channel_id: string; body: string; author_name: string | null; created_at: string;
    channels: { name: string | null; kind: string | null } | null;
  };
  return ((data ?? []) as unknown as Row[]).map((r) => ({
    id: r.id,
    channel_id: r.channel_id,
    body: r.body,
    author_name: r.author_name,
    created_at: r.created_at,
    channel_name: r.channels?.name ?? null,
    channel_kind: r.channels?.kind ?? null,
  }));
}

// ─── 다이렉트 메시지 ───

export interface WorkspaceMember {
  user_id: string;
  name: string;
  email: string;
  department: string | null;
}

export async function getWorkspaceMembers(): Promise<WorkspaceMember[]> {
  if (process.env.PREVIEW_MODE === 'true') return (await import('@/lib/previewAttendance')).previewMembers();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('get_workspace_members');
  if (error) throw new Error(error.message);
  return (data ?? []) as WorkspaceMember[];
}

export async function startDirectMessage(otherUserId: string) {
  if (process.env.PREVIEW_MODE === 'true') return { error: '미리보기 모드에서는 사용할 수 없습니다' };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('get_or_create_dm', { p_other: otherUserId });
  if (error) return { error: error.message };
  return { success: true, id: data as string };
}

// ─── 레코드 → 채팅 공유 (역방향) ───
// 어느 레코드 화면이든 <ShareToChat>가 호출. 엔티티를 멘션으로 붙인 메시지를
// 지정 채널 또는 사람(DM)에게 메모와 함께 전송한다.
export async function shareToChat(params: {
  dest: { type: 'channel' | 'user'; id: string };
  note: string;
  mention: MentionInput;
}) {
  let channelId: string;
  if (params.dest.type === 'user') {
    const dm = await startDirectMessage(params.dest.id);
    if ('error' in dm || !dm.id) return { error: ('error' in dm && dm.error) || 'DM 생성 실패' };
    channelId = dm.id;
  } else {
    channelId = params.dest.id;
  }
  const res = await sendMessage(channelId, params.note ?? '', [params.mention]);
  if (res?.error) return { error: res.error };
  return { success: true, channelId };
}

// 나(@user)를 멘션한 메시지 알림 (안읽음 여부 포함)
export interface MyMention {
  message_id: string;
  channel_id: string | null;
  channel_name: string | null;
  channel_kind: string | null;
  author_name: string | null;
  body: string;
  created_at: string;
  is_unread: boolean;
  // 레코드 스레드에서 멘션된 경우 — 인박스에서 레코드로 딥링크 (070)
  entity_type: string | null;
  entity_id: string | null;
  entity_label: string | null;
}

export async function getMyMentions(limit = 20): Promise<MyMention[]> {
  if (process.env.PREVIEW_MODE === 'true') return (await import('@/lib/previewInbox')).previewMentions();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('get_my_mentions', { p_limit: limit });
  if (error) throw new Error(error.message);
  return (data ?? []) as MyMention[];
}

// 이 레코드를 멘션한 대화들 (역링크 — 레코드 화면의 "관련 대화" 패널).
// RLS(mentions_select)가 내가 볼 수 있는 메시지의 멘션만 반환 → 남의 DM은 자동 제외.
export interface RecordMention {
  message_id: string;
  channel_id: string | null;
  channel_name: string | null;
  channel_kind: string | null;
  author_name: string | null;
  body: string;
  created_at: string;
}

export async function getRecordMentions(entityType: string, entityId: string): Promise<RecordMention[]> {
  if (process.env.PREVIEW_MODE === 'true') return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('message_mentions')
    .select('message_id, created_at, messages(id, body, author_name, created_at, channel_id, deleted_at, channels(name, kind))')
    .eq('entity_type', entityType)
    .eq('entity_id', entityId)
    .order('created_at', { ascending: false })
    .limit(30);
  if (error) throw new Error(error.message);

  type Row = {
    message_id: string;
    messages: {
      id: string; body: string; author_name: string | null; created_at: string;
      channel_id: string | null; deleted_at: string | null;
      channels: { name: string | null; kind: string | null } | null;
    } | null;
  };

  return ((data ?? []) as unknown as Row[])
    .filter((r) => r.messages && !r.messages.deleted_at)
    .map((r) => ({
      message_id: r.message_id,
      channel_id: r.messages!.channel_id,
      channel_name: r.messages!.channels?.name ?? null,
      channel_kind: r.messages!.channels?.kind ?? null,
      author_name: r.messages!.author_name,
      body: r.messages!.body,
      created_at: r.messages!.created_at,
    }));
}

export async function createChannel(name: string) {
  if (process.env.PREVIEW_MODE === 'true') return { error: '미리보기 모드에서는 사용할 수 없습니다' };
  const clean = name.trim().replace(/^#/, '').replace(/\s+/g, '-').toLowerCase();
  if (!clean) return { error: '채널 이름을 입력하세요' };
  const supabase = await createClient();
  const workspaceId = await getCurrentWorkspaceId();
  const { data: claimsData } = await supabase.auth.getClaims();

  // getUser() 대신 getClaims(): 로컬 서명 검증(네트워크 왕복 없음). RBAC 프레시니스가 필요없는 단순 인증 확인 자리.

  const user = claimsData?.claims ? { id: claimsData.claims.sub, email: claimsData.claims.email, user_metadata: claimsData.claims.user_metadata, app_metadata: claimsData.claims.app_metadata } : null;

  const { data, error } = await supabase
    .from('channels')
    .insert({ workspace_id: workspaceId, name: clean, kind: 'channel', created_by: user?.id ?? null })
    .select('id')
    .single();
  if (error) return { error: error.message };
  return { success: true, id: data.id };
}

// ─── 메시지 ───

const MESSAGE_COLUMNS =
  'id, channel_id, author_id, author_name, body, is_system, created_at, edited_at, reply_to, message_mentions(entity_type, entity_id, label), message_reactions(emoji, user_id), message_attachments(id, storage_path, file_name, mime_type, size_bytes)';

// 최신 N개 (오래된→최신 정렬로 반환).
// 주의: desc로 떠서 뒤집는다 — asc+limit이면 "가장 오래된 N개"가 잡혀 최신 메시지가 안 보인다.
export async function getMessages(channelId: string, limit = 100) {
  if (process.env.PREVIEW_MODE === 'true') return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('messages')
    .select(MESSAGE_COLUMNS)
    .eq('channel_id', channelId)
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return (data ?? []).reverse();
}

// 커서 페이지네이션 — 무한 스크롤용. before(ISO created_at) 이전 메시지를 최신순으로 limit개.
// 커서는 created_at: 같은 ms 충돌은 SMB 규모에서 사실상 없고, 있어도 스크롤 한 번 더로 복구된다.
export interface MessagesPage {
  messages: Awaited<ReturnType<typeof getMessages>>;
  hasMore: boolean;
}

export async function getMessagesPage(
  channelId: string,
  before: string | null = null,
  limit = 50,
): Promise<MessagesPage> {
  if (process.env.PREVIEW_MODE === 'true') return { messages: (await import('@/lib/previewChat')).previewMessages(channelId), hasMore: false };
  const supabase = await createClient();
  let q = supabase
    .from('messages')
    .select(MESSAGE_COLUMNS)
    .eq('channel_id', channelId)
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .limit(limit + 1); // 한 개 더 떠서 hasMore 판정
  if (before) q = q.lt('created_at', before);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  const rows = data ?? [];
  const hasMore = rows.length > limit;
  return { messages: rows.slice(0, limit).reverse(), hasMore };
}

// 재연결 백필 — after(ISO) 이후의 신규 메시지만 (오래된→최신).
// 끊긴 사이의 편집/삭제까지는 못 잡지만(희귀), 핵심인 신규 메시지는 놓치지 않는다.
export async function getMessagesSince(channelId: string, after: string, limit = 100) {
  if (process.env.PREVIEW_MODE === 'true') return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('messages')
    .select(MESSAGE_COLUMNS)
    .eq('channel_id', channelId)
    .is('deleted_at', null)
    .gt('created_at', after)
    .order('created_at', { ascending: true })
    .limit(limit);
  if (error) throw new Error(error.message);
  return data ?? [];
}

// 단건 조회 — realtime 이벤트 수신 시 그 메시지 하나만 다시 그린다(전체 재조회 제거).
// 삭제됐으면 null → 호출부가 목록에서 제거.
export async function getMessageById(messageId: string) {
  if (process.env.PREVIEW_MODE === 'true') return (await import('@/lib/previewChat')).previewMessageById(messageId);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('messages')
    .select(MESSAGE_COLUMNS)
    .eq('id', messageId)
    .is('deleted_at', null)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

// ─── 레코드 스레드 (F안 핵심) ───
// 레코드(수주·제품·거래처·A/S)에 직접 붙는 대화. 채널은 첫 메시지 시점에 지연 생성(070).

export interface RecordThreadData {
  channelId: string | null;   // null = 아직 대화 없음 (채널 미생성)
  messages: Awaited<ReturnType<typeof getMessages>>;
}

export async function getRecordThread(entityType: string, entityId: string): Promise<RecordThreadData> {
  if (process.env.PREVIEW_MODE === 'true') return { channelId: null, messages: [] };
  const supabase = await createClient();
  const { data: channel } = await supabase
    .from('channels')
    .select('id')
    .eq('kind', 'record')
    .eq('entity_type', entityType)
    .eq('entity_id', entityId)
    .maybeSingle();
  if (!channel) return { channelId: null, messages: [] };
  return { channelId: channel.id, messages: await getMessages(channel.id) };
}

// 레코드 스레드에 메시지 전송 — 채널이 없으면 만들고 보낸다.
export async function sendRecordMessage(
  entityType: string,
  entityId: string,
  entityLabel: string,
  body: string,
  mentions: MentionInput[] = [],
  attachments: AttachmentInput[] = [],
) {
  const supabase = await createClient();
  const workspaceId = await getCurrentWorkspaceId();
  const { data: channelId, error } = await supabase.rpc('get_or_create_record_channel', {
    p_ws: workspaceId,
    p_type: entityType,
    p_id: entityId,
    p_label: entityLabel,
  });
  if (error || !channelId) return { error: error?.message ?? '스레드 생성 실패' };
  const res = await sendMessage(channelId as string, body, mentions, null, attachments);
  if (res?.error) return { error: res.error };
  return { success: true, channelId: channelId as string };
}

// ERP 이벤트 → 레코드 스레드에 시스템 메시지 게시 (ERP 봇).
// 상태 전이 액션(수주 확정·출고·취소, 입고 등)이 호출한다.
// 이벤트 게시 실패가 본 작업을 막으면 안 되므로 절대 throw하지 않는다.
export async function postRecordEvent(
  entityType: string,
  entityId: string,
  entityLabel: string,
  body: string,
) {
  try {
    const enabled = await getEnabledModules();
    if (!enabled.includes('chat')) return; // chat 모듈 꺼진 워크스페이스는 조용히 스킵

    const supabase = await createClient();
    const workspaceId = await getCurrentWorkspaceId();
    const { data: channelId, error } = await supabase.rpc('get_or_create_record_channel', {
      p_ws: workspaceId,
      p_type: entityType,
      p_id: entityId,
      p_label: entityLabel,
    });
    if (error || !channelId) return;

    const me = await getCurrentUser();
    await supabase.from('messages').insert({
      workspace_id: workspaceId,
      channel_id: channelId as string,
      author_id: me?.id ?? null,
      author_name: me?.name ?? '시스템',
      body,
      is_system: true,
    });
  } catch {
    // 이벤트 기록은 부가 기능 — 실패해도 무시
  }
}

// 레코드 스레드 최근 활동 (인박스 피드)
export interface RecordActivity {
  message_id: string;
  channel_id: string;
  author_name: string | null;
  body: string;
  is_system: boolean;
  created_at: string;
  entity_type: string | null;
  entity_id: string | null;
  entity_label: string | null;
  is_unread: boolean;
}

export async function getRecordActivity(limit = 20): Promise<RecordActivity[]> {
  if (process.env.PREVIEW_MODE === 'true') return (await import('@/lib/previewInbox')).previewRecordActivity();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('get_record_activity', { p_limit: limit });
  if (error) throw new Error(error.message);
  return (data ?? []) as RecordActivity[];
}

export interface AttachmentInput {
  storage_path: string;
  file_name: string;
  mime_type: string | null;
  size_bytes: number | null;
}

export async function sendMessage(
  channelId: string,
  body: string,
  mentions: MentionInput[] = [],
  replyTo: string | null = null,
  attachments: AttachmentInput[] = [],
) {
  if (process.env.PREVIEW_MODE === 'true') return { error: '미리보기 모드에서는 사용할 수 없습니다' };
  const text = body.trim();
  if (!text && mentions.length === 0 && attachments.length === 0) return { error: '메시지를 입력하세요' };

  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();

  // getUser() 대신 getClaims(): 로컬 서명 검증(네트워크 왕복 없음). RBAC 프레시니스가 필요없는 단순 인증 확인 자리.

  const user = claimsData?.claims ? { id: claimsData.claims.sub, email: claimsData.claims.email, user_metadata: claimsData.claims.user_metadata, app_metadata: claimsData.claims.app_metadata } : null;
  if (!user) return { error: '로그인이 필요합니다' };

  const workspaceId = await getCurrentWorkspaceId();
  const me = await getCurrentUser();

  const { data: msg, error } = await supabase
    .from('messages')
    .insert({
      workspace_id: workspaceId,
      channel_id: channelId,
      author_id: me?.id ?? null,
      author_name: me?.name ?? '사용자',
      body: text,
      reply_to: replyTo,
    })
    .select('id')
    .single();
  if (error || !msg) return { error: error?.message ?? '전송 실패' };

  if (mentions.length > 0) {
    // upsert + ignoreDuplicates: 답글이면 075 트리거가 부모 멘션을 이미 상속해뒀을 수 있어
    // 같은 (message_id, entity_type, entity_id)를 다시 넣으면 충돌한다 — 조용히 무시하고 통과.
    const { error: mErr } = await supabase.from('message_mentions').upsert(
      mentions.map((m) => ({
        workspace_id: workspaceId,
        message_id: msg.id,
        entity_type: m.entity_type,
        entity_id: m.entity_id,
        label: m.label,
      })),
      { onConflict: 'message_id,entity_type,entity_id', ignoreDuplicates: true },
    );
    if (mErr) return { error: mErr.message };
  }

  if (attachments.length > 0) {
    const { error: aErr } = await supabase.from('message_attachments').insert(
      attachments.map((a) => ({
        workspace_id: workspaceId,
        message_id: msg.id,
        storage_path: a.storage_path,
        file_name: a.file_name,
        mime_type: a.mime_type,
        size_bytes: a.size_bytes,
      })),
    );
    if (aErr) return { error: aErr.message };
  }

  // 웹푸시 (응답 반환 후 실행 — 전송 지연 없음, 실패해도 무시)
  after(() =>
    notifyMessagePush({
      channelId,
      authorId: user.id as string,
      authorName: me?.name ?? '사용자',
      body: text,
      mentionedUserIds: mentions.filter((m) => m.entity_type === 'user').map((m) => m.entity_id),
    }),
  );

  return { success: true, id: msg.id };
}

// 푸시 수신자 결정 + 발송: @유저 멘션 대상 + (DM이면) 상대방. 본인 제외.
// admin client 사용: 채널 메타/멤버 조회는 발송용 서버 작업(응답에 노출 안 됨).
async function notifyMessagePush(params: {
  channelId: string;
  authorId: string;
  authorName: string;
  body: string;
  mentionedUserIds: string[];
}) {
  try {
    const admin = createAdminClient();
    const { data: channel } = await admin
      .from('channels')
      .select('id, name, kind')
      .eq('id', params.channelId)
      .maybeSingle();
    if (!channel) return;

    const targets = new Set(params.mentionedUserIds);
    if (channel.kind === 'dm') {
      const { data: members } = await admin
        .from('channel_members')
        .select('user_id')
        .eq('channel_id', params.channelId);
      for (const m of members ?? []) targets.add(m.user_id);
    }
    targets.delete(params.authorId);
    if (targets.size === 0) return;

    // 이 채널을 뮤트한 유저 제외 (096)
    const { data: mutedRows } = await admin
      .from('channel_members')
      .select('user_id')
      .eq('channel_id', params.channelId)
      .eq('muted', true)
      .in('user_id', [...targets]);
    for (const r of mutedRows ?? []) targets.delete(r.user_id);
    if (targets.size === 0) return;

    // DND(알림 일시중지) 중인 유저 제외 (096)
    const { data: dndRows } = await admin
      .from('notification_settings')
      .select('user_id')
      .in('user_id', [...targets])
      .gt('dnd_until', new Date().toISOString());
    for (const r of dndRows ?? []) targets.delete(r.user_id);
    if (targets.size === 0) return;

    const where =
      channel.kind === 'dm' ? 'DM' : channel.kind === 'record' ? (channel.name ?? '레코드') : `#${channel.name}`;
    const bodyText = params.body.length > 120 ? `${params.body.slice(0, 120)}…` : params.body;

    await sendPushToUsers([...targets], {
      title: `${params.authorName} · ${where}`,
      body: bodyText || '(첨부 파일)',
      url: `/chat?channel=${params.channelId}`,
      tag: params.channelId, // 같은 채널 알림은 겹쳐 표시
    });
  } catch {
    // 부가 기능 — 실패 무시
  }
}

// 파일 업로드 (서버에서 Storage로) → 첨부 메타데이터 반환
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg', 'image/png', 'image/gif', 'image/webp',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain', 'text/csv',
  'application/zip',
]);

const ALLOWED_EXTENSIONS = new Set([
  'jpg', 'jpeg', 'png', 'gif', 'webp',
  'pdf', 'doc', 'docx', 'xls', 'xlsx',
  'txt', 'csv', 'zip',
]);

export async function uploadChatFile(formData: FormData) {
  if (process.env.PREVIEW_MODE === 'true') return { error: '미리보기 모드에서는 사용할 수 없습니다' };
  const file = formData.get('file') as File | null;
  const channelId = formData.get('channelId') as string | null;
  if (!file || !channelId) return { error: '파일이 없습니다' };
  if (file.size > 25 * 1024 * 1024) return { error: '파일은 25MB 이하만 가능합니다' };

  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return { error: `허용되지 않는 파일 형식입니다 (.${ext})` };
  }
  if (file.type && !ALLOWED_MIME_TYPES.has(file.type)) {
    return { error: `허용되지 않는 파일 형식입니다 (${file.type})` };
  }

  const supabase = await createClient();

  const { data: claimsData } = await supabase.auth.getClaims();


  // getUser() 대신 getClaims(): 로컬 서명 검증(네트워크 왕복 없음). RBAC 프레시니스가 필요없는 단순 인증 확인 자리.


  const user = claimsData?.claims ? { id: claimsData.claims.sub, email: claimsData.claims.email, user_metadata: claimsData.claims.user_metadata, app_metadata: claimsData.claims.app_metadata } : null;
  if (!user) return { error: '로그인이 필요합니다' };

  const workspaceId = await getCurrentWorkspaceId();
  const safeName = file.name.replace(/[^\w.\-]/g, '_');
  const path = `${workspaceId}/${channelId}/${crypto.randomUUID()}-${safeName}`;

  const { error } = await supabase.storage
    .from('chat-attachments')
    .upload(path, file, { contentType: file.type || undefined, upsert: false });
  if (error) return { error: error.message };

  const attachment: AttachmentInput = {
    storage_path: path,
    file_name: file.name,
    mime_type: file.type || null,
    size_bytes: file.size,
  };
  return { success: true, attachment };
}

// ─── 메시지 수정/삭제 없음 — 업무 기록 불변 원칙 (097) ───
// 한 번 보낸 메시지는 업무 근거로 남는다(불리할 때 지우기 방지). 오타는 정정 메시지로.
// RLS에서도 UPDATE/DELETE를 차단했으므로 API 직접 호출로도 불가능하다.

// ─── 이모지 반응 (토글) ───

export async function toggleReaction(messageId: string, emoji: string) {
  if (process.env.PREVIEW_MODE === 'true') return { error: '미리보기 모드에서는 사용할 수 없습니다' };
  const supabase = await createClient();
  const me = await getCurrentUser();
  if (!me?.id) return { error: '로그인이 필요합니다' };

  // 이미 있으면 제거, 없으면 추가
  const { data: deleted, error: delErr } = await supabase
    .from('message_reactions')
    .delete()
    .match({ message_id: messageId, user_id: me.id, emoji })
    .select('id');
  if (delErr) return { error: delErr.message };
  if (deleted && deleted.length > 0) return { success: true, removed: true };

  const workspaceId = await getCurrentWorkspaceId();
  const { error: insErr } = await supabase
    .from('message_reactions')
    .insert({ workspace_id: workspaceId, message_id: messageId, user_id: me.id, emoji });
  if (insErr) return { error: insErr.message };
  return { success: true, removed: false };
}

// ─── 엔티티 멘션 (모듈별 카테고리 → 타입별 리스트) — 비전 핵심 ───

// @ 클릭 시 뜨는 카테고리 메뉴 = 켜진 모듈이 제공하는 엔티티(레지스트리에서 파생).
// 채팅은 어떤 모듈이 뭘 제공하는지 모른다 — 레지스트리만 읽는다(모듈화 OS 계약).
export async function getMentionCategories(): Promise<{ type: string; label: string }[]> {
  if (process.env.PREVIEW_MODE === 'true') return (await import('@/lib/previewChat')).previewMentionCategories();
  const enabled = await getEnabledModules();
  return entitiesForModules(enabled).map((e) => ({ type: e.type, label: e.label }));
}

// 특정 엔티티(type) 안에서 검색. query 비면 최근 항목. 레지스트리 정의로 제너릭 처리.
export async function getMentionCandidates(query: string, type: string): Promise<MentionInput[]> {
  if (process.env.PREVIEW_MODE === 'true') return (await import('@/lib/previewChat')).previewMentionCandidates(query, type);
  const def = getEntityDef(type);
  if (!def) return [];
  const source = def.source;
  const q = query.trim();
  const N = 8;

  // 멤버(사람) — 테이블이 아니라 전용 RPC 경로 (MembersSource만 kind를 가짐)
  if ('kind' in source) {
    const members = await getWorkspaceMembers();
    const ql = q.toLowerCase();
    return members
      .filter((m) => !ql || m.name.toLowerCase().includes(ql) || m.email.toLowerCase().includes(ql))
      .slice(0, N)
      .map((m) => ({ entity_type: def.type, entity_id: m.user_id, label: m.name }));
  }

  // 테이블 기반 — labelColumns / searchColumns / orderColumn 으로 제너릭 쿼리
  const src = source;
  const supabase = await createClient();
  const cols = Array.from(new Set(['id', ...src.labelColumns, ...src.searchColumns])).join(', ');
  // .from(string)은 제너릭 타입을 좁히지 못하므로 동적 테이블은 캐스팅(런타임 RLS가 보장)
  const base = supabase.from(src.table as never).select(cols);
  const { data } = await (q
    ? base.or(src.searchColumns.map((c) => `${c}.ilike.%${q}%`).join(',')).limit(N)
    : base.order(src.orderColumn, { ascending: src.orderAsc ?? false }).limit(N));

  return ((data ?? []) as unknown as Record<string, unknown>[]).map((row) => {
    const id = String(row.id);
    const label = src.labelColumns.map((c) => row[c]).filter(Boolean).map(String).join(' · ');
    return { entity_type: def.type, entity_id: id, label: label || id.slice(0, 8) };
  });
}

// ─── 맥락 패널: 채널 메시지에서 언급된 엔티티의 실시간 정보 조회 ───

export interface EntityDetail {
  entity_type: string;
  entity_id: string;
  label: string;
  info: string;       // 상태·재고 등 핵심 한 줄
  href: string;
}

export async function getChatEntityDetails(
  mentions: { entity_type: string; entity_id: string; label: string }[],
): Promise<EntityDetail[]> {
  if (!mentions.length) return [];
  if (process.env.PREVIEW_MODE === 'true') return (await import('@/lib/previewChat')).previewEntityDetails(mentions);
  const supabase = await createClient();

  // entity_type별로 그룹핑 후 한 번의 쿼리로 처리
  const grouped = new Map<string, { id: string; label: string }[]>();
  for (const m of mentions) {
    const cur = grouped.get(m.entity_type) ?? [];
    if (!cur.some((x) => x.id === m.entity_id)) {
      cur.push({ id: m.entity_id, label: m.label });
    }
    grouped.set(m.entity_type, cur);
  }

  const results: EntityDetail[] = [];

  for (const [type, items] of grouped.entries()) {
    const def = getEntityDef(type);
    const ids = items.map((i) => i.id);
    const href = (id: string) => def?.href(id) ?? '#';

    if (type === 'company') {
      const { data } = await supabase
        .from('companies').select('id, name, status').in('id', ids);
      const statusLabel: Record<string, string> = { active: '활성', pending: '승인대기', suspended: '정지' };
      for (const row of data ?? []) {
        results.push({ entity_type: type, entity_id: row.id, label: row.name,
          info: statusLabel[row.status] ?? row.status, href: href(row.id) });
      }
    } else if (type === 'order') {
      const { data } = await supabase
        .from('orders').select('id, order_number, status, order_items(unit_price, quantity)').in('id', ids);
      const statusLabel: Record<string, string> = { pending: '확정대기', confirmed: '확정', shipped: '출고', completed: '완료', cancelled: '취소' };
      for (const row of data ?? []) {
        const total = ((row.order_items ?? []) as { unit_price: number; quantity: number }[])
          .reduce((s, i) => s + i.unit_price * i.quantity, 0);
        const totalStr = total > 0 ? `, ${formatMoney(total)}` : '';
        results.push({ entity_type: type, entity_id: row.id, label: row.order_number,
          info: `${statusLabel[row.status] ?? row.status}${totalStr}`, href: href(row.id) });
      }
    } else if (type === 'quotation') {
      // 주의: quotations 실제 컬럼은 number/status/issued_at (quote_number/total_amount 아님)
      const { data } = await supabase
        .from('quotations').select('id, number, status, quotation_items(unit_price, quantity)').in('id', ids);
      const statusLabel: Record<string, string> = { draft: '초안', sent: '발송완료', confirmed: '확정' };
      for (const row of data ?? []) {
        const total = ((row.quotation_items ?? []) as { unit_price: number; quantity: number }[])
          .reduce((s, i) => s + i.unit_price * i.quantity, 0);
        const totalStr = total > 0 ? `, ${formatMoney(total)}` : '';
        results.push({ entity_type: type, entity_id: row.id, label: row.number ?? '견적',
          info: `${statusLabel[row.status] ?? row.status}${totalStr}`, href: href(row.id) });
      }
    } else if (type === 'product') {
      const { data } = await supabase
        .from('products').select('id, name, base_stock').in('id', ids);
      for (const row of data ?? []) {
        results.push({ entity_type: type, entity_id: row.id, label: row.name,
          info: `재고 ${row.base_stock ?? 0}개`, href: href(row.id) });
      }
    } else if (type === 'as') {
      // 주의: as_requests 실제 컬럼은 number (request_number 아님)
      const { data } = await supabase
        .from('as_requests').select('id, number, status').in('id', ids);
      const statusLabel: Record<string, string> = { received: '접수', inspecting: '점검중', repairing: '수리중', completed: '완료' };
      for (const row of data ?? []) {
        results.push({ entity_type: type, entity_id: row.id,
          label: row.number ?? 'A/S',
          info: statusLabel[row.status] ?? row.status, href: href(row.id) });
      }
    } else if (type === 'deal') {
      const { data } = await supabase
        .from('deals').select('id, title, deal_stages(name)').in('id', ids);
      for (const row of data ?? []) {
        const stage = (row.deal_stages as unknown as { name: string } | null)?.name ?? '-';
        results.push({ entity_type: type, entity_id: row.id, label: row.title,
          info: stage, href: href(row.id) });
      }
    } else {
      // 그 외(warehouse, receiving, category 등): label만 표시
      for (const item of items) {
        results.push({ entity_type: type, entity_id: item.id, label: item.label,
          info: '', href: href(item.id) });
      }
    }
  }

  return results;
}
