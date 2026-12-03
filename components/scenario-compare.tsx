'use client';

import { useMemo, useState } from 'react';
import { RollingNumber } from '@/components/rolling-number';
import { Pill, type PillTone } from '@/components/ui/pill';
import { formatMoney, formatNumber } from '@/lib/format';
import { t, type CopyKey } from '@/lib/i18n';
import {
  compareTone,
  evaluateScenario,
  isQuantityScenario,
  lowestIds,
  QUANTITY_SCENARIO_IDS,
  rankByTotal,
  valueTone,
  type CompareMetric,
  type CompareSnapshot,
  type CompareSupplierInput,
  type CompareTone,
  type QuantityScenarioId,
} from '@/lib/scenario';
import type { Locale } from '@/lib/types';
import { cn } from '@/lib/utils';

const SCENARIO_LABEL: Record<QuantityScenarioId, CopyKey> = {
  base: 'scenarioBase',
  pilot: 'scenarioPilot',
  volume: 'scenarioVolume',
  draft: 'scenarioDraft',
};

const METRICS: { key: CompareMetric; label: CopyKey }[] = [
  { key: 'quantity', label: 'quantity' },
  { key: 'unitPrice', label: 'unitPrice' },
  { key: 'totalCost', label: 'totalCost' },
  { key: 'leadTime', label: 'leadTime' },
  { key: 'risk', label: 'risk' },
];

function metricValue(row: CompareSnapshot, metric: CompareMetric): number | null {
  if (metric === 'quantity') return row.quantity;
  if (metric === 'unitPrice') return row.unitCents;
  if (metric === 'totalCost') return row.totalCents;
  if (metric === 'leadTime') return row.leadDays;
  return row.risk;
}

function formatMetric(metric: CompareMetric, value: number, locale: Locale): string {
  if (metric === 'unitPrice' || metric === 'totalCost') return formatMoney(value, locale);
  if (metric === 'leadTime') return t(locale, 'dayCount', { n: formatNumber(value, locale) });
  return formatNumber(value, locale);
}

function formatDelta(metric: CompareMetric, value: number, locale: Locale): string {
  const rounded = Math.round(value);
  const abs = Math.abs(rounded);
  const body =
    metric === 'unitPrice' || metric === 'totalCost'
      ? formatMoney(abs, locale)
      : metric === 'leadTime'
        ? t(locale, 'dayCount', { n: formatNumber(abs, locale) })
        : formatNumber(abs, locale);
  if (rounded > 0) return `+${body}`;
  if (rounded < 0) return `−${body}`;
  return body;
}

function toneClass(tone: CompareTone): string {
  if (tone === 'ready') return 'bg-ready-bg text-ready-fg';
  if (tone === 'bad') return 'bg-bad-bg text-bad-fg';
  return 'bg-muted text-foreground';
}

function supplierLabel(row: CompareSnapshot, rows: CompareSnapshot[]): string {
  const parts = row.lines.map((line) => line.partNo).join(', ');
  const base = parts ? `${row.name} · ${parts}` : row.name;
  const twins = rows.filter((item) => {
    const itemParts = item.lines.map((line) => line.partNo).join(', ');
    const itemBase = itemParts ? `${item.name} · ${itemParts}` : item.name;
    return itemBase === base;
  });
  if (twins.length < 2) return base;
  return `${base} · ${twins.findIndex((item) => item.id === row.id) + 1}`;
}

function Figure({
  metric,
  side,
  value,
  tone,
  locale,
  strong,
  caption,
}: {
  metric: CompareMetric;
  side: 'a' | 'b';
  value: number | null;
  tone: CompareTone;
  locale: Locale;
  strong?: boolean;
  caption?: string;
}) {
  const box = 'flex min-h-10 w-full min-w-0 items-center rounded-[8px] px-3 md:min-w-[7.5rem]';
  if (value === null) {
    return (
      <span data-testid="compare-value" data-metric={metric} data-side={side} data-tone="neutral" className={cn(box, 'bg-muted text-[13px] text-tertiary')}>
        {caption ? <span className="sr-only">{caption}</span> : null}—
      </span>
    );
  }
  return (
    <span
      data-testid="compare-value"
      data-metric={metric}
      data-side={side}
      data-tone={tone}
      data-target={value}
      className={cn(box, 'transition-colors duration-300', strong ? 'text-[16px] font-semibold md:text-[18px]' : 'text-[13px] font-medium', toneClass(tone))}
    >
      <span className="flex min-w-0 flex-col">
        {caption ? <span className="text-[11px] leading-4 font-medium md:hidden">{caption}</span> : null}
        <RollingNumber value={value} format={(shown) => formatMetric(metric, shown, locale)} />
      </span>
    </span>
  );
}

