// PREVIEW_MODE=true 일 때 쓰는 대시보드 예시 — 오늘을 기준으로 최근 30일·12개월을 채운다
import dayjs from 'dayjs';
import type { DashboardCharts, DashboardStats } from '@/actions/dashboard';

export function previewDashboardStats(): DashboardStats {
  const quote = (n: number, company: string, total: number) => ({
    id: `prev-q-${n}`, quote_number: `Q-2026-${100 + n}`, company_name: company, total,
    created_at: dayjs().subtract(6 - n, 'day').toISOString(),
  });
  return {
    orders: { pending: 4, confirmed: 7, shipped: 23 },
    quotations: [quote(5, 'AA유통', 8400000), quote(4, 'BB전자', 12650000), quote(3, 'CC물류', 3200000), quote(2, 'DD테크', 58000000), quote(1, 'EE상사', 1980000)],
    as: { received: 3, inspecting: 2, repairing: 0 },
    receiving: { pending: 2, partial: 1 },
    crm: [
      { stage: '리드', color: '#94a3b8', count: 2 }, { stage: '제안', color: '#3b82f6', count: 2 },
      { stage: '협상', color: '#f59e0b', count: 2 }, { stage: '계약 완료', color: '#22c55e', count: 1 },
    ],
  };
}

export function previewDashboardCharts(): DashboardCharts {
  const days = Array.from({ length: 30 }, (_, i) => dayjs().subtract(29 - i, 'day'));
  const months = Array.from({ length: 12 }, (_, i) => dayjs().subtract(11 - i, 'month'));
  const dayCount = (d: dayjs.Dayjs) => (d.day() % 6 === 0 ? 0 : (d.date() * 7) % 4);
  const monthCounts = [14, 17, 12, 21, 19, 24, 22, 18, 27, 25, 31, 16];
  return {
    revenueTrendDaily: days.map((d) => ({ date: d.format('MM.DD'), value: dayCount(d) * (900000 + ((d.date() * 37) % 23) * 110000) })),
    orderCountTrendDaily: days.map((d) => ({ date: d.format('MM.DD'), value: dayCount(d) })),
    revenueTrendMonthly: months.map((m, i) => ({ date: m.format('YYYY.MM'), value: monthCounts[i] * 1850000 })),
    orderCountTrendMonthly: months.map((m, i) => ({ date: m.format('YYYY.MM'), value: monthCounts[i] })),
    topCompanies: [
      { name: 'DD테크', value: 128400000 }, { name: 'AA유통', value: 96200000 }, { name: 'BB전자', value: 74800000 },
      { name: 'CC물류', value: 41500000 }, { name: 'EE상사', value: 18900000 },
    ],
    topProducts: [
      { name: '산업용 PDA 단말기 P-600', value: 92800000 }, { name: '무선 바코드 스캐너 BT-100', value: 81600000 },
      { name: '라벨 프린터 LP-400', value: 63000000 }, { name: '핸드헬드 터미널 HT-700', value: 47600000 }, { name: '고정식 바코드 리더 F-300', value: 22500000 },
    ],
    categoryBreakdown: [
      { name: '스캐너', value: 148000000 }, { name: '단말기', value: 131000000 }, { name: '프린터', value: 64000000 }, { name: '소모품', value: 17000000 },
    ],
  };
}
