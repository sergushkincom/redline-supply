'use client';

import { Check, ChevronDown, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type KeyboardEvent } from 'react';
import { SourceChip } from '@/components/source-chip';
import { Button } from '@/components/ui/button';
import { Menu } from '@/components/ui/menu';
import { Pill } from '@/components/ui/pill';
import { clearTween, prefersReducedMotion, tweenHeight, useHeightTween } from '@/components/use-height-tween';
import { displayValue } from '@/lib/display';
import { approverCount } from '@/lib/fields';
import { formatDate } from '@/lib/format';
import { recipientStats } from '@/lib/home';
import { fieldLabel, t } from '@/lib/i18n';
import { approvalMeter, fieldKey, finishBlock, tally } from '@/lib/review';
import { canRoleDecide, useDemo } from '@/lib/store';
import type { ProposedChange } from '@/lib/types';
import { cn } from '@/lib/utils';

export function ReviewScreen({ id }: { id: string }) {
  const data = useDemo((state) => state.data);
  const locale = useDemo((state) => state.locale);
  const role = useDemo((state) => state.role);
  const decideChange = useDemo((state) => state.decideChange);
  const bulk = useDemo((state) => state.bulk);
  const finish = useDemo((state) => state.finish);
  const campaign = data.campaigns.find((item) => item.id === id);
  const changes = data.changes.filter((change) => change.campaignId === id);
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  const listRef = useRef<HTMLDivElement>(null);
  const layoutVersion = changes
    .map((change) => `${change.id}:${change.state}:${change.decisions.map((item) => `${item.userId}${item.decision}`).join('.')}`)
    .join('|');
  useHeightTween(listRef, layoutVersion);

  const groups = useMemo(() => {
    if (!campaign) return [];
    const map = new Map<string, ProposedChange[]>();
    for (const change of changes) {
      const supplierId =
        change.entity === 'supplier'
          ? change.entityId
          : (campaign.recipients.find((recipient) => recipient.articleIds.includes(change.entityId))?.supplierId ??
            data.articles.find((article) => article.id === change.entityId)?.supplierIds[0] ??
            '');
      const list = map.get(supplierId) ?? [];
      list.push(change);
      map.set(supplierId, list);
    }
    return [...map.entries()];
  }, [campaign, changes, data.articles]);

  if (!campaign) {
    return <p className="rounded-[12px] bg-white p-8 shadow-card">{t(locale, 'emptyTitle')}</p>;
  }

  const stats = recipientStats(campaign);
  const block = finishBlock(role, campaign, changes);
  const acted = new Set(changes.flatMap((change) => change.decisions.map((decision) => decision.userId)));
  const done = campaign.approverIds.filter((userId) => acted.has(userId)).length;
  const needsSecond = changes.some((change) => change.sensitive && change.state === 'to_review' && approverCount(change) === 1);
  const counts = tally(changes);

  return (
    <div className="flex h-full min-h-0 flex-col overflow-x-hidden overflow-y-auto rounded-[12px] bg-white shadow-card xl:flex-row xl:overflow-hidden">
      <div className="flex min-w-0 flex-1 flex-col xl:min-h-0 xl:overflow-hidden">
        <div className="sticky top-0 z-10 border-b border-line bg-white px-4 pt-4 xl:static xl:z-auto xl:px-5">
          <h1 className="sr-only">{t(locale, 'titleReview', { name: campaign.name })}</h1>
          <p className="text-[12px] leading-4 font-medium break-words text-tertiary">
            <Link href="/requests" className="text-brand underline underline-offset-2">
              {t(locale, 'requests')}
            </Link>
            <span> / {campaign.name}</span>
          </p>
          <CampaignTabs id={id} active="review" responses={stats.responses} className="flex-wrap" />
        </div>
        <div className="xl:min-h-0 xl:flex-1 xl:overflow-auto [overflow-anchor:none]">
          {campaign.status === 'closed' ? <p className="mx-5 mt-4 rounded-[8px] bg-subtle px-3 py-2 text-[13px] text-secondary">{t(locale, 'closedReview')}</p> : null}
          {changes.length === 0 ? <p className="px-5 py-10 text-[13px] text-tertiary">{t(locale, 'noneYet')}</p> : null}
          <div ref={listRef} className="px-3 py-3" onKeyDown={(event) => moveFocus(event)}>
            {groups.map(([supplierId, rows]) => {
              const supplier = data.suppliers.find((item) => item.id === supplierId);
              const groupTally = tally(rows);
              const supplierRows = rows.filter((change) => change.entity === 'supplier');
              const articleIds = [...new Set(rows.filter((change) => change.entity === 'article').map((change) => change.entityId))];
              const isClosed = closed[supplierId];
              const bodyId = `supplier-fields-${supplierId}`;
              const settled = rows.length > 0 && groupTally.toReview === 0;
              return (
                <section key={supplierId} data-testid="supplier-group" className="mb-3 overflow-hidden rounded-[12px] border border-line">
                  <header data-height-id={`header-${supplierId}`} className="flex flex-wrap items-center gap-x-3 gap-y-2 bg-subtle px-3 py-2">
                    <button
                      type="button"
                      data-testid="supplier-toggle"
                      className="flex max-w-full items-center gap-2 text-left text-[13px] font-medium break-words"
                      onClick={() => setClosed((state) => ({ ...state, [supplierId]: !state[supplierId] }))}
                      aria-expanded={!isClosed}
                      aria-controls={bodyId}
                    >
                      <ChevronDown size={16} aria-hidden className={cn('shrink-0 transition-transform duration-[380ms] ease-[cubic-bezier(0.4,0,0.2,1)]', isClosed && '-rotate-90')} />
                      {supplier?.name ?? supplierId}
                    </button>
                    <p className="text-[12px] leading-4 font-medium">
                      <span className="text-ready-fg">
                        {groupTally.approved} {t(locale, 'approvedWord')}
                      </span>
                      <span className="text-tertiary"> · </span>
                      <span className="text-bad-fg">
                        {groupTally.rejected} {t(locale, 'rejectedWord')}
                      </span>
                      <span className="text-tertiary"> · </span>
                      <span className="text-secondary">
                        {groupTally.toReview} {t(locale, 'toReview')}
                      </span>
                    </p>
                    {settled ? (
                      <span data-testid="supplier-done">
                        <Pill tone="ready">{t(locale, 'supplierDone')}</Pill>
                      </span>
                    ) : null}
                    <span className="ml-auto flex max-w-full flex-wrap justify-end gap-2">
                      <Menu
                        trigger={<Button variant="secondary">{t(locale, 'approveAll')}</Button>}
                        items={[
                          { id: 'all', label: t(locale, 'approveAll'), onSelect: () => bulk(id, supplierId, 'approve_all') },
                          { id: 'prices', label: t(locale, 'exceptPrices'), onSelect: () => bulk(id, supplierId, 'approve_except_prices') },
                          { id: 'bank', label: t(locale, 'exceptBank'), onSelect: () => bulk(id, supplierId, 'approve_except_bank') },
                        ]}
                      />
                      <Menu
                        trigger={<Button variant="danger">{t(locale, 'rejectAll')}</Button>}
                        items={[
                          { id: 'all', label: t(locale, 'rejectAll'), onSelect: () => bulk(id, supplierId, 'reject_all') },
                          { id: 'prices', label: t(locale, 'rejectPrices'), onSelect: () => bulk(id, supplierId, 'reject_prices') },
                          { id: 'bank', label: t(locale, 'rejectBank'), onSelect: () => bulk(id, supplierId, 'reject_bank') },
                        ]}
                      />
                    </span>
                  </header>
                  <GroupBody open={!isClosed} id={bodyId}>
                    {supplierRows.length > 0 ? (
                      <Section label={t(locale, 'supplierFields')}>
                        {supplierRows.map((change) => (
                          <DiffRow key={change.id} change={change} rows={rows} locale={locale} role={role} requiredApprovals={campaign.requiredApprovals} onDecide={decideChange} closed={campaign.status === 'closed'} />
                        ))}
                      </Section>
                    ) : null}
                    {articleIds.map((articleId) => {
                      const article = data.articles.find((item) => item.id === articleId);
                      const articleRows = rows.filter((change) => change.entityId === articleId);
                      return (
                        <Section key={articleId} label={article ? `${article.name} · ${article.partNo}` : articleId}>
                          {articleRows.map((change) => (
                            <DiffRow key={change.id} change={change} rows={rows} locale={locale} role={role} requiredApprovals={campaign.requiredApprovals} onDecide={decideChange} closed={campaign.status === 'closed'} />
                          ))}
                        </Section>
                      );
                    })}
                  </GroupBody>
                </section>
              );
            })}
          </div>
          <p className="sr-only">
            {counts.approved} {t(locale, 'approvedWord')}, {counts.rejected} {t(locale, 'rejectedWord')}
          </p>
        </div>
      </div>
      <aside data-testid="review-summary" className="flex w-full shrink-0 flex-col gap-4 border-t border-line p-4 xl:w-[300px] xl:border-t-0 xl:border-l">
        <div>
          <h2 className="text-[13px] leading-[18px] font-medium">
            {t(locale, 'requiredApprovals')}{' '}
            <span className={done >= campaign.requiredApprovals ? 'text-ready-fg' : 'text-secondary'}>
              ({Math.min(done, campaign.requiredApprovals)}/{campaign.requiredApprovals})
            </span>
          </h2>
          <ul className="mt-3 flex flex-col gap-2">
            {campaign.approverIds.map((userId) => {
              const person = data.users.find((item) => item.id === userId);
              const reviewed = acted.has(userId);
              return (
                <li key={userId} className="flex items-center gap-2">
                  <span className="flex size-7 items-center justify-center rounded-full bg-muted text-[11px] font-medium">{person?.name.slice(0, 1)}</span>
                  <span className="min-w-0 flex-1 truncate text-[13px]">{person?.name}</span>
                  <Pill tone={reviewed ? 'ready' : 'neutral'}>{reviewed ? t(locale, 'reviewed') : t(locale, 'waiting')}</Pill>
                </li>
              );
            })}
          </ul>
        </div>
        <p className="text-[13px] leading-[18px] text-secondary">{t(locale, 'finishBody')}</p>
        {needsSecond ? (
          <p className="rounded-[8px] bg-wait-bg px-3 py-2 text-[13px] leading-[18px] text-wait-fg">
            <span className="font-medium">{t(locale, 'needSecond')}. </span>
            {t(locale, 'twoApproverSentence')}
          </p>
        ) : null}
        {block === 'need-head' ? <p className="text-[12px] leading-4 text-tertiary">{t(locale, 'headFinishes')}</p> : null}
        <Button data-testid="finish-review" className="w-full xl:w-auto" disabled={block !== 'ready'} onClick={() => finish(id)}>
          {t(locale, 'finish')}
        </Button>
        <p className="text-[12px] leading-4 text-tertiary">{formatDate(data.demoNow, locale, true)}</p>
      </aside>
    </div>
  );
}

