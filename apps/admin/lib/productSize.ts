interface Sized {
  width_cm: number | null;
  height_cm: number | null;
  depth_cm: number | null;
}

/** '7 × 17 × 9cm' 모양. 하나도 적혀 있지 않으면 null */
export function formatProductSize({ width_cm, height_cm, depth_cm }: Sized): string | null {
  if (!width_cm && !height_cm && !depth_cm) return null;
  return `${[width_cm, height_cm, depth_cm].map((v) => v ?? '-').join(' × ')}cm`;
}
