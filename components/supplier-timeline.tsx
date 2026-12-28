'use client';

// Vertical rail inspired by Lifeline (https://github.com/evilrabbit/lifeline), MIT, Evil Rabbit.
// The events, expand-on-click rows and product tokens are original to this screen.

import Link from 'next/link';
import { useState } from 'react';
import { Pill } from '@/components/ui/pill';
import { displayValue } from '@/lib/display';
import { formatDate } from '@/lib/format';
import { fieldLabel, t } from '@/lib/i18n';
import { useDemo } from '@/lib/store';
import { supplierHistory, type HistoryEvent, type HistoryKind } from '@/lib/supplier-history';
import type { Locale } from '@/lib/types';
import { cn } from '@/lib/utils';

const KIND_TONE: Record<HistoryKind, 'brand' | 'ready' | 'wait' | 'neutral' | 'bad'> = {
  request: 'brand',
  reply: 'ready',
  decision: 'wait',
  certificate: 'neutral',
  note: 'neutral',
};

export function SupplierTimeline({ supplierId }: { supplierId: string }) {
  const data = useDemo((state) => state.data);
  const locale = useDemo((state) => state.locale);
  const events = supplierHistory(data, supplierId);
  const [openIds, setOpenIds] = useState<string[]>([]);

  if (events.length === 0) {
    return <p className="text-[13px] text-tertiary">{t(locale, 'noActivity')}</p>;
  }

  return (
    <ol className="supplier-timeline" data-testid="supplier-timeline" aria-label={t(locale, 'history')}>
      {events.map((event) => {
        const open = openIds.includes(event.id);
        const canExpand = expandable(event);
        const heading = (
          <>
            <span className="flex min-w-0 flex-col items-start gap-1 sm:flex-row sm:flex-wrap sm:items-center sm:gap-2">
              <Pill tone={toneFor(event, data.demoNow)}>{kindLabel(locale, event.kind)}</Pill>
              <span className="min-w-0 text-[13px] font-medium">{titleFor(event, locale)}</span>
            </span>
            {summaryFor(event, locale) ? <span className="mt-1 block text-[12px] text-tertiary">{summaryFor(event, locale)}</span> : null}
          </>
        );
        return (
          <li key={event.id} className="supplier-timeline-item" data-testid="timeline-item" data-kind={event.kind}>
            <time className="supplier-timeline-date tabular" dateTime={event.at}>
              {formatDate(event.at, locale)}
            </time>
            <span className="supplier-timeline-rail" aria-hidden>
              <span className={cn('supplier-timeline-dot', event.kind === 'certificate' && expired(data.demoNow, event.expiresAt) && 'is-bad')} />
            </span>
            <div className="min-w-0">
              {canExpand ? (
                <button
                  type="button"
                  className="supplier-timeline-toggle"
                  data-testid="timeline-toggle"
                  aria-expanded={open}
                  onClick={() => setOpenIds((current) => (current.includes(event.id) ? current.filter((id) => id !== event.id) : [...current, event.id]))}
                >
                  {heading}
                </button>
              ) : (
                <div className="supplier-timeline-toggle">{heading}</div>
              )}
              {canExpand ? (
                <div className="supplier-timeline-detail" data-open={open ? 'true' : 'false'}>
                  <div className="overflow-hidden">
                    {open ? (
                      <div className="pb-3 pt-1 text-[13px] text-secondary" data-testid="timeline-detail">
                        <EventDetail event={event} locale={locale} supplierId={supplierId} />
                      </div>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function EventDetail({ event, locale, supplierId }: { event: HistoryEvent; locale: Locale; supplierId: string }) {
  const data = useDemo((state) => state.data);
  const contact = event.contactId ? data.contacts.find((item) => item.id === event.contactId) : undefined;
  const user = event.userId ? data.users.find((item) => item.id === event.userId) : undefined;
  const articles = (event.articleIds ?? [])
    .map((id) => data.articles.find((article) => article.id === id))
    .filter((article) => article !== undefined);

  if (event.kind === 'request') {
    return (
      <dl className="flex flex-col gap-1">
        {event.campaignStatus ? (
          <div>
            <dt className="text-tertiary">{t(locale, 'campaignStatus')}</dt>
            <dd>{t(locale, event.campaignStatus === 'in_review' ? 'inReview' : event.campaignStatus)}</dd>
          </div>
        ) : null}
        {event.dueAt ? (
          <div>
            <dt className="text-tertiary">{t(locale, 'deadline')}</dt>
            <dd>{formatDate(event.dueAt, locale)}</dd>
          </div>
        ) : null}
        {event.recipientState ? (
          <div>
            <dt className="text-tertiary">{t(locale, 'supplierAnswer')}</dt>
            <dd>{recipientLabel(locale, event.recipientState)}</dd>
          </div>
        ) : null}
        {contact ? (
          <div>
            <dt className="text-tertiary">{t(locale, 'contact')}</dt>
            <dd>{contact.name}</dd>
          </div>
        ) : null}
        {event.campaignId ? (
          <Link href={`/requests/${event.campaignId}`} className="mt-1 font-medium text-brand">
            {t(locale, 'openProfile')}
          </Link>
        ) : null}
      </dl>
    );
  }

  if (event.kind === 'reply') {
    return (
      <dl className="flex flex-col gap-1">
        {contact ? (
          <div>
            <dt className="text-tertiary">{t(locale, 'contact')}</dt>
            <dd>
              {contact.name} · {contact.role}
            </dd>
          </div>
        ) : null}
        {event.recipientState ? (
          <div>
            <dt className="text-tertiary">{t(locale, 'supplierAnswer')}</dt>
            <dd>{recipientLabel(locale, event.recipientState)}</dd>
          </div>
        ) : null}
        {articles.length > 0 ? (
          <div>
            <dt className="text-tertiary">{t(locale, 'articleCount')}</dt>
            <dd>{articles.map((article) => article.partNo).join(', ')}</dd>
          </div>
        ) : null}
        {event.campaignId ? (
          <Link href={`/requests/${event.campaignId}/responses`} className="mt-1 font-medium text-brand">
            {t(locale, 'openProfile')}
          </Link>
        ) : null}
      </dl>
    );
  }

  if (event.kind === 'decision') {
    return (
      <dl className="flex flex-col gap-1">
        {event.field ? (
          <div>
            <dt className="text-tertiary">{t(locale, 'field')}</dt>
            <dd>{fieldLabel(locale, event.field)}</dd>
          </div>
        ) : null}
        <div>
          <dt className="text-tertiary">{t(locale, 'current')}</dt>
          <dd>{displayValue(event.field ?? '', event.from, locale)}</dd>
        </div>
        <div>
          <dt className="text-tertiary">{t(locale, 'proposed')}</dt>
          <dd>{displayValue(event.field ?? '', event.to, locale)}</dd>
        </div>
        {user ? (
          <div>
            <dt className="text-tertiary">{t(locale, 'decision')}</dt>
            <dd>
              {user.name} · {event.decision === 'reject' ? t(locale, 'rejectedMark') : t(locale, 'approvedMark')}
            </dd>
          </div>
        ) : null}
        {event.note ? <p>{event.note}</p> : null}
        {event.campaignId ? (
          <Link href={`/requests/${event.campaignId}/review`} className="mt-1 font-medium text-brand">
            {t(locale, 'openProfile')}
          </Link>
        ) : null}
      </dl>
    );
  }

  if (event.kind === 'certificate') {
    const isExpired = expired(data.demoNow, event.expiresAt);
    return (
      <dl className="flex flex-col gap-1">
        {event.documentName ? (
          <div>
            <dt className="text-tertiary">{t(locale, 'documents')}</dt>
            <dd className="mono">{event.documentName}</dd>
          </div>
        ) : null}
        {event.expiresAt ? (
          <div>
            <dt className="text-tertiary">{t(locale, 'kindCertificate')}</dt>
            <dd>{t(locale, 'expiresOn', { date: formatDate(event.expiresAt, locale) })}</dd>
          </div>
        ) : null}
        {isExpired ? <Pill tone="bad">{t(locale, 'expired')}</Pill> : null}
      </dl>
    );
  }

  return (
    <div>
      {event.body ? <p className="whitespace-pre-wrap">{event.body}</p> : null}
      {event.link ? (
        <Link href={event.link.startsWith('/') ? event.link : `/suppliers/${supplierId}`} className="mt-2 inline-block font-medium text-brand">
          {t(locale, 'openProfile')}
        </Link>
      ) : null}
    </div>
  );
}

function kindLabel(locale: Locale, kind: HistoryKind): string {
  if (kind === 'request') return t(locale, 'kindRequest');
  if (kind === 'reply') return t(locale, 'kindReply');
  if (kind === 'decision') return t(locale, 'kindDecision');
  if (kind === 'certificate') return t(locale, 'kindCertificate');
  return t(locale, 'kindNote');
}

function titleFor(event: HistoryEvent, locale: Locale): string {
  if (event.kind === 'request') return event.campaignName ?? t(locale, 'kindRequest');
  if (event.kind === 'reply') return event.campaignName ?? t(locale, 'kindReply');
  if (event.kind === 'decision') {
    const field = event.field ? fieldLabel(locale, event.field) : t(locale, 'kindDecision');
    const verb = event.decision === 'reject' ? t(locale, 'rejectedMark') : t(locale, 'approvedMark');
    return `${verb}: ${field}`;
  }
  if (event.kind === 'certificate') return event.documentName ?? t(locale, 'kindCertificate');
  return event.title ?? t(locale, 'kindNote');
}

function summaryFor(event: HistoryEvent, locale: Locale): string | null {
  if (event.kind === 'certificate' && event.expiresAt) return t(locale, 'expiresOn', { date: formatDate(event.expiresAt, locale) });
  if (event.kind === 'request' && event.dueAt) return t(locale, 'due', { date: formatDate(event.dueAt, locale) });
  if (event.kind === 'reply' && event.recipientState) return recipientLabel(locale, event.recipientState);
  return null;
}

function toneFor(event: HistoryEvent, demoNow: string): 'brand' | 'ready' | 'wait' | 'neutral' | 'bad' {
  if (event.kind === 'certificate' && expired(demoNow, event.expiresAt)) return 'bad';
  if (event.kind === 'decision' && event.decision === 'reject') return 'bad';
  if (event.kind === 'decision' && event.decision === 'approve') return 'ready';
  return KIND_TONE[event.kind];
}

function recipientLabel(locale: Locale, state: NonNullable<HistoryEvent['recipientState']>): string {
  if (state === 'opened') return t(locale, 'opened');
  if (state === 'partial') return t(locale, 'partialState');
  if (state === 'answered') return t(locale, 'answered');
  if (state === 'bounced') return t(locale, 'bounced');
  return t(locale, 'sent');
}

function expired(demoNow: string, expiresAt?: string): boolean {
  if (!expiresAt) return false;
  return new Date(expiresAt).getTime() < new Date(demoNow).getTime();
}

function expandable(event: HistoryEvent): boolean {
  if (event.kind === 'note') return Boolean(event.body || event.link);
  return true;
}
