import { Fragment } from 'react';
import dayjs from 'dayjs';
import { getLogisticsHistory } from '@/actions/orders';

export const dynamic = 'force-dynamic';

type HistoryItem = Awaited<ReturnType<typeof getLogisticsHistory>>[number];

interface Row { title: string; meta: string; memo: string | null; kind: string; tone: 'in' | 'out' | 'plain'; amount: string | null }

const TONE = { in: 'text-sky-300', out: 'text-orange-300', plain: 'text-white' };

function toRow(item: HistoryItem): Row {
  if (item.kind === 'inventory') {
    const isIn = item.type === 'in';
    return {
      title: item.productName, meta: item.barcode, memo: item.memo, kind: isIn ? '입고' : '출고',
      tone: isIn ? 'in' : 'out', amount: `${isIn ? '+' : '-'}${item.quantity}`,
    };
  }
  if (item.kind === 'receiving') {
    const rest = item.productCount > 3 ? ` 외 ${item.productCount - 3}종` : '';
    return {
      title: item.title ?? `${item.productNames.join(', ')}${rest}`, meta: `${item.productCount}종 ${item.totalQty}개`, memo: null,
      kind: '입고 완료', tone: 'in', amount: `+${item.totalQty}`,
    };
  }
  return {
    title: item.companyName, meta: item.orderNumber ?? '주문번호 없음', memo: item.memo,
    kind: item.action === '집하완료' ? '집하 완료' : '출하 완료', tone: 'plain', amount: null,
  };
}

function dayLabel(iso: string): string {
  const diff = dayjs().startOf('day').diff(dayjs(iso).startOf('day'), 'day');
  return diff === 0 ? '오늘' : diff === 1 ? '어제' : dayjs(iso).format('M월 D일');
}

export default async function HistoryPage() {
  const history = await getLogisticsHistory(50);

  return (
    <div className="mx-auto max-w-2xl p-4">
      <h1 className="text-xl font-semibold">처리 이력</h1>
      <p className="mt-0.5 text-sm text-soft">최근 50건까지 보입니다</p>

      {history.length === 0 && <p className="py-20 text-center text-base text-soft">아직 처리한 내역이 없습니다</p>}

      {history.map((item, i) => {
        const row = toRow(item);
        const newDay = i === 0 || !dayjs(history[i - 1].created_at).isSame(item.created_at, 'day');
        return (
          <Fragment key={`${item.kind}-${item.id}`}>
            {newDay && <h2 className="pt-6 pb-1 text-sm font-medium text-soft">{dayLabel(item.created_at)}</h2>}
            <div className="flex items-center gap-3 border-b border-line py-3.5">
              <div className="min-w-0 flex-1">
                <p className="text-base font-medium break-keep">{row.title}</p>
                <p className="truncate text-sm text-soft tabular-nums">{row.meta}</p>
                {row.memo && <p className="text-sm break-keep text-soft">{row.memo}</p>}
              </div>
              <div className="flex-shrink-0 text-right">
                <p className={`text-base font-semibold tabular-nums ${TONE[row.tone]}`}>{row.kind}{row.amount && ` ${row.amount}`}</p>
                <p className="text-sm text-soft tabular-nums">{dayjs(item.created_at).format('HH:mm')}</p>
              </div>
            </div>
          </Fragment>
        );
      })}
    </div>
  );
}
