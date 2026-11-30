'use client';

import { useLayoutEffect, useRef, useState } from 'react';

const DURATION_MS = 760;

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function RollingNumber({
  value,
  format,
  testId,
}: {
  value: number;
  format: (value: number) => string;
  testId?: string;
}) {
  const [shown, setShown] = useState(value);
  const shownRef = useRef(value);

  useLayoutEffect(() => {
    if (prefersReducedMotion()) {
      shownRef.current = value;
      setShown(value);
      return;
    }
    const from = shownRef.current;
    if (from === value) return;
    const started = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - started) / DURATION_MS);
      const eased = 1 - (1 - progress) ** 3;
      const next = Math.round(from + (value - from) * eased);
      shownRef.current = next;
      setShown(next);
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);

  return (
    <span data-testid={testId} data-cents={value} data-shown={shown} className="tabular">
      {format(shown)}
    </span>
  );
}
