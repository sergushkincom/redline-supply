'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FormulaReveal } from '@/components/formula';
import { RollingNumber } from '@/components/rolling-number';
import { ScenarioCompare } from '@/components/scenario-compare';
import { CampaignTabs } from '@/components/screens/review-screen';
import { SourceChip } from '@/components/source-chip';
import { Button } from '@/components/ui/button';
import { Pill } from '@/components/ui/pill';
import { useFlipList } from '@/components/use-flip-list';
import { displayValue } from '@/lib/display';
import { currentOf } from '@/lib/fields';
import { formatMoney, formatNumber } from '@/lib/format';
import { recipientStats } from '@/lib/home';
import { t } from '@/lib/i18n';
import {
  applyRules,
  baselineQty,
  lowestIds,
  parseCompareParam,
  parseRule,
  rankByTotal,
  totalCost,
  type CompareSupplierInput,
  type QuantityScenarioId,
  type Rule,
} from '@/lib/scenario';
import { useDemo } from '@/lib/store';
import type { ArticleFieldKey, Locale, SeedData, Source, SupplierFieldKey } from '@/lib/types';
import { cn } from '@/lib/utils';

export function ResponsesScreen({ id, compare }: { id: string; compare?: string }) {
  const data = useDemo((state) => state.data);
  const locale = useDemo((state) => state.locale);
  const qty = useDemo((state) => state.qty);
  const setQty = useDemo((state) => state.setQty);
  const router = useRouter();
  const pathname = usePathname();
  const initialCompare = parseCompareParam(compare);
  const [view, setView] = useState<'raw' | 'scenarios' | 'compare'>(initialCompare.open ? 'compare' : 'raw');
  const [pair, setPair] = useState<{ left: QuantityScenarioId; right: QuantityScenarioId }>({
    left: initialCompare.left,
    right: initialCompare.right,
  });
  const [rules, setRules] = useState<Rule[]>([]);
  const [draft, setDraft] = useState('');
  const [ruleError, setRuleError] = useState(false);
  const campaign = data.campaigns.find((item) => item.id === id);
  const template = data.templates.find((item) => item.id === campaign?.templateId);

  useEffect(() => {
    const next = parseCompareParam(compare);
    if (next.open) {
      setView('compare');
      setPair({ left: next.left, right: next.right });
      return;
    }
    setView((current) => (current === 'compare' ? 'scenarios' : current));
  }, [compare]);

  const answered = useMemo(
    () => campaign?.recipients.filter((recipient) => recipient.state === 'answered' || recipient.state === 'partial') ?? [],
    [campaign],
  );

  if (!campaign || !template) return <p className="rounded-[12px] bg-white p-8 shadow-card">{t(locale, 'emptyTitle')}</p>;
  const stats = recipientStats(campaign);
  const articles = [...new Set(answered.flatMap((recipient) => recipient.articleIds))]
    .map((articleId) => data.articles.find((article) => article.id === articleId))
    .filter((article) => article !== undefined);

  const scenarioSuppliers = answered
    .filter((recipient) => recipient.state === 'answered')
    .map((recipient) => {
      const supplier = data.suppliers.find((item) => item.id === recipient.supplierId);
      if (!supplier) return null;
      let total = 0;
      for (const articleId of recipient.articleIds) {
        const price = quoted(data.changes, id, recipient.contactId, articleId, 'unitPrice');
        const units = qty[`${id}:${articleId}`] ?? baselineQty(articleId);
        if (typeof price === 'number') total += totalCost(price, units).cents;
      }
      return {
        supplierId: supplier.id,
        contactId: recipient.contactId,
        name: supplier.name,
        rating: supplier.rating,
        paymentTermsDays: Number(currentOf(supplier.fields.paymentTermsDays).value),
        totalCents: total,
        articleIds: recipient.articleIds,
      };
    })
    .filter((item) => item !== null);

  const ranked = applyRules(scenarioSuppliers, rules);
  const visible = new Set(ranked.suppliers.map((supplier) => supplier.supplierId));
  const columns = scenarioSuppliers.filter((supplier) => rules.length === 0 || visible.has(supplier.supplierId));
  const scenarioRows = rankByTotal(
    columns.map((supplier) => {
      const lines = supplier.articleIds.map((articleId) => {
        const article = data.articles.find((item) => item.id === articleId);
        const units = qty[`${id}:${articleId}`] ?? baselineQty(articleId);
        const price = quoted(data.changes, id, supplier.contactId, articleId, 'unitPrice');
        return {
          articleId,
          partNo: article?.partNo ?? articleId,
          name: article?.name ?? '',
          unitCents: typeof price === 'number' ? price : null,
          qty: units,
          totalCents: typeof price === 'number' ? totalCost(price, units).cents : null,
        };
      });
      return {
        id: supplier.contactId,
        supplierId: supplier.supplierId,
        name: supplier.name,
        rating: supplier.rating,
        paymentTermsDays: supplier.paymentTermsDays,
        totalCents: lines.reduce((sum, line) => sum + (line.totalCents ?? 0), 0),
        lines,
      };
    }),
  );

  function showCompare(left: QuantityScenarioId, right: QuantityScenarioId) {
    setPair({ left, right });
    setView('compare');
    router.replace(showComparePair(pathname, { left, right }), { scroll: false });
  }

  function showView(next: 'raw' | 'scenarios') {
    setView(next);
    if (compare || view === 'compare') router.replace(pathname, { scroll: false });
  }

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-[12px] bg-white shadow-card">
      <div className="border-b border-line px-5 pt-4">
        <h1 className="sr-only">{t(locale, 'titleResponses', { name: campaign.name })}</h1>
        <p className="text-[12px] font-medium text-tertiary">
          <Link href="/requests" className="text-brand underline underline-offset-2">{t(locale, 'requests')}</Link> / {campaign.name}
        </p>
        <CampaignTabs id={id} active="responses" responses={stats.responses} />
        <div className="mt-3 flex gap-2 pb-3">
          <button type="button" data-testid="view-raw" className={cn('rounded-[6px] px-3 py-1.5 text-[13px] font-medium', view === 'raw' ? 'bg-brand-soft text-brand' : 'text-secondary')} onClick={() => showView('raw')} aria-pressed={view === 'raw'}>{t(locale, 'raw')}</button>
          <button type="button" data-testid="view-scenarios" className={cn('rounded-[6px] px-3 py-1.5 text-[13px] font-medium', view === 'scenarios' ? 'bg-brand-soft text-brand' : 'text-secondary')} onClick={() => showView('scenarios')} aria-pressed={view === 'scenarios'}>{t(locale, 'scenarios')}</button>
          <button type="button" data-testid="view-compare" className={cn('rounded-[6px] px-3 py-1.5 text-[13px] font-medium', view === 'compare' ? 'bg-brand-soft text-brand' : 'text-secondary')} onClick={() => showCompare(pair.left, pair.right)} aria-pressed={view === 'compare'}>{t(locale, 'compare')}</button>
        </div>
      </div>
      {view === 'compare' ? (
        <div className="min-h-0 flex-1 overflow-auto px-5 py-4">
          <ScenarioCompare
            suppliers={compareSuppliers(data, id)}
            draft={draftQty(qty, id)}
            locale={locale}
            left={pair.left}
            right={pair.right}
            onPair={showCompare}
          />
        </div>
      ) : view === 'raw' ? (
        <div className="min-h-0 flex-1 overflow-auto">
          {answered.length === 0 ? <p className="px-5 py-8 text-[13px] text-tertiary">{t(locale, 'noAnswers')}</p> : (
            <table className="w-full text-left">
              <caption className="sr-only">{t(locale, 'raw')}</caption>
              <thead className="bg-muted text-[12px] text-tertiary">
                <tr>
                  <th className="px-3 py-2 font-medium">{t(locale, 'contact')}</th>
                  <th className="px-3 py-2 font-medium">{t(locale, 'company')}</th>
                  {template.questions.map((question) => (
                    <th key={question.id} className="px-3 py-2 font-medium">{question.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {answered.map((recipient) => {
                  const contact = data.contacts.find((item) => item.id === recipient.contactId);
                  const supplier = data.suppliers.find((item) => item.id === recipient.supplierId);
                  return (
                    <tr key={recipient.contactId} className="border-b border-line align-top" style={{ minHeight: 48 }}>
                      <td className="px-3 py-3 text-[13px]">{contact?.name}</td>
                      <td className="px-3 py-3 text-[13px]"><Link className="text-brand" href={`/suppliers/${recipient.supplierId}`}>{supplier?.name}</Link></td>
                      {template.questions.map((question, index) => {
                        if (recipient.state === 'partial' && index > 0) return <td key={question.id} className="px-3 py-3 text-tertiary">—</td>;
                        const entityId = question.target.entity === 'supplier' ? recipient.supplierId : recipient.articleIds[0];
                        const change = data.changes.find((item) => item.campaignId === id && item.field === question.target.field && item.entityId === entityId && (item.source.kind !== 'supplier_answer' || item.source.contactId === recipient.contactId));
                        const value = change ? change.to : entityId ? currentValue(data, question.target.entity, entityId, question.target.field) : null;
                        const source: Source = change?.source ?? { kind: 'supplier_answer', requestId: id, contactId: recipient.contactId, at: recipient.lastResponseAt ?? campaign.sentAt ?? data.demoNow };
                        return (
                          <td key={question.id} className="px-3 py-3">
                            <div className="text-[13px] font-medium">{displayValue(question.target.field, value, locale)}</div>
                            <div className="mt-1"><SourceChip source={source} locale={locale} /></div>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      ) : (
        <div className="flex min-h-0 flex-1">
          <aside className="w-[220px] shrink-0 overflow-auto border-r border-line p-3">
            <h2 className="text-[12px] font-medium text-tertiary">{t(locale, 'scenarioVars')}</h2>
            <ul className="mt-2 flex flex-col gap-2">
              {articles.map((article) => (
                <li key={article.id}>
                  <label className="text-[12px] text-secondary">
                    {article.partNo}
                    <span className="mt-0.5 block text-tertiary">{t(locale, 'unitsPerYear')}</span>
                    <input
                      type="number"
                      min={1}
                      data-testid="scenario-qty"
                      data-article-id={article.id}
                      value={qty[`${id}:${article.id}`] ?? baselineQty(article.id)}
                      onChange={(event) => setQty(`${id}:${article.id}`, Math.max(1, Number(event.target.value) || 1))}
                      className="mt-1 h-[34px] w-full rounded-[6px] border border-line-strong px-2 text-[13px]"
                    />
                  </label>
                </li>
              ))}
            </ul>
            <Button
              variant="secondary"
              className="mt-3 w-full"
              data-testid="open-compare"
              onClick={() => {
                const next = pairFromDraft(articles, qty, id);
                showCompare(next.left, next.right);
              }}
            >
              {t(locale, 'compareQuantities')}
            </Button>
          </aside>
          <div className="min-w-0 flex-1 overflow-auto p-3">
            <form
              className="mb-3 flex flex-wrap items-end gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                const parsed = parseRule(draft);
                if (!parsed.ok) {
                  setRuleError(true);
                  return;
                }
                setRuleError(false);
                setRules((current) => [...current, parsed.rule]);
                setDraft('');
              }}
            >
              <label className="text-[12px] text-tertiary">
                {t(locale, 'plainRule')}
                <input value={draft} onChange={(event) => setDraft(event.target.value)} placeholder={t(locale, 'rulePlaceholder')} className="mt-1 h-[34px] w-72 rounded-[6px] border border-line-strong px-2 text-[13px] text-foreground" />
              </label>
              <Button type="submit" variant="secondary">{t(locale, 'applyRule')}</Button>
              {rules.length > 0 ? <Button type="button" variant="ghost" onClick={() => setRules([])}>{t(locale, 'clearFilters')}</Button> : null}
            </form>
            <p className="text-[12px] text-tertiary">{t(locale, 'ruleHelp')}</p>
            {ruleError ? <p className="mt-1 text-[12px] text-danger" role="alert">{t(locale, 'ruleError')}</p> : null}
            {rules.length > 0 ? <p className="mt-2 text-[12px] font-medium">{t(locale, 'appliedRules')}: {ranked.notes.join(', ')}</p> : null}
            {scenarioRows.length === 0 ? <p className="mt-6 text-[13px] text-tertiary">{t(locale, 'noAnswers')}</p> : (
              <ScenarioRank rows={scenarioRows} locale={locale} />
            )}
          </div>
        </div>
      )}
    </div>
  );
}

const SCENARIO_COLS = 'grid grid-cols-[minmax(0,1.6fr)_112px_120px_minmax(220px,0.9fr)] items-start gap-2 px-2';

type ScenarioLine = {
  articleId: string;
  partNo: string;
  name: string;
  unitCents: number | null;
  qty: number;
  totalCents: number | null;
};

type ScenarioRowModel = {
  id: string;
  supplierId: string;
  name: string;
  rating: number;
  paymentTermsDays: number;
  totalCents: number;
  lines: ScenarioLine[];
};

function ScenarioRank({ rows, locale }: { rows: ScenarioRowModel[]; locale: Locale }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const orderKey = rows.map((row) => row.id).join('|');
  useFlipList(rootRef, orderKey);
  const best = lowestIds(rows.map((row) => ({ id: row.id, amount: row.totalCents })));
  const money = (cents: number) => formatMoney(cents, locale);

  return (
    <div ref={rootRef} role="table" data-testid="scenario-rank" className="mt-3 min-w-[720px]">
      <div role="caption" className="sr-only">{t(locale, 'scenarios')}</div>
      <div role="row" className={cn(SCENARIO_COLS, 'py-2 text-[12px] font-medium text-tertiary')}>
        <div role="columnheader">{t(locale, 'company')}</div>
        <div role="columnheader">{t(locale, 'paymentTerms')}</div>
        <div role="columnheader">{t(locale, 'performance')}</div>
        <div role="columnheader">{t(locale, 'totalCost')}</div>
      </div>
      {rows.map((row) => {
        const cheapest = best.has(row.id);
        return (
          <div
            role="row"
            key={row.id}
            data-testid="scenario-row"
            data-flip-id={row.id}
            data-supplier={row.supplierId}
            data-cents={row.totalCents}
            data-best={cheapest ? 'true' : 'false'}
            className={cn(SCENARIO_COLS, 'scenario-row relative border-t border-line py-3')}
          >
            <div role="cell" className="min-w-0">
              <Link className="text-[13px] font-medium text-brand" href={`/suppliers/${row.supplierId}`}>{row.name}</Link>
              <ul className="mt-1 flex flex-col gap-1">
                {row.lines.filter((line): line is ScenarioLine & { unitCents: number; totalCents: number } => line.unitCents !== null && line.totalCents !== null).map((line) => (
                  <li key={line.articleId} data-testid="scenario-line" data-article-id={line.articleId} data-unit-cents={line.unitCents} data-qty={line.qty} className="text-[12px] leading-4 text-tertiary">
                    <span className="text-secondary">{line.partNo}</span>
                    <span className="mx-1 text-quaternary">·</span>
                    <span className="text-foreground">{line.name}</span>
                    <span className="mt-0.5 block tabular text-secondary">
                      {formatMoney(line.unitCents, locale)} × {formatNumber(line.qty, locale)} ={' '}
                      <RollingNumber value={line.totalCents} format={money} testId="line-total" />
                    </span>
                    <FormulaReveal locale={locale} formula="quantity × unit_price" inputs={{ quantity: line.qty, unit_price: formatMoney(line.unitCents, locale) }} />
                  </li>
                ))}
              </ul>
            </div>
            <div role="cell" className="pt-0.5 text-[13px]">{displayValue('paymentTermsDays', row.paymentTermsDays, locale)}</div>
            <div role="cell" className="pt-0.5 text-[13px]" aria-label={`${row.rating} / 5`}>{'★'.repeat(row.rating)}{'☆'.repeat(5 - row.rating)}</div>
            <div role="cell" className={cn('flex flex-wrap items-center gap-2 self-start rounded-[6px] px-2 py-1 text-[13px]', cheapest && 'bg-ready-bg text-ready-fg')}>
              <RollingNumber value={row.totalCents} format={money} testId="supplier-total" />
              <span className="inline-flex h-6 min-w-[7.25rem] items-center">
                {cheapest ? <span data-testid="best-price-badge"><Pill tone="ready">{t(locale, 'bestPrice')}</Pill></span> : null}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function quoted(changes: { campaignId: string; entityId: string; field: string; to: unknown; state: string; source: Source }[], campaignId: string, contactId: string, articleId: string, field: string): number | null {
  const change = changes.find((item) => item.campaignId === campaignId && item.entityId === articleId && item.field === field && item.state !== 'rejected' && (item.source.kind !== 'supplier_answer' || item.source.contactId === contactId));
  if (change && typeof change.to === 'number') return change.to;
  return null;
}

function currentValue(data: SeedData, entity: 'supplier' | 'article', entityId: string, field: string): unknown {
  if (entity === 'supplier') {
    const supplier = data.suppliers.find((item) => item.id === entityId);
    return supplier?.fields[field as SupplierFieldKey]?.at(-1)?.value ?? null;
  }
  const article = data.articles.find((item) => item.id === entityId);
  return article?.fields[field as ArticleFieldKey]?.at(-1)?.value ?? null;
}

function showComparePair(pathname: string, next: { left: QuantityScenarioId; right: QuantityScenarioId }): string {
  return `${pathname}?compare=${next.left},${next.right}`;
}

function draftQty(qty: Record<string, number>, campaignId: string): Record<string, number> {
  const prefix = `${campaignId}:`;
  const next: Record<string, number> = {};
  for (const [key, value] of Object.entries(qty)) {
    if (key.startsWith(prefix)) next[key.slice(prefix.length)] = value;
  }
  return next;
}

function pairFromDraft(
  articles: { id: string }[],
  qty: Record<string, number>,
  campaignId: string,
): { left: QuantityScenarioId; right: QuantityScenarioId } {
  const edited = articles.some((article) => {
    const value = qty[`${campaignId}:${article.id}`];
    return value !== undefined && value !== baselineQty(article.id);
  });
  return edited ? { left: 'draft', right: 'base' } : { left: 'base', right: 'volume' };
}

function compareSuppliers(data: SeedData, campaignId: string): CompareSupplierInput[] {
  const campaign = data.campaigns.find((item) => item.id === campaignId);
  if (!campaign) return [];
  const rows: CompareSupplierInput[] = [];
  for (const recipient of campaign.recipients) {
    if (recipient.state !== 'answered') continue;
    const supplier = data.suppliers.find((item) => item.id === recipient.supplierId);
    if (!supplier) continue;
    const terms = currentOf(supplier.fields.paymentTermsDays).value;
    rows.push({
      id: recipient.contactId,
      supplierId: supplier.id,
      name: supplier.name,
      rating: supplier.rating,
      paymentTermsDays: typeof terms === 'number' ? terms : 0,
      riskScore: supplier.riskScore,
      lines: recipient.articleIds.map((articleId) => {
        const article = data.articles.find((item) => item.id === articleId);
        return {
          articleId,
          partNo: article?.partNo ?? articleId,
          name: article?.name ?? '',
          quotedCents: quoted(data.changes, campaignId, recipient.contactId, articleId, 'unitPrice'),
        };
      }),
    });
  }
  return rows;
}
