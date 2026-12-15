// PREVIEW_MODE=true 일 때 쓰는 근태 예시 — 어느 달에 열어도 채워져 보이도록 오늘 기준으로 만든다
import dayjs from 'dayjs';
import type { AttendanceRecord, TeamMemberStatus, WorkTypeStatRow } from '@/actions/attendance';
import type { Approval } from '@/actions/approvals';
import type { WorkspaceMember } from '@/actions/chat';
import type { LeaveRequest, LeaveType, TeamLeaveItem } from '@/actions/leaves';
import type { OvertimeRequest, TeamOvertimeRow } from '@/actions/overtime';

const MEMBERS = ['홍길동', '박서연', '이준호', '최민지', '정하늘'];
const userId = (index: number) => `prev-user-${index}`;
const isWeekend = (day: dayjs.Dayjs) => day.day() === 0 || day.day() === 6;

function recordOn(day: dayjs.Dayjs): AttendanceRecord {
  const n = day.date();
  const workType = n % 7 === 3 ? 'remote' : n % 8 === 2 ? 'field' : 'office';
  const start = day.hour(8).minute(45 + (n % 12));
  const end = day.hour(18).minute((n * 11) % 40);
  const worked = end.diff(start, 'minute') - 60;
  return {
    id: `prev-att-${day.format('YYYYMMDD')}`, user_id: userId(0), work_date: day.format('YYYY-MM-DD'),
    clock_in_at: start.toISOString(), clock_out_at: end.toISOString(), session_start_at: null,
    work_type: workType, worked_minutes: worked, type_minutes: { [workType]: worked }, memo: null,
  };
}

export function previewTodayRecord(): AttendanceRecord {
  const start = dayjs().startOf('day').hour(8).minute(52).toISOString();
  return {
    id: 'prev-att-today', user_id: userId(0), work_date: dayjs().format('YYYY-MM-DD'),
    clock_in_at: start, clock_out_at: null, session_start_at: start,
    work_type: 'office', worked_minutes: null, type_minutes: null, memo: null,
  };
}

export function previewMonthRecords(year: number, month: number): AttendanceRecord[] {
  const first = dayjs(new Date(year, month - 1, 1));
  return Array.from({ length: first.daysInMonth() }, (_, i) => first.date(i + 1))
    .filter((day) => !isWeekend(day) && day.isBefore(dayjs().startOf('day')) && day.date() !== 4)
    .map(recordOn);
}

const DEPARTMENTS = ['경영지원', '영업팀', '물류팀', '기술지원'];

/** 나(홍길동)를 뺀 팀원 */
export const previewMembers = (): WorkspaceMember[] => MEMBERS.slice(1).map((name, i) => ({
  user_id: userId(i + 1), name, email: `member${i + 1}@flexible.test`, department: DEPARTMENTS[i],
}));

export const previewLeaveTypes = (): LeaveType[] => ([['연차', true, 1], ['오전 반차', true, 0.5], ['오후 반차', true, 0.5], ['병가', false, 1], ['경조사', false, 1]] as const)
  .map(([name, deducts_annual, day_weight], i) => ({ id: `prev-type-${i + 1}`, name, deducts_annual, day_weight, sort_order: i }));

export const previewLeaveApprovals = (): Approval[] => [{
  id: 'prev-appr-leave-1', entity_type: 'leave', entity_id: 'prev-leave-x', entity_label: `박서연 연차 ${dayjs().add(6, 'day').format('M/D')}`, status: 'pending',
  requested_by_name: '박서연', approver_id: 'preview', approver_name: '홍길동', note: '이사 때문에 하루 쉽니다', decision_note: null, decided_at: null,
  created_at: dayjs().subtract(1, 'day').hour(16).minute(40).toISOString(),
}];

