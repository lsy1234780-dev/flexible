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

// 저장된 단계 색이 진해도 위의 어두운 글씨가 읽히도록 조금 밝힌다
const tint = (color: string) => `color-mix(in srgb, ${color} 78%, white)`;

export default function StageShareBar({ stages, formatAmount }: Props) {
  const sum = stages.reduce((acc, stage) => acc + stage.total, 0);

  if (sum <= 0) {
    return (
      <p className="grid h-14 place-items-center rounded-2xl border border-dashed border-white/25 text-[13px] text-blue-200">
        금액이 있는 진행 중 딜이 생기면 단계별 비중이 표시됩니다
      </p>
    );
  }

  const shares = stages.map((stage) => ({ ...stage, share: stage.total / sum }));
  const narrow = shares.filter((stage) => stage.share < LABEL_MIN_SHARE);

  return (
    <div>
      <ul aria-label="진행 중 금액의 단계별 비중" className="flex h-14 gap-[3px] overflow-hidden rounded-2xl">
        {shares.map((stage) => (
          <li
            key={stage.id}
            title={`${stage.name} ${formatShare(stage.share)}, ${formatAmount(stage.total)}`}
            aria-hidden={stage.share < LABEL_MIN_SHARE}
            className="flex min-w-0 flex-col justify-center overflow-hidden whitespace-nowrap text-sidebar transition-[flex-grow] duration-700 ease-out"
            style={{
              flex: `${stage.share} 1 0px`,
              minWidth: stage.total > 0 ? 6 : 0,
              marginRight: stage.total > 0 ? 0 : -3, // 0원 단계는 칸 사이 간격도 차지하지 않게
              background: tint(stage.color),
            }}
          >
            {stage.share >= LABEL_MIN_SHARE && (
              <span className="px-2 sm:px-3">
                <span className="block truncate text-xs font-medium leading-tight">{stage.name}</span>
                <span className="block text-base font-bold leading-tight sm:text-lg">{formatShare(stage.share)}</span>
              </span>
            )}
          </li>
        ))}
      </ul>
      {narrow.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-blue-100">
          {narrow.map((stage) => (
            <li key={stage.id} className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full" style={{ background: tint(stage.color) }} />
              {stage.name} <b className="font-semibold text-white">{formatShare(stage.share)}</b>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
