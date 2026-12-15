// 순위 막대 — 거래처·제품 TOP5와 카테고리 비중이 같이 쓴다. 값을 모두 글자로 적어 두므로 툴팁이 필요 없다.

import type { NamedValue } from '@/actions/dashboard';

interface Props {
  data: NamedValue[];
  formatValue: (value: number) => string;
  showShare?: boolean; // 전체에서 차지하는 비중(%)을 같이 표시
}

export default function RankedBars({ data, formatValue, showShare = false }: Props) {
  if (data.length === 0) return <p className="text-sm text-gray-500">최근 12개월 동안 확정된 매출이 없습니다</p>;

  const sum = data.reduce((acc, item) => acc + item.value, 0);
  // 비중은 전체 대비, 순위는 1위 대비 길이로 그린다
  const base = Math.max(1, showShare ? sum : Math.max(...data.map((item) => item.value)));

  return (
    <ol className="space-y-3.5">
      {data.map((item) => (
        <li key={item.name}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="truncate text-gray-700">{item.name}</span>
            <span className="flex-shrink-0 text-gray-900">
              {showShare && <span className="mr-2 font-semibold">{sum ? Math.round((item.value / sum) * 100) : 0}%</span>}
              <span className={showShare ? 'text-[13px] text-gray-500' : 'font-semibold'}>{formatValue(item.value)}</span>
            </span>
          </div>
          <div className="mt-1.5 h-2 rounded-full bg-[#eef1f6]">
            <div className="h-full min-w-1 rounded-full bg-[#3b74f2]" style={{ width: `${(item.value / base) * 100}%` }} />
          </div>
        </li>
      ))}
    </ol>
  );
}
