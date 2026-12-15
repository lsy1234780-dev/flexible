interface StageLike {
  id: string;
  kind: string;
}

const START = '#7d90b8';
const MIDDLE = '#3b74f2';
const END = '#45bdf7';
const WON = '#22b58a';
const LOST = '#a3acba';

// 계약에 가까워질수록 차분한 남회색 → 블루 → 밝은 하늘색. 단계 수가 달라져도 한 계열로 이어진다.
export function stageTone(stages: StageLike[], stage: StageLike): string {
  if (stage.kind === 'won') return WON;
  if (stage.kind === 'lost') return LOST;
  const open = stages.filter((s) => s.kind === 'open');
  const position = open.findIndex((s) => s.id === stage.id) / Math.max(1, open.length - 1);
  return position <= 0.5
    ? `color-mix(in oklab, ${MIDDLE} ${Math.round(position * 200)}%, ${START})`
    : `color-mix(in oklab, ${END} ${Math.round((position - 0.5) * 200)}%, ${MIDDLE})`;
}
