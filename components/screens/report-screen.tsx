'use client';

import {
  getCoreRowModel,
  getExpandedRowModel,
  getGroupedRowModel,
  useReactTable,
  type ColumnDef,
  type ExpandedState,
} from '@tanstack/react-table';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, Tooltip, XAxis, YAxis } from 'recharts';
import { FormulaReveal } from '@/components/formula';
import { SupplierMosaic } from '@/components/supplier-mosaic';
import { Button } from '@/components/ui/button';
import { Pill } from '@/components/ui/pill';
import { coverage, type CoverageRow } from '@/lib/coverage';
import { formatNumber, formatPercent } from '@/lib/format';
import { t, type CopyKey } from '@/lib/i18n';
import { useDemo } from '@/lib/store';
import type { Regulation } from '@/lib/types';
import { cn } from '@/lib/utils';

const REGULATIONS: Regulation[] = ['CBAM', 'REACH', 'RoHS', 'EUDR', 'LkSG'];

const KNOWN_KEY: Record<Regulation, CopyKey> = {
  CBAM: 'co2eKnown',
  REACH: 'reachKnown',
  RoHS: 'rohsKnown',
  EUDR: 'eudrKnown',
  LkSG: 'lksgKnown',
};
const UNKNOWN_KEY: Record<Regulation, CopyKey> = {
  CBAM: 'co2eUnknown',
  REACH: 'reachUnknown',
  RoHS: 'rohsUnknown',
  EUDR: 'eudrUnknown',
  LkSG: 'lksgUnknown',
};

// Kept outside the component. A new array on every render makes the table regroup, reset its page
// and render again, without end.
const GROUPING = ['cnCode'];

