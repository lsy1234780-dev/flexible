// 오늘의 팀 — 출근 현황(근태 관리자에게만 값이 온다) + 부재 + 진행 중인 결재. 표시·이동만.

import Link from 'next/link';
import dayjs from 'dayjs';
import { cn } from '@/lib/utils';
import { entityHref } from '@/lib/entityLink';
import type { ManagerAttendanceSnapshot } from '@/actions/inbox';
import type { TeamSnapshot } from '@/actions/presence';

interface Props {
  snapshot: TeamSnapshot;
  attendance: ManagerAttendanceSnapshot | null;
}

function period(start: string, end: string): string {
  const from = dayjs(start).format('M/D');
  return start === end ? from : `${from}~${dayjs(end).format('M/D')}`;
}

export default function InboxTeam({ snapshot, attendance }: Props) {
  const absences = [
    { label: '휴가', rows: snapshot.onLeave.map((p) => ({ key: p.user_id, name: p.name, detail: p.label })) },
    { label: '자리비움', rows: snapshot.away.map((p) => ({ key: p.user_id, name: p.name, detail: p.label })) },
    {
      label: '예정 휴가',
      rows: snapshot.upcoming.map((u, i) => ({ key: `${u.name}-${i}`, name: u.name, detail: `${period(u.start_date, u.end_date)} ${u.label}` })),
    },
  ].filter((g) => g.rows.length > 0);

  return (
    <section className="rounded-2xl bg-white p-5 shadow-sm">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-semibold tracking-tight text-gray-900">오늘의 팀</h2>
        {attendance && (
          <Link href="/attendance/team" className="-my-3 py-3 text-[13px] text-gray-500 transition-colors hover:text-blue-700">
            전체 {attendance.total}명 보기
          </Link>
        )}
      </div>

      {attendance && <AttendanceCounts data={attendance} />}

      {absences.length > 0 && (
        <dl className={cn('mt-4 space-y-2.5 text-sm', attendance && 'border-t border-gray-100 pt-4')}>
          {absences.map((group) => (
            <div key={group.label} className="flex gap-3">
              <dt className="w-16 flex-shrink-0 text-[13px] leading-5 text-gray-500">{group.label}</dt>
              <dd className="min-w-0 space-y-1">
                {group.rows.map((r) => (
                  <p key={r.key} className="break-keep text-gray-900">
                    {r.name} <span className="text-[13px] text-gray-500">{r.detail}</span>
                  </p>
                ))}
              </dd>
            </div>
          ))}
        </dl>
      )}

      {snapshot.pending.length > 0 && (
        <div className={cn('mt-4', (attendance || absences.length > 0) && 'border-t border-gray-100 pt-4')}>
          <h3 className="text-[13px] text-gray-500">진행 중인 결재</h3>
          <ul className="mt-1">
            {snapshot.pending.map((p) => (
              <li key={`${p.entity_type}-${p.entity_id}`}>
                <Link
                  href={entityHref(p.entity_type, p.entity_id)}
                  className="-mx-2 flex min-h-11 items-center justify-between gap-3 rounded-lg px-2 text-sm transition-colors hover:bg-[#f5f7fb] md:min-h-9"
                >
                  <span className="min-w-0 truncate text-gray-900">{p.label}</span>
                  <span className="flex-shrink-0 text-[13px] text-gray-500">승인자 {p.approver}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function AttendanceCounts({ data }: { data: ManagerAttendanceSnapshot }) {
  // 강조 조건: 근무일 + 표준 출근시각 지남
  const started = data.isWorkday && data.pastStart;
  const late = started && data.notIn.length > 0;
  const counts = [
    { label: '근무', value: data.working },
    { label: '퇴근', value: data.done },
    { label: '휴가', value: data.onLeave },
    { label: '출근 전', value: data.notIn.length, alert: late },
  ];
  return (
    <>
      <dl className="mt-3 grid grid-cols-4">
        {counts.map((c) => (
          <div key={c.label}>
            <dt className="text-[13px] text-gray-500">{c.label}</dt>
            <dd className={cn(
              'text-2xl leading-tight font-semibold tracking-tight tabular-nums',
              c.alert ? 'text-amber-700' : c.value ? 'text-gray-900' : 'text-gray-400',
            )}>
              {c.value}
            </dd>
          </div>
        ))}
      </dl>
      {late && (
        <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-[13px] break-keep text-amber-900">
          출근 시각({data.standardStart})이 지났는데 기록이 없습니다:{' '}
          <span className="font-semibold">{data.notIn.map((m) => m.name).join(', ')}</span>
        </p>
      )}
      {started && !late && <p className="mt-3 text-[13px] text-emerald-700">휴가자를 빼고 모두 출근했습니다</p>}
    </>
  );
}
