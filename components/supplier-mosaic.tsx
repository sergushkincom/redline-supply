'use client';

// Tile rounding, gap, selection dimming and reduced-motion handling follow the
// EvilCharts heatmap blocks (MIT, Copyright 2026 Gurbinder). The mosaic itself
// is a squarified treemap written for this screen: one tile per supplier, area
// from the article count, red hatching where coverage is missing.

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { formatNumber, formatPercent } from '@/lib/format';
import { t } from '@/lib/i18n';
import { squarify } from '@/lib/treemap';
import type { CoverageSupplier } from '@/lib/coverage';
import type { Locale } from '@/lib/types';
import { cn } from '@/lib/utils';

const GAP = 4;

export function SupplierMosaic({
  suppliers,
  locale,
  selectedId,
  onSelect,
}: {
  suppliers: CoverageSupplier[];
  locale: Locale;
  selectedId: string | null;
  onSelect: (supplierId: string | null) => void;
}) {
  const frameRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReduceMotion(media.matches);
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    const node = frameRef.current;
    if (!node) return;
    const measure = () => {
      const box = node.getBoundingClientRect();
      setSize({ w: Math.max(0, Math.floor(box.width)), h: Math.max(0, Math.floor(box.height)) });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const tiles = useMemo(() => {
    const rects = squarify(
      suppliers.map((supplier) => ({ id: supplier.supplierId, value: supplier.known + supplier.unknown })),
      size.w,
      size.h,
      GAP,
    );
    const byId = new Map(suppliers.map((supplier) => [supplier.supplierId, supplier]));
    return rects.flatMap((rect) => {
      const supplier = byId.get(rect.id);
      return supplier ? [{ ...rect, supplier }] : [];
    });
  }, [suppliers, size.h, size.w]);

  const activeId = hoverId ?? focusId;
  const active = tiles.find((tile) => tile.supplier.supplierId === activeId) ?? null;
  const tabStop = selectedId ?? tiles[0]?.supplier.supplierId ?? null;

  function toggle(id: string) {
    onSelect(selectedId === id ? null : id);
  }

  function onTileKey(event: KeyboardEvent<HTMLButtonElement>, id: string) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      toggle(id);
      return;
    }
    const next = neighbor(tiles, id, event.key);
    if (!next) return;
    event.preventDefault();
    frameRef.current?.querySelector<HTMLButtonElement>(`[data-supplier-id="${next}"]`)?.focus();
  }

  return (
    <div>
      <div
        ref={frameRef}
        className="supplier-mosaic relative h-[340px] w-full overflow-hidden rounded-[10px] bg-[#E7EDF8]"
        data-testid="supplier-mosaic"
        role="group"
        aria-label={t(locale, 'mosaicTitle')}
      >
        {tiles.map((tile, index) => {
          const total = tile.supplier.known + tile.supplier.unknown;
          const selected = selectedId === tile.supplier.supplierId;
          const dimmed = selectedId !== null && !selected;
          const showName = tile.w >= 78 && tile.h >= 38;
          const showMeta = tile.w >= 96 && tile.h >= 56;
          const light = tile.supplier.unknown === 0 || knownRatio(tile.supplier) >= 0.75;
          const splitRow = tile.w >= tile.h;
          return (
            <button
              key={tile.supplier.supplierId}
              type="button"
              data-testid="mosaic-tile"
              data-supplier-id={tile.supplier.supplierId}
              data-gap={tile.supplier.unknown > 0 ? 'true' : 'false'}
              aria-pressed={selected}
              tabIndex={tabStop === tile.supplier.supplierId ? 0 : -1}
              className={cn(
                'absolute overflow-hidden rounded-[8px] text-left outline-none',
                'shadow-[inset_0_0_0_1px_rgba(255,255,255,0.35)]',
                'focus-visible:ring-2 focus-visible:ring-brand-fill focus-visible:ring-offset-1',
                selected && 'ring-2 ring-[#191919] ring-offset-1 ring-offset-[#E7EDF8]',
                dimmed ? 'opacity-40' : 'opacity-100',
                reduceMotion ? undefined : 'mosaic-tile-in',
              )}
              style={{
                left: tile.x,
                top: tile.y,
                width: tile.w,
                height: tile.h,
                animationDelay: reduceMotion ? undefined : `${Math.min(index, 18) * 16}ms`,
              }}
              onClick={() => toggle(tile.supplier.supplierId)}
              onKeyDown={(event) => onTileKey(event, tile.supplier.supplierId)}
              onMouseEnter={() => setHoverId(tile.supplier.supplierId)}
              onMouseLeave={() => setHoverId((current) => (current === tile.supplier.supplierId ? null : current))}
              onFocus={() => setFocusId(tile.supplier.supplierId)}
              onBlur={() => setFocusId((current) => (current === tile.supplier.supplierId ? null : current))}
            >
              <span className="sr-only">{tileLabel(tile.supplier, locale)}</span>
              <span className={cn('flex h-full w-full', splitRow ? 'flex-row' : 'flex-col')} aria-hidden>
                {tile.supplier.known > 0 ? (
                  <span className="min-h-0 min-w-0" style={{ flex: tile.supplier.known, background: fillFor(tile.supplier) }} />
                ) : null}
                {tile.supplier.unknown > 0 ? (
                  <span className="mosaic-gap-fill min-h-0 min-w-0" style={{ flex: tile.supplier.unknown }} />
                ) : null}
              </span>
              {showName ? (
                <span aria-hidden className={cn('absolute left-2 top-1.5 right-2 truncate text-[12px] leading-4 font-medium', light ? 'text-white' : 'text-foreground')}>
                  {shortName(tile.supplier.name)}
                </span>
              ) : null}
              {showMeta ? (
                <span aria-hidden className={cn('absolute left-2 top-6 right-2 truncate text-[11px] leading-4 tabular', light ? 'text-white' : 'text-secondary')}>
                  {formatNumber(total, locale)} · {formatPercent(knownRatio(tile.supplier), locale)}
                </span>
              ) : null}
            </button>
          );
        })}
        {active ? <MosaicTip tile={active} locale={locale} frame={size} /> : null}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-4 px-0.5 text-[12px] text-tertiary">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-[3px] bg-brand-fill" aria-hidden />
          {t(locale, 'mosaicComplete')}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="mosaic-hatch-swatch size-2.5 rounded-[3px]" aria-hidden />
          {t(locale, 'mosaicGap')}
        </span>
        <span className="ml-auto">{t(locale, 'mosaicHint')}</span>
      </div>
    </div>
  );
}