function DeltaBadge({
  metric,
  left,
  right,
  locale,
}: {
  metric: CompareMetric;
  left: number | null;
  right: number | null;
  locale: Locale;
}) {
  if (left === null || right === null) {
    return (
      <span data-testid="compare-delta" data-metric={metric} data-tone="neutral" className="text-[13px] text-tertiary">
        —
      </span>
    );
  }
  const tone = compareTone(left, right, metric);
  const word = left === right ? t(locale, 'same') : metric === 'quantity' ? null : tone === 'ready' ? t(locale, 'better') : t(locale, 'worse');
  return (
    <span data-testid="compare-delta" data-metric={metric} data-tone={tone} data-target={right - left}>
      <Pill tone={tone as PillTone}>
        {left === right ? (
          word
        ) : (
          <>
            <RollingNumber value={right - left} format={(shown) => formatDelta(metric, shown, locale)} />
            {word ? <span>{word}</span> : null}
          </>
        )}
      </Pill>
    </span>
  );
}

export function ScenarioCompare({
  suppliers,
  draft,
  locale,
  left,
  right,
  onPair,
}: {
  suppliers: CompareSupplierInput[];
  draft: Record<string, number>;
  locale: Locale;
  left: QuantityScenarioId;
  right: QuantityScenarioId;
  onPair: (left: QuantityScenarioId, right: QuantityScenarioId) => void;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const [formulaOpen, setFormulaOpen] = useState(false);

  const leftRows = useMemo(() => {
    const rows = suppliers.map((supplier) => evaluateScenario(supplier, left, draft));
    const order = rankByTotal(
      rows.map((row) => ({ id: row.id, name: row.name, totalCents: row.totalCents ?? Number.MAX_SAFE_INTEGER })),
    ).map((row) => row.id);
    const byId = new Map(rows.map((row) => [row.id, row]));
    return order.map((id) => byId.get(id)).filter((row): row is CompareSnapshot => row !== undefined);
  }, [suppliers, left, draft]);

  const rightById = useMemo(() => {
    const rows = suppliers.map((supplier) => evaluateScenario(supplier, right, draft));
    return new Map(rows.map((row) => [row.id, row]));
  }, [suppliers, right, draft]);

  const cheapestId = leftRows.find((row) => row.totalCents !== null)?.id ?? leftRows[0]?.id ?? null;
  const activeId = picked && leftRows.some((row) => row.id === picked) ? picked : cheapestId;
  const active = leftRows.find((row) => row.id === activeId) ?? null;
  const activeRight = active ? rightById.get(active.id) ?? null : null;
  const bestLeft = lowestIds(leftRows.map((row) => ({ id: row.id, amount: row.totalCents })));
  const bestRight = lowestIds(
    leftRows.map((row) => ({ id: row.id, amount: rightById.get(row.id)?.totalCents ?? null })),
  );

  const nameA = t(locale, SCENARIO_LABEL[left]);
  const nameB = t(locale, SCENARIO_LABEL[right]);

  return (
    <section aria-labelledby="compare-heading" data-testid="scenario-compare" className="mx-auto max-w-5xl">
      <h2 id="compare-heading" tabIndex={-1} data-testid="compare-heading" className="text-[18px] leading-6 font-medium">
        {t(locale, 'compareTitle')}
      </h2>
      <p className="mt-1 max-w-3xl text-[12px] leading-4 text-tertiary">{t(locale, 'compareHint')}</p>
      <div className="mt-4 flex flex-wrap items-end gap-3">
        <label className="block min-w-[12rem] text-[12px] text-tertiary">
          {t(locale, 'scenarioA')}
          <select
            data-testid="compare-left"
            value={left}
            onChange={(event) => {
              if (isQuantityScenario(event.target.value)) onPair(event.target.value, right);
            }}
            className="mt-1 h-[34px] w-full rounded-[6px] border border-line-strong bg-white px-2 text-[13px] text-foreground"
          >
            {QUANTITY_SCENARIO_IDS.map((id) => (
              <option key={id} value={id}>
                {t(locale, SCENARIO_LABEL[id])}
              </option>
            ))}
          </select>
        </label>
        <span className="pb-2 text-[12px] font-medium text-tertiary" aria-hidden>
          {t(locale, 'versus')}
        </span>
        <label className="block min-w-[12rem] text-[12px] text-tertiary">
          {t(locale, 'scenarioB')}
          <select
            data-testid="compare-right"
            value={right}
            onChange={(event) => {
              if (isQuantityScenario(event.target.value)) onPair(left, event.target.value);
            }}
            className="mt-1 h-[34px] w-full rounded-[6px] border border-line-strong bg-white px-2 text-[13px] text-foreground"
          >
            {QUANTITY_SCENARIO_IDS.map((id) => (
              <option key={id} value={id}>
                {t(locale, SCENARIO_LABEL[id])}
              </option>
            ))}
          </select>
        </label>
        <label className="block min-w-[16rem] flex-1 text-[12px] text-tertiary">
          {t(locale, 'compareFor')}
          <select
            data-testid="compare-supplier"
            value={activeId ?? ''}
            onChange={(event) => setPicked(event.target.value)}
            disabled={leftRows.length === 0}
            className="mt-1 h-[34px] w-full rounded-[6px] border border-line-strong bg-white px-2 text-[13px] text-foreground"
          >
            {leftRows.map((row) => (
              <option key={row.id} value={row.id}>
                {supplierLabel(row, leftRows)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p role="status" className="sr-only" data-testid="compare-status">
        {active ? t(locale, 'compareStatus', { a: nameA, b: nameB, supplier: active.name }) : t(locale, 'noAnswers')}
      </p>

      {active && activeRight ? (
        <>
          <div role="table" data-testid="compare-metrics" className="mt-5">
            <div role="caption" className="sr-only">{t(locale, 'compareStatus', { a: nameA, b: nameB, supplier: active.name })}</div>
            <div role="row" className="mb-1 hidden grid-cols-[8.5rem_minmax(0,1fr)_auto_minmax(0,1fr)] gap-x-2 text-[12px] font-medium text-tertiary md:grid">
              <div role="columnheader">{t(locale, 'measures')}</div>
              <div role="columnheader">
                <span className="inline-flex items-center gap-2">
                  {nameA}
                  {bestLeft.has(active.id) ? (
                    <span data-testid="compare-best" data-side="a">
                      <Pill tone="ready">{t(locale, 'bestPrice')}</Pill>
                    </span>
                  ) : null}
                </span>
              </div>
              <div role="columnheader">{t(locale, 'difference')}</div>
              <div role="columnheader">
                <span className="inline-flex items-center gap-2">
                  {nameB}
                  {bestRight.has(active.id) ? (
                    <span data-testid="compare-best" data-side="b">
                      <Pill tone="ready">{t(locale, 'bestPrice')}</Pill>
                    </span>
                  ) : null}
                </span>
              </div>
            </div>
            {METRICS.map((metric) => {
              const a = metricValue(active, metric.key);
              const b = metricValue(activeRight, metric.key);
              const toneA = a !== null && b !== null ? valueTone(a, b, metric.key) : 'neutral';
              const toneB = a !== null && b !== null ? valueTone(b, a, metric.key) : 'neutral';
              return (
                <div
                  role="row"
                  key={metric.key}
                  className="grid grid-cols-1 gap-2 border-t border-line py-3 md:grid-cols-[8.5rem_minmax(0,1fr)_auto_minmax(0,1fr)] md:items-center md:gap-x-2 md:border-0 md:py-1"
                >
                  <div role="rowheader" className="text-[13px] font-medium text-secondary">
                    {t(locale, metric.label)}
                  </div>
                  <div role="cell" className="min-w-0">
                    <Figure metric={metric.key} side="a" value={a} tone={toneA} locale={locale} strong caption={nameA} />
                  </div>
                  <div role="cell">
                    <DeltaBadge metric={metric.key} left={a} right={b} locale={locale} />
                  </div>
                  <div role="cell" className="min-w-0">
                    <Figure metric={metric.key} side="b" value={b} tone={toneB} locale={locale} strong caption={nameB} />
                  </div>
                </div>
              );
            })}
          </div>

          {active.lines.length > 1 ? (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[640px] text-left">
                <caption className="mb-2 text-left text-[12px] font-medium text-tertiary">{t(locale, 'lineItems')}</caption>
                <thead className="text-[12px] text-tertiary">
                  <tr>
                    <th scope="col" className="px-2 py-1 font-medium">
                      {t(locale, 'articleName')}
                    </th>
                    <th scope="col" className="px-2 py-1 font-medium">
                      {t(locale, 'quantity')} ({nameA})
                    </th>
                    <th scope="col" className="px-2 py-1 font-medium">
                      {t(locale, 'unitPrice')} ({nameA})
                    </th>
                    <th scope="col" className="px-2 py-1 font-medium">
                      {t(locale, 'quantity')} ({nameB})
                    </th>
                    <th scope="col" className="px-2 py-1 font-medium">
                      {t(locale, 'unitPrice')} ({nameB})
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {active.lines.map((line) => {
                    const other = activeRight.lines.find((item) => item.articleId === line.articleId);
                    return (
                      <tr key={line.articleId} data-testid="compare-line" className="border-t border-line">
                        <th scope="row" className="px-2 py-2 text-[13px] font-medium">
                          <span className="text-secondary">{line.partNo}</span>
                          <span className="mt-0.5 block font-normal text-tertiary">{line.name}</span>
                        </th>
                        <td className="px-2 py-2 text-[13px]">
                          <RollingNumber value={line.quantity} format={(shown) => formatNumber(shown, locale)} />
                        </td>
                        <td className="px-2 py-2 text-[13px]">
                          {line.unitCents === null ? (
                            '—'
                          ) : (
                            <RollingNumber value={line.unitCents} format={(shown) => formatMoney(shown, locale)} />
                          )}
                        </td>
                        <td className="px-2 py-2 text-[13px]">
                          <RollingNumber value={other?.quantity ?? line.quantity} format={(shown) => formatNumber(shown, locale)} />
                        </td>
                        <td className="px-2 py-2 text-[13px]">
                          {other?.unitCents === null || other?.unitCents === undefined ? (
                            '—'
                          ) : (
                            <RollingNumber value={other.unitCents} format={(shown) => formatMoney(shown, locale)} />
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : null}

          <div className="mt-3">
            <button
              type="button"
              data-testid="compare-formula"
              className="text-[12px] font-medium text-brand"
              aria-expanded={formulaOpen}
              aria-controls="compare-formula-body"
              onClick={() => setFormulaOpen((open) => !open)}
            >
              {formulaOpen ? t(locale, 'hideFormula') : t(locale, 'showFormula')}
            </button>
            {formulaOpen ? (
              <div id="compare-formula-body" data-testid="compare-formula-body" className="mt-2 max-w-xl rounded-[8px] bg-subtle px-3 py-2 text-[12px] leading-4 text-secondary">
                <p className="font-medium text-foreground">{t(locale, 'formula')}</p>
                <p className="mono mt-1 text-foreground">{t(locale, 'priceFormula')}</p>
                <p className="mono mt-1 text-foreground">{t(locale, 'leadFormula')}</p>
                <p className="mono mt-1 text-foreground">{t(locale, 'riskFormula')}</p>
                <p className="mt-2">{t(locale, 'inputs')}</p>
                {active.lines.map((line) => {
                  const other = activeRight.lines.find((item) => item.articleId === line.articleId);
                  return (
                    <p key={line.articleId} className="mono mt-1 break-all text-foreground">
                      {line.partNo} quantity_a={line.quantity} quantity_b={other?.quantity ?? '—'} baseline={line.baseline} quoted_price=
                      {line.quotedCents === null ? '—' : formatMoney(line.quotedCents, locale)} rating={active.rating} payment_terms=
                      {active.paymentTermsDays} risk_score={active.riskScore}
                    </p>
                  );
                })}
              </div>
            ) : null}
          </div>
        </>
      ) : (
        <p className="mt-6 text-[13px] text-tertiary">{t(locale, 'noAnswers')}</p>
      )}

      {leftRows.length > 0 ? (
        <div className="mt-6 overflow-x-auto">
          <table className="w-full min-w-[640px] text-left" data-testid="compare-suppliers">
            <caption className="mb-2 text-left text-[12px] font-medium text-tertiary">{t(locale, 'everyAnswer')}</caption>
            <thead className="text-[12px] text-tertiary">
              <tr>
                <th scope="col" className="px-2 py-1 font-medium">
                  {t(locale, 'company')}
                </th>
                <th scope="col" className="px-2 py-1 font-medium">
                  {nameA}
                </th>
                <th scope="col" className="px-2 py-1 font-medium">
                  {t(locale, 'difference')}
                </th>
                <th scope="col" className="px-2 py-1 font-medium">
                  {nameB}
                </th>
              </tr>
            </thead>
            <tbody>
              {leftRows.map((row) => {
                const other = rightById.get(row.id);
                const selected = row.id === activeId;
                const a = row.totalCents;
                const b = other?.totalCents ?? null;
                const toneA = a !== null && b !== null ? valueTone(a, b, 'totalCost') : 'neutral';
                const toneB = a !== null && b !== null ? valueTone(b, a, 'totalCost') : 'neutral';
                return (
                  <tr
                    key={row.id}
                    data-testid="compare-supplier-row"
                    data-supplier={row.supplierId}
                    data-selected={selected ? 'true' : 'false'}
                    className={cn('border-t border-line', selected && 'bg-brand-softer')}
                  >
                    <th scope="row" className="px-2 py-2 text-left">
                      <button
                        type="button"
                        data-testid="compare-pick"
                        className="text-left text-[13px] font-medium text-brand"
                        aria-pressed={selected}
                        onClick={() => setPicked(row.id)}
                      >
                        {row.name}
                      </button>
                    </th>
                    <td className="px-2 py-2">
                      <Figure metric="totalCost" side="a" value={a} tone={toneA} locale={locale} />
                    </td>
                    <td className="px-2 py-2">
                      <DeltaBadge metric="totalCost" left={a} right={b} locale={locale} />
                    </td>
                    <td className="px-2 py-2">
                      <Figure metric="totalCost" side="b" value={b} tone={toneB} locale={locale} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}
