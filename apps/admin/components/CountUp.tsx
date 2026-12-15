'use client';

import { useLayoutEffect, useRef } from 'react';

interface Props {
  value: number;
  format: (value: number) => string;
  className?: string;
}

const DURATION = 700;

// 값이 바뀔 때 이전 값에서 새 값으로 숫자가 흘러간다. 첫 화면에서는 바로 최종값을 보여준다.
export default function CountUp({ value, format, className }: Props) {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef(value);

  useLayoutEffect(() => {
    const el = ref.current;
    const from = shown.current;
    if (!el || from === value) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      shown.current = value;
      return;
    }

    let frame = 0;
    const startedAt = performance.now();
    el.textContent = format(from);
    const step = (now: number) => {
      const progress = Math.min(1, Math.max(0, (now - startedAt) / DURATION));
      const eased = 1 - (1 - progress) ** 3;
      shown.current = progress < 1 ? from + (value - from) * eased : value;
      el.textContent = format(shown.current);
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, format]);

  return <span ref={ref} className={className}>{format(value)}</span>;
}
