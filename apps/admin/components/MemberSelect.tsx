'use client';

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { WorkspaceMember } from '@/actions/chat';

interface MemberSelectProps {
  id?: string;
  /** 칸 이름표가 따로 없을 때 화면 낭독기가 읽을 이름 */
  label?: string;
  members: WorkspaceMember[];
  value: string;
  onChange: (userId: string) => void;
  placeholder?: string;
}

/** 팀원 한 명을 고르는 칸. */
export default function MemberSelect({ id, label, members, value, onChange, placeholder = '팀원 선택' }: MemberSelectProps) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger id={id} aria-label={label} className="!h-11 w-full min-w-0 bg-white sm:!h-9"><SelectValue placeholder={placeholder} /></SelectTrigger>
      <SelectContent>
        {members.length === 0 && <p className="px-3 py-2 text-sm text-gray-500">고를 수 있는 팀원이 없습니다</p>}
        {members.map((m) => (
          <SelectItem key={m.user_id} value={m.user_id}>{m.department ? `${m.name} (${m.department})` : m.name}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