export function previewMyLeaves(): LeaveRequest[] {
  const make = (id: number, start: dayjs.Dayjs, days: number, type: string, status: LeaveRequest['status'], reason: string | null): LeaveRequest => ({
    id: `prev-leave-${id}`, user_id: userId(0), user_name: MEMBERS[0], leave_type_id: 'prev-type-1',
    start_date: start.format('YYYY-MM-DD'), end_date: start.add(Math.ceil(days) - 1, 'day').format('YYYY-MM-DD'), days, reason, status,
    created_at: start.subtract(7, 'day').toISOString(), leave_types: { name: type, deducts_annual: type !== '병가' },
  });
  const today = dayjs();
  return [
    make(2, today.add(9, 'day'), 2, '연차', 'pending', '가족 여행'),
    make(1, today.date(4), 1, '연차', 'approved', null),
    make(3, today.subtract(40, 'day'), 0.5, '오후 반차', 'approved', '병원 진료'),
    make(4, today.subtract(70, 'day'), 1, '병가', 'approved', '몸살'),
    make(5, today.subtract(95, 'day'), 3, '연차', 'rejected', '개인 사유'),
  ];
}

export function previewMyOvertime(): OvertimeRequest[] {
  const make = (date: number, end: number, reason: string, status: OvertimeRequest['status']): OvertimeRequest => {
    const day = dayjs().startOf('month').date(date);
    return {
      id: `prev-ot-${date}`, user_id: userId(0), user_name: MEMBERS[0], work_date: day.format('YYYY-MM-DD'),
      start_at: day.hour(18).toISOString(), end_at: day.hour(end).toISOString(), planned_minutes: (end - 18) * 60,
      reason, status, created_at: day.toISOString(),
    };
  };
  return [make(17, 21, '월말 마감 대응', 'pending'), make(9, 20, '서보 모터 검수', 'approved')];
}

export function previewTeamToday(): TeamMemberStatus[] {
  const at = (hour: number, minute: number) => dayjs().startOf('day').hour(hour).minute(minute).toISOString();
  const base = { clock_out_at: null, worked_minutes: null, leave_label: null };
  return [
    { ...base, user_id: userId(0), name: MEMBERS[0], status: 'working', work_type: 'office', clock_in_at: at(8, 52) },
    { ...base, user_id: userId(1), name: MEMBERS[1], status: 'working', work_type: 'field', clock_in_at: at(9, 1) },
    { ...base, user_id: userId(2), name: MEMBERS[2], status: 'working', work_type: 'remote', clock_in_at: at(8, 58) },
    { ...base, user_id: userId(3), name: MEMBERS[3], status: 'not_in', work_type: null, clock_in_at: null },
    { ...base, user_id: userId(4), name: MEMBERS[4], status: 'leave', work_type: null, clock_in_at: null, leave_label: '연차' },
  ];
}

export function previewTeamLeaves(from: string): TeamLeaveItem[] {
  const first = dayjs(from).startOf('month');
  const rows: [number, number, number, string][] = [
    [0, 4, 4, '연차'], [4, 14, 15, '연차'], [2, 22, 23, '연차'], [1, 23, 23, '오전 반차'],
    [0, 24, 24, '오후 반차'], [3, 24, 24, '연차'], [4, 24, 24, '연차'],
  ];
  return rows.map(([member, start, end, type], i) => ({
    id: `prev-tl-${i}`, user_id: userId(member), user_name: MEMBERS[member], type_name: type,
    start_date: first.date(start).format('YYYY-MM-DD'), end_date: first.date(end).format('YYYY-MM-DD'),
    days: end - start + 1, status: 'approved',
  }));
}

export function previewWorkTypeStats(): WorkTypeStatRow[] {
  const rows = [[4200, 960, 480], [1920, 480, 2880], [3360, 1920, 0], [4320, 480, 0], [2880, 1440, 480]];
  return rows.map(([office, remote, field], i) => ({
    user_id: userId(i), name: MEMBERS[i], office, remote, field, total: office + remote + field,
  }));
}

export function previewTeamOvertime(): TeamOvertimeRow[] {
  return [{ user_id: userId(0), name: MEMBERS[0], approved_minutes: 120, count: 1 }];
}

export function previewHolidays(year: number) {
  return [['01-01', '신정'], ['03-01', '삼일절'], ['05-05', '어린이날'], ['10-09', '한글날'], ['12-25', '성탄절']]
    .map(([date, name]) => ({ id: `prev-holiday-${date}`, holiday_date: `${year}-${date}`, name }));
}
