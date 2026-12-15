import { cn } from '@/lib/utils';

// 진행 중 금액이 어느 단계에 몰려 있는지 — 칸 너비가 곧 그 단계의 비중이다

const LABEL_MIN_SHARE = 0.15; // 이보다 좁은 칸은 글씨가 안 들어가므로 막대 아래에 따로 적는다

interface StageAmount {
  id: string;
  name: string;
  color: string;
  total: number;
}

interface Props {
  stages: StageAmount[];
  formatAmount: (value: number) => string;
}

function formatShare(share: number): string {
  if (share > 0 && share < 0.01) return '1% 미만';
  return `${Math.round(share * 100)}%`;
}

export default function StageShareBar({ stages, formatAmount }: Props) {
  const sum = stages.reduce((acc, stage) => acc + stage.total, 0);

  if (sum <= 0) {
    return (
      <div>
        <div className="h-2.5 rounded-full bg-white/10" />
        <p className="mt-3 text-[13px] text-blue-200">금액이 있는 진행 중 딜이 생기면 단계별 비중이 표시됩니다</p>
      </div>
    );
  }

  const shares = stages
    .filter((stage) => stage.total > 0)
    .map((stage) => ({ ...stage, share: stage.total / sum }));
  const largest = Math.max(...shares.map((stage) => stage.share));
  const narrow = shares.filter((stage) => stage.share < LABEL_MIN_SHARE);

  return (
    <div>
      <ul aria-label="진행 중 금액의 단계별 비중" className="flex items-end gap-1">
        {shares.map((stage) => (
          <li
            key={stage.id}
            title={`${stage.name} ${formatShare(stage.share)}, ${formatAmount(stage.total)}`}
            aria-hidden={stage.share < LABEL_MIN_SHARE}
            className="min-w-1.5 transition-[flex-grow] duration-700 ease-out"
            style={{ flex: `${stage.share} 1 0px` }}
          >
            {stage.share >= LABEL_MIN_SHARE && (
              <span className="block overflow-hidden whitespace-nowrap pb-2.5">
                <span className="block truncate text-[13px] text-blue-200">{stage.name}</span>
                <span
                  className={cn(
                    'block text-xl leading-tight tracking-tight sm:text-2xl',
                    stage.share === largest ? 'font-semibold text-white' : 'font-normal text-blue-100/80',
                  )}
                >
                  {formatShare(stage.share)}
                </span>
              </span>
            )}
            <span
              className="block h-2.5 rounded-full shadow-[inset_0_1px_0_rgb(255_255_255/0.3)]"
              style={{ background: stage.color }}
            />
          </li>
        ))}
      </ul>
      {narrow.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-blue-200">
          {narrow.map((stage) => (
            <li key={stage.id} className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full" style={{ background: stage.color }} />
              {stage.name} <span className="font-medium text-white">{formatShare(stage.share)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