function Section({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p className="border-b border-line bg-white px-3 py-2 text-[12px] leading-4 font-medium break-words text-tertiary">{label}</p>
      {children}
    </div>
  );
}

function GroupBody({ open, id, children }: { open: boolean; id: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [present, setPresent] = useState(open);
  const first = useRef(true);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;

    if (first.current) {
      first.current = false;
      if (!open) {
        el.style.height = '0px';
        el.style.overflow = 'hidden';
      }
      return;
    }

    if (!open && !present) {
      el.style.transition = 'none';
      el.style.height = '0px';
      el.style.overflow = 'hidden';
      return;
    }

    if (prefersReducedMotion()) {
      if (open) {
        setPresent(true);
        clearTween(el);
      } else {
        el.style.transition = 'none';
        el.style.height = '0px';
        el.style.overflow = 'hidden';
        setPresent(false);
      }
      return;
    }

    if (open && !present) {
      setPresent(true);
      return;
    }

    if (open) {
      const from = el.getBoundingClientRect().height;
      el.style.transition = 'none';
      el.style.height = 'auto';
      const to = el.getBoundingClientRect().height;
      el.style.height = `${from}px`;
      void el.offsetHeight;
      return tweenHeight(el, from, to, () => {
        if (ref.current) clearTween(ref.current);
      });
    }

    const from = el.getBoundingClientRect().height;
    return tweenHeight(el, from, 0, () => setPresent(false));
  }, [open, present]);

  return (
    <div ref={ref} id={id} data-testid="supplier-body" data-open={open ? 'true' : 'false'} inert={!open} aria-hidden={open ? undefined : true}>
      {present ? children : null}
    </div>
  );
}

