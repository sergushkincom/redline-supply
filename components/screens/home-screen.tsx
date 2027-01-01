'use client';

import Link from 'next/link';
import { formatDate } from '@/lib/format';
import { doneToday, expiringDocuments, overdueCampaigns, reportGaps, reviewQueue } from '@/lib/home';
import { deadlineSpan, fortnightDays, HOME_EXPIRING_LIMIT, HOME_GAP_LIMIT, homeDeadlines } from '@/lib/home-timeline';
import { t } from '@/lib/i18n';
import { useDemo } from '@/lib/store';
import type { Locale } from '@/lib/types';

function monthLabel(iso: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale === 'de' ? 'de-DE' : 'en-GB', {
    timeZone: 'UTC',
    month: 'short',
  }).format(new Date(iso));
}

export function HomeScreen() {
  const data = useDemo((state) => state.data);
  const locale = useDemo((state) => state.locale);
  const role = useDemo((state) => state.role);
  const reviews = reviewQueue(data, role);
  const overdue = overdueCampaigns(data);
  const expiring = expiringDocuments(data).slice(0, HOME_EXPIRING_LIMIT);
  const gaps = reportGaps(data).slice(0, HOME_GAP_LIMIT);
  const done = doneToday(data);
  const user = data.users.find((item) => item.role === role);
  const days = fortnightDays(data.demoNow);
  const deadlines = homeDeadlines(data, role);
  const windowEnd = days[days.length - 1]?.iso ?? data.demoNow;

  return (
    <div className="home-sheet">
      <p className="home-kicker">{t(locale, 'home')}</p>
      <h1 className="home-title">{t(locale, 'whatNeeds')}</h1>
      <p className="home-lead">
        {t(locale, 'acting')} {user?.name}. {t(locale, 'whatNeedsBody')}
      </p>
      <p className="home-clock">{t(locale, 'demoClock')}</p>

      <section className="home-gantt" aria-labelledby="fortnight-heading" data-testid="home-timeline">
        <div className="home-section-head home-gantt-head">
          <h2 id="fortnight-heading">{t(locale, 'fortnight')}</h2>
          <p className="home-count">{t(locale, 'fortnightBody', { date: formatDate(windowEnd, locale) })}</p>
        </div>
        <div className="home-gantt-scroll">
          <div className="home-gantt-grid">
            <div className="home-gantt-corner" />
            <div className="home-gantt-days" aria-hidden>
              {days.map((day, index) => (
                <div
                  key={day.iso}
                  className="home-gantt-day"
                  data-weekend={day.weekend ? 'true' : 'false'}
                  data-today={index === 0 ? 'true' : 'false'}
                >
                  <span className="home-gantt-month">{day.monthStart ? monthLabel(day.iso, locale) : ''}</span>
                  <span>{day.day}</span>
                </div>
              ))}
            </div>
            {deadlines.map((item) => {
              const span = deadlineSpan(data.demoNow, item.at);
              const left = ((span.start - 1) / days.length) * 100;
              const width = (span.span / days.length) * 100;
              return (
                <div key={item.id} className="home-gantt-row">
                  <Link href={item.href} className="home-gantt-name" title={item.name}>
                    <span className="home-gantt-label">{item.name}</span>
                    <span className="sr-only">
                      {item.kind === 'review'
                        ? t(locale, 'due', { date: formatDate(item.at, locale) })
                        : item.kind === 'overdue'
                          ? `${t(locale, 'overdue')} · ${t(locale, 'due', { date: formatDate(item.at, locale) })}`
                          : t(locale, 'expiresOn', { date: formatDate(item.at, locale) })}
                    </span>
                  </Link>
                  <div className="home-gantt-track">
                    {days.map((day, index) => (
                      <div
                        key={day.iso}
                        className="home-gantt-cell"
                        data-weekend={day.weekend ? 'true' : 'false'}
                        data-today={index === 0 ? 'true' : 'false'}
                      />
                    ))}
                    <span
                      className="home-gantt-bar"
                      data-urgent={item.urgent ? 'true' : 'false'}
                      style={{ left: `${left}%`, width: `calc(${width}% - 4px)` }}
                      title={`${item.name} · ${formatDate(item.at, locale)}`}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section className="home-section" aria-labelledby="reviews-heading">
        <div className="home-section-head">
          <h2 id="reviews-heading">{t(locale, 'reviews')}</h2>
          <span className="home-count">{reviews.length}</span>
        </div>
        {reviews.length === 0 ? <p className="home-empty">{t(locale, 'noReviews')}</p> : null}
        {reviews.map((item) => (
          <Link key={item.campaignId} href={`/requests/${item.campaignId}/review`} className="home-row" data-testid="home-review-row">
            <span className="home-row-name">{item.name}</span>
            <span className="home-row-meta">
              {item.pending > 0 ? t(locale, 'pendingRows', { n: item.pending }) : t(locale, 'readyToFinish')}
            </span>
            <span className="home-row-date">{item.dueAt ? t(locale, 'due', { date: formatDate(item.dueAt, locale) }) : ''}</span>
            <span className="home-row-action">{t(locale, 'reviewAction')}</span>
          </Link>
        ))}
      </section>

      <section className="home-section" aria-labelledby="overdue-heading">
        <div className="home-section-head">
          <h2 id="overdue-heading">{t(locale, 'overdue')}</h2>
          <span className="home-count">{overdue.length}</span>
        </div>
        {overdue.map((campaign) => (
          <Link key={campaign.id} href={`/requests/${campaign.id}`} className="home-row" data-testid="home-overdue-row">
            <span className="home-row-name">{campaign.name}</span>
            <span className="home-row-meta">
              {t(locale, 'unfinishedCount', {
                n: campaign.recipients.filter((recipient) => recipient.state !== 'answered').length,
              })}
            </span>
            <span className="home-row-date" data-urgent="true">
              {campaign.dueAt ? t(locale, 'due', { date: formatDate(campaign.dueAt, locale) }) : t(locale, 'overdue')}
            </span>
            <span className="home-row-action">{t(locale, 'remindAction')}</span>
          </Link>
        ))}
      </section>

      <section className="home-section" aria-labelledby="docs-heading">
        <div className="home-section-head">
          <h2 id="docs-heading">{t(locale, 'expiring')}</h2>
          <span className="home-count">{expiring.length}</span>
        </div>
        {expiring.map((document) => {
          const supplier = data.suppliers.find((item) => item.id === document.supplierId);
          return (
            <Link
              key={document.id}
              href={`/suppliers/${document.supplierId}?tab=details`}
              className="home-row"
              data-testid="home-doc-row"
            >
              <span className="home-row-name">{document.name}</span>
              <span className="home-row-meta">{supplier?.name}</span>
              <span className="home-row-date" data-urgent="true">
                {document.expiresAt ? t(locale, 'expiresOn', { date: formatDate(document.expiresAt, locale) }) : ''}
              </span>
              <span className="home-row-action">{t(locale, 'openProfile')}</span>
            </Link>
          );
        })}
      </section>

      <section className="home-section" aria-labelledby="gaps-heading">
        <div className="home-section-head">
          <h2 id="gaps-heading">{t(locale, 'gaps')}</h2>
          <span className="home-count">{gaps.length}</span>
        </div>
        {gaps.map((gap) => (
          <Link
            key={gap.regulation}
            href={`/reports/${gap.regulation.toLowerCase()}`}
            className="home-row"
            data-testid="home-gap-row"
          >
            <span className="home-row-name">{gap.regulation}</span>
            <span className="home-row-meta">{t(locale, 'unknownShare', { unknown: gap.unknown, total: gap.total })}</span>
            <span className="home-row-date" />
            <span className="home-row-action">{t(locale, 'requestAction')}</span>
          </Link>
        ))}
      </section>

      <section className="home-section" aria-labelledby="done-heading">
        <div className="home-section-head">
          <h2 id="done-heading">{t(locale, 'doneToday')}</h2>
        </div>
        <p className="home-empty">{t(locale, 'doneQuiet')}</p>
        <ul className="home-done">
          {done.map((item) => (
            <li key={item.id}>{item.title}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}
