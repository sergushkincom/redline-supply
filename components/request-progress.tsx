'use client';

import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { formatDate, formatMoney } from '@/lib/format';
import { t } from '@/lib/i18n';
import { requestProgress, segmentFill, type ProgressStep, type ProgressStepId } from '@/lib/request-progress';
import type { Campaign, Locale, ProposedChange } from '@/lib/types';
import { cn } from '@/lib/utils';

export function RequestProgress({
  campaign,
  changes,
  locale,
  now,
}: {
  campaign: Campaign;
  changes: ProposedChange[];
  locale: Locale;
  now: string;
}) {
  const model = requestProgress(campaign, changes, now);
  const peekId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const peekRef = useRef<HTMLDivElement>(null);
  const reason = useRef<'hover' | 'focus' | 'touch' | null>(null);
  const fromPointer = useRef(false);
  const closeTimer = useRef<number | null>(null);
  const openedAt = useRef(0);
  const [open, setOpen] = useState(false);

  function cancelClose() {
    if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
    closeTimer.current = null;
  }

  function scheduleClose() {
    cancelClose();
    closeTimer.current = window.setTimeout(() => {
      if (reason.current !== 'hover') return;
      reason.current = null;
      setOpen(false);
    }, 120);
  }
  const [box, setBox] = useState<{ left: number; top: number; width?: number } | null>(null);
  const closed = campaign.status === 'closed';

  useLayoutEffect(() => {
    if (!open) return;
    const trigger = triggerRef.current;
    if (!trigger) return;

    function place() {
      const current = triggerRef.current;
      const peek = peekRef.current;
      if (!current || !peek) return;
      const rect = current.getBoundingClientRect();
      const width = peek.offsetWidth;
      const height = peek.offsetHeight;
      const row = current.closest('tr')?.getBoundingClientRect();
      const tags = current.closest('tr')?.querySelector('[data-column="tags"]')?.getBoundingClientRect();
      const tagsVisible = Boolean(tags && tags.left >= 0 && tags.right <= window.innerWidth - 4 && tags.width >= 148);
      let left = rect.right + 10;
      let top = (row ? row.top + row.height / 2 : rect.top + rect.height / 2) - height / 2;
      let fitted: number | undefined;
      if (tagsVisible && tags) {
        left = tags.left;
        fitted = tags.width;
      } else if (rect.width >= 148 && rect.left + 148 <= window.innerWidth - 8) {
        left = rect.left;
        fitted = Math.min(rect.width, window.innerWidth - rect.left - 8);
        top = rect.top + (rect.height - height) / 2;
      } else {
        left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
        const below = rect.bottom + 8;
        top = below + height <= window.innerHeight - 8 ? below : Math.max(8, rect.top - height - 8);
      }
      const head = document.querySelector('thead')?.getBoundingClientRect();
      if (head && top < head.bottom + 2) top = head.bottom + 2;
      top = Math.max(8, Math.min(top, window.innerHeight - height - 8));
      setBox(fitted ? { left, top, width: fitted } : { left, top });
    }

    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, locale, model.bestPriceCents, model.dueAt, model.overdue]);

  useEffect(() => {
    return () => {
      if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      reason.current = null;
      setOpen(false);
    }
    function onPointerDown(event: PointerEvent) {
      if (reason.current !== 'touch') return;
      const target = event.target;
      if (target instanceof Node && triggerRef.current?.contains(target)) return;
      reason.current = null;
      setOpen(false);
    }
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, [open]);

  const label = `${campaign.name}. ${model.steps
    .map((step) => {
      const name = stepName(locale, step.id, model.responses);
      const state = step.state === 'complete' ? 'stepDone' : step.state === 'current' ? 'stepNow' : 'stepLater';
      return `${name}, ${t(locale, state)}`;
    })
    .join('. ')}`;

  const price = model.bestPriceCents === null ? t(locale, 'noPriceYet') : formatMoney(model.bestPriceCents, locale);
  const deadline = model.dueAt ? formatDate(model.dueAt, locale) : t(locale, 'noDeadline');

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="inline-grid w-[18.5rem] cursor-default grid-cols-4 rounded-[8px] bg-transparent p-0.5 text-left"
        data-testid="request-progress"
        data-campaign={campaign.id}
        data-status={campaign.status}
        data-fill={model.fill}
        data-done={model.responses.done}
        data-total={model.responses.total}
        aria-describedby={open ? peekId : undefined}
        onPointerDown={(event) => {
          if (event.pointerType === 'mouse' || event.pointerType === 'touch' || event.pointerType === 'pen') {
            fromPointer.current = true;
          }
        }}
        onPointerEnter={(event) => {
          if (event.pointerType === 'touch') return;
          cancelClose();
          if (reason.current === 'focus' || reason.current === 'touch') return;
          reason.current = 'hover';
          setOpen(true);
        }}
        onPointerLeave={(event) => {
          if (event.pointerType === 'touch') return;
          if (reason.current !== 'hover') return;
          scheduleClose();
        }}
        onFocus={() => {
          if (fromPointer.current) return;
          reason.current = 'focus';
          setOpen(true);
        }}
        onBlur={() => {
          fromPointer.current = false;
          reason.current = null;
          setOpen(false);
        }}
        onPointerUp={(event) => {
          if (event.pointerType !== 'touch') {
            requestAnimationFrame(() => {
              fromPointer.current = false;
            });
            return;
          }
          setOpen((value) => {
            const now = performance.now();
            // Touch taps can emit a second pointerup. Ignore that echo so the card stays open.
            if (value && reason.current === 'touch' && now - openedAt.current < 400) return value;
            if (!value || reason.current === 'hover') {
              openedAt.current = now;
              reason.current = 'touch';
              cancelClose();
              return true;
            }
            reason.current = null;
            return false;
          });
        }}
      >
        <span className="sr-only">{label}</span>
        {model.steps.map((step, index) => (
          <Step
            key={step.id}
            step={step}
            index={index}
            fill={model.fill}
            closed={closed}
            locale={locale}
            responses={model.responses}
          />
        ))}
      </button>
      {open
        ? createPortal(
            <div
              ref={peekRef}
              role="tooltip"
              id={peekId}
              data-testid="request-peek"
              data-campaign={campaign.id}
              onPointerEnter={() => {
                if (reason.current !== 'hover') return;
                cancelClose();
              }}
              onPointerLeave={() => {
                if (reason.current !== 'hover') return;
                scheduleClose();
              }}
              className={cn(
                'request-peek fixed z-30 w-max min-w-[148px] rounded-[10px] border border-line border-l-2 bg-white px-2.5 py-2 shadow-card',
                closed ? 'border-l-ready-dot' : campaign.status === 'draft' ? 'border-l-line-strong' : 'border-l-brand-fill',
              )}
              style={
                box
                  ? { left: box.left, top: box.top, ...(box.width ? { width: box.width } : {}) }
                  : { left: 0, top: 0, visibility: 'hidden' }
              }
            >
              <p className="flex items-baseline justify-between gap-2">
                <span className="shrink-0 text-[11px] leading-4 text-tertiary">{t(locale, 'bestPrice')}</span>
                <span
                  className="text-right text-[13px] leading-4 font-semibold tracking-[-0.02em] text-foreground tabular"
                  data-testid="request-peek-price"
                  data-cents={model.bestPriceCents ?? ''}
                >
                  {price}
                </span>
              </p>
              <p className="mt-1 flex items-baseline justify-between gap-2">
                <span className="shrink-0 text-[11px] leading-4 text-tertiary">{t(locale, 'deadline')}</span>
                <span
                  className={cn(
                    'text-right text-[13px] leading-4 font-medium tabular',
                    model.overdue ? 'text-bad-fg' : 'text-foreground',
                  )}
                  data-testid="request-peek-deadline"
                  data-due={model.dueAt ?? ''}
                  data-overdue={model.overdue ? 'true' : 'false'}
                >
                  {deadline}
                  {model.overdue ? ` · ${t(locale, 'pastDue')}` : ''}
                </span>
              </p>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

function stepName(locale: Locale, id: ProgressStepId, responses: { done: number; total: number }): string {
  if (id === 'responses') return t(locale, 'responsesOf', responses);
  if (id === 'review') return t(locale, 'stepReview');
  if (id === 'approved') return t(locale, 'stepApproved');
  return t(locale, 'sent');
}

function Step({
  step,
  index,
  fill,
  closed,
  locale,
  responses,
}: {
  step: ProgressStep;
  index: number;
  fill: number;
  closed: boolean;
  locale: Locale;
  responses: { done: number; total: number };
}) {
  const segment = index < 3 ? segmentFill(fill, index) : 0;
  const label = step.id === 'responses' ? `${responses.done}/${responses.total}` : stepName(locale, step.id, responses);
  const reached = step.state === 'current' && step.ratio >= 1;

  return (
    <span
      aria-hidden
      className="relative flex flex-col items-center gap-1"
      data-testid="request-step"
      data-step={step.id}
      data-state={step.state}
    >
      {index < 3 ? (
        <>
          <span className="absolute top-[2.5px] left-1/2 h-[3px] w-full rounded-full bg-line-strong" />
          <span
            className={cn(
              'request-progress-fill absolute top-[2.5px] left-1/2 h-[3px] rounded-full',
              closed ? 'bg-ready-dot' : 'bg-brand-fill',
            )}
            style={{ width: `${segment * 100}%` }}
          />
        </>
      ) : null}
      <span
        className={cn(
          'relative z-[1] size-2 rounded-full',
          step.state === 'upcoming' && 'border border-line-strong bg-white',
          step.state === 'complete' && (closed ? 'bg-ready-dot' : 'bg-brand-fill'),
          step.state === 'current' && reached && 'bg-brand-fill ring-2 ring-brand-soft',
          step.state === 'current' && !reached && 'border-[1.5px] border-brand-fill bg-white ring-2 ring-brand-soft',
        )}
      />
      <span
        className={cn(
          'whitespace-nowrap text-[11px] leading-[14px] tabular',
          step.state === 'upcoming' && 'text-tertiary',
          step.state === 'complete' && (closed ? 'font-medium text-ready-fg' : 'text-secondary'),
          step.state === 'current' && 'font-medium text-brand',
        )}
      >
        {label}
      </span>
    </span>
  );
}