function DiffRow({
  change,
  rows,
  locale,
  role,
  requiredApprovals,
  onDecide,
  closed,
}: {
  change: ProposedChange;
  rows: ProposedChange[];
  locale: 'en' | 'de';
  role: 'buyer' | 'compliance' | 'head';
  requiredApprovals: 1 | 2;
  onDecide: (id: string, decision: 'approve' | 'reject') => void;
  closed: boolean;
}) {
  const conflict = rows.filter((row) => fieldKey(row) === fieldKey(change)).length > 1;
  const changing = JSON.stringify(change.from) !== JSON.stringify(change.to);
  const empty = change.from === null || change.from === undefined || change.from === '';
  const approved = change.state === 'approved' || change.state === 'applied';
  const rejected = change.state === 'rejected';
  const allowed = canRoleDecide(role, change) && !closed && change.state !== 'applied';
  const done = approverCount(change);
  const meter = approvalMeter(change, requiredApprovals);
  const showStrike = changing && !empty;
  const seen = useRef(done);
  const ticks = useRef(0);
  if (done > seen.current) ticks.current += 1;
  seen.current = done;
  const motionTick = ticks.current;
  const decisionKey = change.decisions.map((item) => `${item.userId}:${item.decision}`).join('|');
  const seenKey = useRef(decisionKey);
  const pulses = useRef(0);
  const pulseKind = useRef<'approve' | 'reject' | null>(null);
  if (decisionKey !== seenKey.current) {
    const latest = change.decisions[change.decisions.length - 1];
    if (latest?.decision === 'approve' || latest?.decision === 'reject') {
      pulses.current += 1;
      pulseKind.current = latest.decision;
    }
    seenKey.current = decisionKey;
  }
  const pulse = pulses.current;
  const kind = pulseKind.current;
  const rowRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = rowRef.current;
    if (!el || pulse === 0 || prefersReducedMotion()) return;
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = '';
  }, [pulse]);

  return (
    <div
      ref={rowRef}
      data-testid="review-row"
      data-field={change.field}
      data-height-id={change.id}
      data-motion-tick={motionTick}
      data-row-mark={pulse > 0 ? kind ?? undefined : undefined}
      className={cn('review-grid scroll-mt-28 border-b border-line xl:scroll-mt-0', pulse > 0 && 'review-row-mark')}
    >
      <div className="review-grid-label min-w-0 text-[13px] leading-[18px] break-words text-secondary">
        {fieldLabel(locale, change.field)}
        {conflict ? <span className="mt-0.5 block text-[12px] text-wait-fg">{t(locale, 'conflict')}</span> : null}
      </div>
      <div className="review-grid-old min-w-0 text-[13px] leading-[18px] text-tertiary">
        <p className="mb-0.5 text-[12px] leading-4 font-medium text-tertiary xl:hidden">{t(locale, 'current')}</p>
        <span
          key={motionTick}
          data-testid="old-value"
          className={cn('inline-block max-w-full whitespace-normal break-words xl:truncate', showStrike && 'review-old', showStrike && motionTick > 0 && 'review-strike')}
        >
          {displayValue(change.field, change.from, locale)}
        </span>
      </div>
      <div className="review-grid-proposed min-w-0">
        <p className="mb-0.5 text-[12px] leading-4 font-medium text-tertiary xl:hidden">{t(locale, 'proposed')}</p>
        <div
          data-testid="proposed-value"
          className={cn(
            'relative isolate rounded-[6px] px-2 py-1 text-[13px] leading-[18px] font-medium',
            approved && 'bg-ready-bg text-ready-fg',
            rejected && 'bg-bad-bg text-bad-fg',
          )}
        >
          {motionTick > 0 && !rejected ? (
            <span key={motionTick} data-testid="value-flash" className="review-flash pointer-events-none absolute inset-0 -z-10 rounded-[6px]" aria-hidden />
          ) : null}
          <span className="relative block max-w-full whitespace-normal break-words xl:truncate">{displayValue(change.field, change.to, locale)}</span>
          {rejected ? <span className="relative ml-2 text-[12px] font-semibold">{t(locale, 'rejectedMark')}</span> : null}
          {approved ? <span className="relative ml-2 text-[12px] font-medium">{t(locale, 'approvedWord')}</span> : null}
          {meter ? <ApprovalMeter changeId={change.id} done={meter.done} need={meter.need} locale={locale} animate={motionTick > 0} /> : null}
          {conflict && !rejected ? <span className="relative mt-0.5 block text-[12px] text-tertiary">{t(locale, 'conflictHint')}</span> : null}
        </div>
      </div>
      <div className="review-grid-source min-w-0">
        <SourceChip source={change.source} locale={locale} />
      </div>
      <div className="review-grid-actions flex shrink-0 justify-end gap-2 self-start xl:gap-1 xl:self-center">
        <button
          type="button"
          data-review-action="approve"
          data-testid="approve-change"
          aria-label={t(locale, 'approve')}
          aria-pressed={approved}
          disabled={!allowed}
          onClick={() => onDecide(change.id, 'approve')}
          className={cn('inline-flex size-11 shrink-0 items-center justify-center rounded-[6px] border xl:size-[34px]', approved ? 'border-ready-dot bg-ready-bg text-ready-dot' : 'border-line-strong bg-white text-secondary')}
        >
          <Check size={16} aria-hidden />
        </button>
        <button
          type="button"
          data-review-action="reject"
          data-testid="reject-change"
          aria-label={t(locale, 'reject')}
          aria-pressed={rejected}
          disabled={!allowed}
          onClick={() => onDecide(change.id, 'reject')}
          className={cn('inline-flex size-11 shrink-0 items-center justify-center rounded-[6px] border xl:size-[34px]', rejected ? 'border-bad-dot bg-bad-bg text-bad-dot' : 'border-line-strong bg-white text-secondary')}
        >
          <X size={16} aria-hidden />
        </button>
      </div>
    </div>
  );
}

