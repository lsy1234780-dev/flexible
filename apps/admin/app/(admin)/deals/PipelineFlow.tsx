// 단계별 금액 흐름 띠 — 금액이 클수록 그 구간이 두꺼워진다 (장식이므로 수치는 옆 텍스트·칸 헤더가 전달)

const WIDTH = 600;
const MIDDLE = 46;
const LAYERS = [
  { color: '#2563eb', scale: 1 },
  { color: '#6d9bf5', scale: 0.7 },
  { color: '#38bdf8', scale: 0.4 },
];

interface Props {
  totals: number[]; // 단계 순서대로의 금액 합계
}

function layerPath(totals: number[], scale: number): string {
  const max = Math.max(...totals, 1);
  const last = totals.length - 1;
  const points = totals.map((total, i) => ({
    x: (i * WIDTH) / last,
    half: (6 + (total / max) * 36) * scale,
  }));

  // sign: -1 = 윗선(왼→오), 1 = 아랫선(오→왼)
  const curve = (pts: typeof points, sign: 1 | -1) =>
    pts.slice(1).map((p, i) => {
      const prev = pts[i];
      const cx = (prev.x + p.x) / 2;
      return `C${cx},${MIDDLE + sign * prev.half} ${cx},${MIDDLE + sign * p.half} ${p.x},${MIDDLE + sign * p.half}`;
    }).join('');

  return `M0,${MIDDLE - points[0].half}${curve(points, -1)}L${WIDTH},${MIDDLE + points[last].half}${curve([...points].reverse(), 1)}Z`;
}

export default function PipelineFlow({ totals }: Props) {
  if (totals.length < 2) return null;
  return (
    <svg viewBox={`0 0 ${WIDTH} ${MIDDLE * 2}`} preserveAspectRatio="none" aria-hidden className="h-16 w-full sm:h-[88px]">
      {LAYERS.map((layer) => (
        <path
          key={layer.color}
          d={layerPath(totals, layer.scale)}
          fill={layer.color}
          opacity={0.8}
          style={{ transition: 'd 0.6s cubic-bezier(0.2, 0.8, 0.2, 1)' }}
        />
      ))}
    </svg>
  );
}