function MosaicTip({
  tile,
  locale,
  frame,
}: {
  tile: { x: number; y: number; w: number; h: number; supplier: CoverageSupplier };
  locale: Locale;
  frame: { w: number; h: number };
}) {
  const total = tile.supplier.known + tile.supplier.unknown;
  const left = Math.min(Math.max(8, tile.x + tile.w / 2 - 92), Math.max(8, frame.w - 192));
  const preferAbove = tile.y > 86;
  const top = preferAbove ? tile.y - 74 : Math.min(tile.y + tile.h + 8, Math.max(8, frame.h - 78));
  return (
    <div
      className="pointer-events-none absolute z-10 w-[184px] rounded-[8px] border border-line bg-white/92 px-2.5 py-2 shadow-card backdrop-blur-sm"
      style={{ left, top }}
      role="tooltip"
    >
      <p className="truncate text-[12px] font-medium text-foreground">{tile.supplier.name}</p>
      <p className="mt-0.5 text-[11px] leading-4 text-secondary tabular">
        {formatNumber(total, locale)} {t(locale, 'articleCount').toLowerCase()}
      </p>
      <p className="text-[11px] leading-4 text-secondary tabular">
        {formatNumber(tile.supplier.known, locale)} {t(locale, 'known').toLowerCase()}
        {' · '}
        {formatNumber(tile.supplier.unknown, locale)} {t(locale, 'unknown').toLowerCase()}
      </p>
    </div>
  );
}

function knownRatio(supplier: CoverageSupplier): number {
  const total = supplier.known + supplier.unknown;
  return total === 0 ? 0 : supplier.known / total;
}

function fillFor(supplier: CoverageSupplier): string {
  if (supplier.unknown === 0) return '#3069E6';
  const ratio = knownRatio(supplier);
  if (ratio >= 0.75) return '#356CE4';
  if (ratio >= 0.4) return '#5B8AF0';
  return '#7EA0F0';
}

function shortName(name: string): string {
  return name.replace(/\s+(Ltd|GmbH|Inc|BV|SA|AG|KG)\.?$/i, '');
}

function tileLabel(supplier: CoverageSupplier, locale: Locale): string {
  const total = supplier.known + supplier.unknown;
  const gap = supplier.unknown > 0 ? t(locale, 'mosaicGap') : t(locale, 'mosaicComplete');
  return `${supplier.name}, ${formatNumber(total, locale)} ${t(locale, 'articleCount').toLowerCase()}, ${gap}`;
}

function neighbor(
  tiles: { x: number; y: number; w: number; h: number; supplier: CoverageSupplier }[],
  id: string,
  key: string,
): string | null {
  const current = tiles.find((tile) => tile.supplier.supplierId === id);
  if (!current) return null;
  const cx = current.x + current.w / 2;
  const cy = current.y + current.h / 2;
  let best: { id: string; score: number } | null = null;
  for (const tile of tiles) {
    if (tile.supplier.supplierId === id) continue;
    const tx = tile.x + tile.w / 2;
    const ty = tile.y + tile.h / 2;
    const dx = tx - cx;
    const dy = ty - cy;
    if (key === 'ArrowRight' && dx <= 4) continue;
    if (key === 'ArrowLeft' && dx >= -4) continue;
    if (key === 'ArrowDown' && dy <= 4) continue;
    if (key === 'ArrowUp' && dy >= -4) continue;
    if (!['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp'].includes(key)) return null;
    const score = key === 'ArrowLeft' || key === 'ArrowRight' ? Math.abs(dx) + Math.abs(dy) * 2 : Math.abs(dy) + Math.abs(dx) * 2;
    if (!best || score < best.score) best = { id: tile.supplier.supplierId, score };
  }
  return best?.id ?? null;
}