function ApprovalMeter({
  changeId,
  done,
  need,
  locale,
  animate,
}: {
  changeId: string;
  done: number;
  need: number;
  locale: 'en' | 'de';
  animate: boolean;
}) {
  const pct = need === 0 ? 0 : Math.round((done / need) * 100);
  const [width, setWidth] = useState(() => (animate && !prefersReducedMotion() ? 0 : pct));
  useEffect(() => {
    if (prefersReducedMotion()) {
      setWidth(pct);
      return;
    }
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => setWidth(pct));
    });
    return () => {
      cancelAnimationFrame(first);
      if (second) cancelAnimationFrame(second);
    };
  }, [pct]);
  const label = t(locale, 'approvalProgress', { done, need });
  const labelId = `approval-label-${changeId}`;
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={need}
      aria-valuenow={done}
      aria-labelledby={labelId}
      data-testid="approval-progress"
      data-done={done}
      data-need={need}
      className="relative mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5"
    >
      <span className="relative h-1.5 w-16 shrink-0 overflow-hidden rounded-full bg-line-strong" aria-hidden>
        <span data-testid="approval-fill" className="review-fill block h-full rounded-full bg-ready-dot" style={{ width: `${width}%` }} />
      </span>
      <span id={labelId} className="whitespace-nowrap text-[12px] leading-4 font-medium text-secondary">
        {label}
      </span>
    </div>
  );
}

