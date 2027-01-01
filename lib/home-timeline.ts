import { expiringDocuments, overdueCampaigns, reviewQueue } from './home';
import type { Role, SeedData } from './types';

export const FORTNIGHT_DAYS = 14;
export const HOME_EXPIRING_LIMIT = 4;
export const HOME_GAP_LIMIT = 3;

const DAY_MS = 86_400_000;

export type DeadlineKind = 'review' | 'overdue' | 'expiring';

export interface DeadlineItem {
  id: string;
  kind: DeadlineKind;
  name: string;
  at: string;
  href: string;
  urgent: boolean;
}

export interface FortnightDay {
  iso: string;
  day: number;
  month: number;
  year: number;
  weekend: boolean;
  monthStart: boolean;
}

/** Calendar day in Europe/Berlin, as days since the Unix epoch. */
export function berlinDayNumber(iso: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/Berlin',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(new Date(iso));
  const year = Number(parts.find((part) => part.type === 'year')?.value);
  const month = Number(parts.find((part) => part.type === 'month')?.value);
  const day = Number(parts.find((part) => part.type === 'day')?.value);
  return Date.UTC(year, month - 1, day) / DAY_MS;
}

function isoFromDayNumber(dayNumber: number): string {
  return new Date(dayNumber * DAY_MS).toISOString();
}

export function fortnightDays(nowIso: string): FortnightDay[] {
  const start = berlinDayNumber(nowIso);
  return Array.from({ length: FORTNIGHT_DAYS }, (_, index) => {
    const dayNumber = start + index;
    const date = new Date(dayNumber * DAY_MS);
    const month = date.getUTCMonth() + 1;
    const weekday = date.getUTCDay();
    return {
      iso: isoFromDayNumber(dayNumber),
      day: date.getUTCDate(),
      month,
      year: date.getUTCFullYear(),
      weekend: weekday === 0 || weekday === 6,
      monthStart: index === 0 || date.getUTCDate() === 1,
    };
  });
}

export function deadlineSpan(nowIso: string, atIso: string): { start: number; span: number } {
  const today = berlinDayNumber(nowIso);
  const last = today + FORTNIGHT_DAYS - 1;
  const due = Math.min(last, Math.max(today, berlinDayNumber(atIso)));
  return { start: 1, span: due - today + 1 };
}

function inFortnight(nowIso: string, atIso: string): boolean {
  const today = berlinDayNumber(nowIso);
  const day = berlinDayNumber(atIso);
  return day >= today && day <= today + FORTNIGHT_DAYS - 1;
}

/** Deadlines the home worksheet already knows about, limited to the next two weeks. */
export function homeDeadlines(data: SeedData, role: Role): DeadlineItem[] {
  const items: DeadlineItem[] = [];
  const suppliers = new Map(data.suppliers.map((supplier) => [supplier.id, supplier.name]));

  for (const item of reviewQueue(data, role)) {
    if (!item.dueAt || !inFortnight(data.demoNow, item.dueAt)) continue;
    items.push({
      id: `review-${item.campaignId}`,
      kind: 'review',
      name: item.name,
      at: item.dueAt,
      href: `/requests/${item.campaignId}/review`,
      urgent: false,
    });
  }

  for (const campaign of overdueCampaigns(data)) {
    const at = campaign.dueAt ?? data.demoNow;
    items.push({
      id: `overdue-${campaign.id}`,
      kind: 'overdue',
      name: campaign.name,
      at,
      href: `/requests/${campaign.id}`,
      urgent: true,
    });
  }

  for (const document of expiringDocuments(data).slice(0, HOME_EXPIRING_LIMIT)) {
    if (!document.expiresAt || !inFortnight(data.demoNow, document.expiresAt)) continue;
    const supplier = suppliers.get(document.supplierId);
    items.push({
      id: `doc-${document.id}`,
      kind: 'expiring',
      name: supplier ? `${document.name} · ${supplier}` : document.name,
      at: document.expiresAt,
      href: `/suppliers/${document.supplierId}?tab=details`,
      urgent: true,
    });
  }

  return items.sort((a, b) => a.at.localeCompare(b.at) || a.name.localeCompare(b.name));
}
