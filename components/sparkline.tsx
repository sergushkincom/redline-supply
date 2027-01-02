import { sparklinePath } from '@/lib/sparkline';

/** Drawn by hand: a chart library for one 76 by 28 line doubled the code every page loads. */
export function Sparkline({ values, up }: { values: number[]; up: boolean }) {
  return (
    <svg width={76} height={28} viewBox="0 0 76 28" aria-hidden className="shrink-0">
      <path d={sparklinePath(values, { left: 2, right: 74, top: 4, bottom: 26 })} fill="none" stroke={up ? '#2D5E55' : '#C14F39'} strokeWidth={1.5} />
    </svg>
  );
}

export function SpendBar({ value, max }: { value: number; max: number }) {
  const width = max <= 0 ? 0 : Math.max(10, Math.min(100, Math.round(Math.sqrt(value / max) * 100)));
  return (
    <span className="inline-flex h-1.5 w-16 overflow-hidden rounded-full bg-brand-soft" aria-hidden>
      <span className="block h-full rounded-full bg-brand-fill" style={{ width: `${width}%` }} />
    </span>
  );
}
