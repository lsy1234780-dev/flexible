import { Fragment } from 'react';
import dayjs from 'dayjs';
import { MessageItem, type Message, type MessageItemProps } from '@/components/chat/ChatParts';
import type { PresenceMap } from '@/actions/presence';

interface MessageListProps extends Pick<MessageItemProps, 'meId' | 'meName' | 'onReact' | 'onJump' | 'onForward'> {
  messages: Message[];
  presence?: PresenceMap;
  replyCount?: (messageId: string) => number;
  onOpenThread?: (messageId: string) => void;
}

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

function dayLabel(iso: string): string {
  const d = dayjs(iso);
  const diff = dayjs().startOf('day').diff(d.startOf('day'), 'day');
  if (diff === 0) return '오늘';
  if (diff === 1) return '어제';
  const year = d.isSame(dayjs(), 'year') ? '' : `${d.year()}년 `;
  return `${year}${d.month() + 1}월 ${d.date()}일 ${WEEKDAYS[d.day()]}요일`;
}

/** 같은 사람이 5분 안에 이어 쓴 글은 이름을 다시 적지 않는다 */
function continues(prev: Message | undefined, m: Message): boolean {
  return !!prev && !prev.is_system && !m.is_system
    && prev.author_id === m.author_id && prev.author_name === m.author_name
    && dayjs(m.created_at).diff(prev.created_at, 'minute') < 5;
}

/** 날짜 구분과 이어 쓴 글 묶음까지 포함한 대화 목록. */
export default function MessageList({ messages, presence, replyCount, onOpenThread, ...item }: MessageListProps) {
  return (
    <>
      {messages.map((m, i) => {
        const prev = messages[i - 1];
        const newDay = !prev || !dayjs(prev.created_at).isSame(m.created_at, 'day');
        return (
          <Fragment key={m.id}>
            {newDay && (
              <div className="flex items-center gap-3 pt-3 pb-1 text-xs font-medium text-gray-500">
                <span className="h-px flex-1 bg-gray-100" />
                {dayLabel(m.created_at)}
                <span className="h-px flex-1 bg-gray-100" />
              </div>
            )}
            <MessageItem
              m={m}
              {...item}
              grouped={!newDay && continues(prev, m)}
              replyCount={replyCount?.(m.id)}
              onOpenThread={onOpenThread && (() => onOpenThread(m.id))}
              presence={(m.author_id && presence?.[m.author_id]) || null}
            />
          </Fragment>
        );
      })}
    </>
  );
}
