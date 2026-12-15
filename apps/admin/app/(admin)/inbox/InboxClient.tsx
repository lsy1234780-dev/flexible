'use client';

// 통합 인박스 — 위 패널에서 오늘 할 일의 양과 출퇴근을, 왼쪽에서 처리할 일과 대화를,
// 오른쪽에서 내 휴가·경비와 팀 상황을 본다.

import { useMemo, useState } from 'react';
import { cn } from '@/lib/utils';
import type { MyMention, RecordActivity } from '@/actions/chat';
import type { UrgentItem } from '@/actions/dashboard';
import type { TeamSnapshot } from '@/actions/presence';
import type { MyExpenseFlowItem } from '@/actions/expenses';
import type { MyDayBriefing, ManagerAttendanceSnapshot } from '@/actions/inbox';
import type { InboxAttendanceData } from './InboxAttendance';
import InboxFeed from './InboxFeed';
import InboxHero from './InboxHero';
import InboxMine, { hasMyLeaveInfo } from './InboxMine';
import InboxTeam from './InboxTeam';
import InboxWorkList from './InboxWorkList';
import { toWorkItems, type WorkKind } from './inboxWork';

interface Props {
  mentions: MyMention[];
  activity: RecordActivity[];
  urgent: UrgentItem[];
  snapshot: TeamSnapshot;
  attendance: InboxAttendanceData | null;
  myExpenses: MyExpenseFlowItem[];
  briefing: MyDayBriefing | null;
  teamAttendance: ManagerAttendanceSnapshot | null;
  chatEnabled: boolean;
}

export default function InboxClient({ mentions, activity, urgent, snapshot, attendance, myExpenses, briefing, teamAttendance, chatEnabled }: Props) {
  const work = useMemo(() => toWorkItems(urgent), [urgent]);
  const [selected, setSelected] = useState<WorkKind | null>(null);
  // 고른 종류가 다 처리돼 사라졌으면 전체 보기로 돌아간다
  const kind = selected && work.some((w) => w.kind === selected) ? selected : null;

  function selectKind(next: WorkKind) {
    if (next === kind) { setSelected(null); return; }
    setSelected(next);
    // 목록 머리가 이미 보이면 화면을 움직이지 않는다 (주로 모바일에서만 이동)
    const list = document.getElementById('inbox-work');
    if (list && list.getBoundingClientRect().top > window.innerHeight * 0.6) {
      list.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  const showMine = hasMyLeaveInfo(briefing) || myExpenses.length > 0;
  const showTeam = !!teamAttendance
    || [snapshot.onLeave, snapshot.away, snapshot.upcoming, snapshot.pending].some((list) => list.length > 0);
  const showSide = showMine || showTeam;

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-semibold tracking-tight text-gray-900 sm:text-2xl">인박스</h1>

      <InboxHero briefing={briefing} attendance={attendance} work={work} selectedKind={kind} onSelectKind={selectKind} />

      <div className={cn('grid gap-5', showSide && 'lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start')}>
        <div className="min-w-0 space-y-5">
          <InboxWorkList items={work} kind={kind} onClearKind={() => setSelected(null)} />
          {chatEnabled && <InboxFeed mentions={mentions} activity={activity} />}
        </div>
        {showSide && (
          <div className="min-w-0 space-y-5">
            {showMine && <InboxMine briefing={briefing} expenses={myExpenses} />}
            {showTeam && <InboxTeam snapshot={snapshot} attendance={teamAttendance} />}
          </div>
        )}
      </div>
    </div>
  );
}