export function ReportScreen({ regulation }: { regulation: Regulation }) {
  const data = useDemo((state) => state.data);
  const locale = useDemo((state) => state.locale);
  const [ready, setReady] = useState(false);
  const [expanded, setExpanded] = useState<ExpandedState>({});
  const [supplierFilter, setSupplierFilter] = useState<string | null>(null);
  const result = useMemo(() => coverage(data, regulation), [data, regulation]);
  const tableRows = useMemo(
    () => (supplierFilter ? result.rows.filter((row) => row.supplierId === supplierFilter) : result.rows),
    [result.rows, supplierFilter],
  );
  const selectedSupplier = supplierFilter ? result.bySupplier.find((item) => item.supplierId === supplierFilter) : null;
  const columns = useMemo<ColumnDef<CoverageRow>[]>(
    () => [
      { accessorKey: 'cnCode', header: t(locale, 'cnCode') },
      { accessorKey: 'partNo', header: t(locale, 'partNo') },
      { accessorKey: 'supplierName', header: t(locale, 'suppliers') },
      { id: 'co2e', accessorFn: (row) => row.co2eKg ?? -1, header: t(locale, 'co2e') },
      { id: 'status', accessorFn: (row) => (row.known ? 1 : 0), header: t(locale, 'status') },
    ],
    [locale],
  );
  const table = useReactTable({
    data: tableRows,
    columns,
    state: { grouping: GROUPING, expanded },
    onExpandedChange: setExpanded,
    getCoreRowModel: getCoreRowModel(),
    getGroupedRowModel: getGroupedRowModel(),
    getExpandedRowModel: getExpandedRowModel(),
    autoResetExpanded: false,
    autoResetPageIndex: false,
  });
  useEffect(() => setReady(true), []);
  useEffect(() => {
    setSupplierFilter(null);
    setExpanded({});
  }, [regulation]);
  useEffect(() => {
    if (!supplierFilter) {
      setExpanded({});
      return;
    }
    const next: ExpandedState = {};
    for (const row of tableRows) next[`cnCode:${row.cnCode}`] = true;
    setExpanded(next);
  }, [supplierFilter, tableRows]);

  const bars = result.bySupplier.slice(0, 8).map((supplier) => ({
    name: supplier.name.split(' ')[0] ?? supplier.name,
    known: supplier.known,
    unknown: supplier.unknown,
  }));
  const requestHref = `/requests?compose=1&regulation=${regulation}&suppliers=${result.unknownSupplierIds.slice(0, 40).join(',')}`;

  function download() {
    const header = ['part', 'name', 'cn', 'supplier', 'known', 'co2e', 'eu_default'];
    const lines = result.rows.map((row) => [row.partNo, row.name, row.cnCode, row.supplierName, row.known ? 'known' : 'unknown', row.co2eKg ?? '', row.euDefault ?? '']);
    const csv = [header, ...lines].map((line) => line.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${regulation.toLowerCase()}-coverage.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="flex h-full min-h-0 overflow-hidden rounded-[12px] bg-white shadow-card max-md:flex-col">
      <nav className="shrink-0 overflow-auto border-line p-3 max-md:border-b md:w-[220px] md:border-r" aria-label={t(locale, 'reports')}>
        {/* The phone keeps only the reports: the pinned one is among them, and the dashboards are in the main menu. */}
        <div className="max-md:hidden">
          <p className="px-2 text-[11px] font-medium tracking-[0.06em] text-tertiary">{t(locale, 'pinned')}</p>
          <Link href="/reports/cbam" className={cn('mt-1 block rounded-[8px] px-2 py-2 text-[13px]', regulation === 'CBAM' ? 'bg-brand-soft text-brand' : 'text-secondary')}>CBAM</Link>
          <p className="mt-4 px-2 text-[11px] font-medium tracking-[0.06em] text-tertiary">{t(locale, 'dashboards')}</p>
          <Link href="/suppliers" className="block rounded-[8px] px-2 py-2 text-[13px] text-secondary">{t(locale, 'suppliers')}</Link>
          <Link href="/articles" className="block rounded-[8px] px-2 py-2 text-[13px] text-secondary">{t(locale, 'articles')}</Link>
        </div>
        <p className="px-2 text-[11px] font-medium md:mt-4 tracking-[0.06em] text-tertiary">{t(locale, 'regulationReports')}</p>
        <div className="max-md:mt-1 max-md:flex max-md:flex-wrap max-md:gap-1" data-testid="report-list">
          {REGULATIONS.map((item) => (
            <Link key={item} aria-current={item === regulation ? 'page' : undefined} href={`/reports/${item.toLowerCase()}`} className={cn('block rounded-[8px] px-2 py-2 text-[13px]', item === regulation ? 'bg-brand-soft font-medium text-brand' : 'text-secondary')}>{item}</Link>
          ))}
        </div>
      </nav>
      <div className="min-h-0 min-w-0 flex-1 overflow-auto p-4 md:p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="title">{regulation}</h1>
            <p className="mt-1 text-[13px] text-secondary">{t(locale, 'coverage')}</p>
          </div>
          <Button variant="secondary" onClick={download}>{t(locale, 'download')}</Button>
        </div>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <article className="rounded-[12px] border border-line p-4">
            <Pill tone="ready">{t(locale, KNOWN_KEY[regulation])}</Pill>
            <p className="kpi tabular mt-3">{formatNumber(result.known, locale)}<span className="text-[16px] font-normal text-tertiary"> / {formatNumber(result.total, locale)}</span></p>
            <div className="mt-3"><FormulaReveal locale={locale} formula={result.formula} inputs={result.inputs} /></div>
          </article>
          <article className="rounded-[12px] border border-line p-4">
            <Pill tone="bad">{t(locale, UNKNOWN_KEY[regulation])}</Pill>
            <p className="kpi tabular mt-3">{formatNumber(result.unknown, locale)}<span className="text-[16px] font-normal text-tertiary"> / {formatNumber(result.total, locale)}</span></p>
            <Button asChild className="mt-3">
              <a href={requestHref} data-testid="request-status">{t(locale, 'requestStatus')}</a>
            </Button>
          </article>
        </div>
        {ready ? (
          <div className="mt-4 grid gap-3">
            <div className="rounded-[12px] border border-line p-3">
              <div className="flex items-baseline justify-between gap-3 px-2">
                <h2 className="text-[13px] font-medium">{t(locale, 'mosaicTitle')}</h2>
                <p className="text-[12px] text-tertiary">{formatPercent(result.ratio, locale)} {t(locale, 'known').toLowerCase()}</p>
              </div>
              <div className="mt-2">
                <SupplierMosaic suppliers={result.bySupplier} locale={locale} selectedId={supplierFilter} onSelect={setSupplierFilter} />
              </div>
            </div>
            <div role="region" aria-label={t(locale, 'reports')} tabIndex={0} className="overflow-auto rounded-[12px] border border-line p-3">
              <h2 className="px-2 text-[13px] font-medium">{t(locale, 'bySupplier')}</h2>
              <BarChart width={420} height={220} data={bars}>
                <CartesianGrid stroke="#ECEDEF" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="known" name={t(locale, KNOWN_KEY[regulation])} stackId="a" fill="#3069E6" isAnimationActive={false} />
                <Bar dataKey="unknown" name={t(locale, UNKNOWN_KEY[regulation])} stackId="a" fill="#EFEFEF" isAnimationActive={false} />
              </BarChart>
            </div>
          </div>
        ) : (
          <div className="mt-4 h-[412px] rounded-[12px] border border-line" aria-hidden />
        )}
        <div className="mt-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-[13px] font-medium">{t(locale, 'articleTable')}</h2>
            <p className="text-[12px] text-tertiary">
              {selectedSupplier ? t(locale, 'mosaicShowing', { name: selectedSupplier.name }) : t(locale, 'groupByCn')}
            </p>
          </div>
          {selectedSupplier ? (
            <Button variant="secondary" size="sm" data-testid="mosaic-clear" onClick={() => setSupplierFilter(null)}>
              {t(locale, 'mosaicClear')}
            </Button>
          ) : null}
        </div>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-left">
            <caption className="sr-only">{t(locale, 'articleTable')}</caption>
            <thead className="text-[12px] text-tertiary">
              <tr>
                <th className="px-2 py-2 font-medium">{t(locale, 'partNo')}</th>
                <th className="px-2 py-2 font-medium">{t(locale, 'suppliers')}</th>
                <th className="px-2 py-2 font-medium">{t(locale, 'co2e')}</th>
                <th className="px-2 py-2 font-medium">{t(locale, 'euDefault')}</th>
                <th className="px-2 py-2 font-medium">{t(locale, 'status')}</th>
              </tr>
            </thead>
            <tbody>
              {table.getRowModel().rows.map((row) => {
                if (row.getIsGrouped()) {
                  const sample = row.subRows[0]?.original;
                  return (
                    <tr key={row.id} className="border-t border-line bg-subtle">
                      <th colSpan={5} scope="colgroup" className="px-2 py-2 text-left text-[13px] font-medium">
                        <button type="button" aria-expanded={row.getIsExpanded()} onClick={row.getToggleExpandedHandler()}>
                          {row.getIsExpanded() ? '▾' : '▸'} {String(row.getValue('cnCode'))} · {sample?.category} ({row.subRows.length})
                        </button>
                      </th>
                    </tr>
                  );
                }
                const item = row.original;
                if (!item) return null;
                return (
                  <tr key={row.id} className="border-t border-line" style={{ height: 48 }} data-testid="article-row" data-supplier-id={item.supplierId}>
                    <td className="px-2 text-[13px]"><span className="mono">{item.partNo}</span><span className="block text-tertiary">{item.name}</span></td>
                    <td className="px-2 text-[13px]"><Link className="text-brand" href={`/suppliers/${item.supplierId}`}>{item.supplierName}</Link></td>
                    <td className="px-2 text-[13px] tabular">{item.co2eKg === null ? t(locale, 'unknown') : `${formatNumber(item.co2eKg, locale, 2)} kg`}</td>
                    <td className="px-2 text-[13px] tabular">{item.euDefault === null ? '—' : item.euDefault}</td>
                    <td className="px-2"><Pill tone={item.known ? 'ready' : 'bad'}>{item.known ? t(locale, 'known') : t(locale, 'unknown')}</Pill></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