function moveFocus(event: KeyboardEvent<HTMLDivElement>) {
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
  const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('[data-review-action]')].filter((button) => !button.closest('[inert]'));
  const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
  if (index < 0) return;
  event.preventDefault();
  const next = event.key === 'ArrowDown' ? buttons[index + 1] : buttons[index - 1];
  next?.focus();
}

export function CampaignTabs({ id, active, responses, className }: { id: string; active: 'overview' | 'responses' | 'review'; responses: number; className?: string }) {
  const locale = useDemo((state) => state.locale);
  const tabs = [
    { key: 'overview' as const, href: `/requests/${id}`, label: t(locale, 'overview') },
    { key: 'responses' as const, href: `/requests/${id}/responses`, label: `${t(locale, 'responses')} ${responses}` },
    { key: 'review' as const, href: `/requests/${id}/review`, label: t(locale, 'reviewTab') },
  ];
  return (
    <div className={cn('mt-3 flex gap-1', className)} role="tablist">
      {tabs.map((tab) => (
        <Link
          key={tab.key}
          href={tab.href}
          role="tab"
          aria-selected={active === tab.key}
          className={cn('rounded-[8px] px-3 py-2 text-[13px] leading-[18px] font-medium', active === tab.key ? 'bg-brand-soft text-brand' : 'text-secondary hover:bg-hover')}
        >
          {tab.label}
        </Link>
      ))}
    </div>
  );
}
