import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { generate } from '@/lib/mock/generate';
import { bestUnitPriceCents, requestProgress, segmentFill } from '@/lib/request-progress';
import type { Campaign, ProposedChange } from '@/lib/types';

const now = '2026-11-20T08:00:00.000Z';
const banned = readFileSync('.github/banned-words.txt', 'utf8')
  .split('\n')
  .map((line) => line.trim())
  .filter(Boolean);

function campaign(partial: Partial<Campaign> = {}): Campaign {
  return {
    id: 'cmp',
    name: 'Sample',
    templateId: 'tpl_price',
    tags: [],
    sentBy: 'u_buyer',
    approverIds: ['u_buyer'],
    requiredApprovals: 1,
    recipients: [],
    status: 'draft',
    ...partial,
  };
}

function price(partial: Partial<ProposedChange> = {}): ProposedChange {
  return {
    id: partial.id ?? 'chg',
    campaignId: 'cmp',
    entity: 'article',
    entityId: 'a1',
    field: 'unitPrice',
    from: 1000,
    to: 1500,
    source: { kind: 'supplier_answer', requestId: 'cmp', contactId: 'c1', at: now },
    sensitive: false,
    decisions: [],
    state: 'to_review',
    ...partial,
  };
}

describe('request progress', () => {
  it('leaves a draft on the first step', () => {
    const progress = requestProgress(campaign({ dueAt: '2026-12-10T08:00:00.000Z' }), [], now);
    expect(progress.steps.map((step) => step.state)).toEqual(['current', 'upcoming', 'upcoming', 'upcoming']);
    expect(progress.fill).toBe(0);
    expect(progress.responses).toEqual({ done: 0, total: 0 });
    expect(progress.bestPriceCents).toBeNull();
    expect(progress.overdue).toBe(false);
  });

  it('fills an open request by the share of answers', () => {
    const progress = requestProgress(
      campaign({
        status: 'open',
        dueAt: '2026-11-27T08:00:00.000Z',
        recipients: [
          { contactId: 'c1', supplierId: 's1', articleIds: [], state: 'answered' },
          { contactId: 'c2', supplierId: 's2', articleIds: [], state: 'sent' },
          { contactId: 'c3', supplierId: 's3', articleIds: [], state: 'partial' },
          { contactId: 'c4', supplierId: 's4', articleIds: [], state: 'opened' },
        ],
      }),
      [],
      now,
    );
    expect(progress.steps.map((step) => step.state)).toEqual(['complete', 'current', 'upcoming', 'upcoming']);
    expect(progress.responses).toEqual({ done: 1, total: 4 });
    expect(progress.fill).toBeCloseTo(1 / 12);
    expect(progress.steps[1]?.ratio).toBeCloseTo(0.25);
    expect(segmentFill(progress.fill, 0)).toBeCloseTo(0.25);
    expect(segmentFill(progress.fill, 1)).toBe(0);
  });

  it('reaches review while still showing the response count', () => {
    const progress = requestProgress(
      campaign({
        status: 'in_review',
        recipients: [
          { contactId: 'c1', supplierId: 's1', articleIds: [], state: 'answered' },
          { contactId: 'c2', supplierId: 's2', articleIds: [], state: 'sent' },
        ],
      }),
      [],
      now,
    );
    expect(progress.steps.map((step) => step.state)).toEqual(['complete', 'complete', 'current', 'upcoming']);
    expect(progress.responses).toEqual({ done: 1, total: 2 });
    expect(progress.fill).toBeCloseTo(2 / 3);
    expect(segmentFill(progress.fill, 0)).toBe(1);
    expect(segmentFill(progress.fill, 1)).toBe(1);
    expect(segmentFill(progress.fill, 2)).toBe(0);
  });

  it('fills every step once the request is closed', () => {
    const progress = requestProgress(
      campaign({ status: 'closed', dueAt: '2026-08-01T08:00:00.000Z' }),
      [],
      now,
    );
    expect(progress.steps.every((step) => step.state === 'complete')).toBe(true);
    expect(progress.fill).toBe(1);
    expect(segmentFill(1, 2)).toBe(1);
    expect(progress.overdue).toBe(false);
  });

  it('ignores a rejected price when it is the lowest', () => {
    const changes = [
      price({ id: 'low', to: 100, state: 'rejected' }),
      price({ id: 'mid', to: 500, state: 'to_review' }),
      price({ id: 'high', to: 800, state: 'approved' }),
      price({ id: 'other', campaignId: 'other', to: 50 }),
      price({ id: 'text', field: 'legalName', to: 'Nope' }),
    ];
    expect(bestUnitPriceCents(changes, 'cmp')).toBe(500);
    expect(requestProgress(campaign(), changes, now).bestPriceCents).toBe(500);
  });

  it('returns no price when every quote was rejected', () => {
    expect(bestUnitPriceCents([price({ to: 100, state: 'rejected' })], 'cmp')).toBeNull();
  });

  it('marks a past deadline only while the request is still running', () => {
    const dueAt = '2026-11-19T08:00:00.000Z';
    expect(requestProgress(campaign({ status: 'open', dueAt }), [], now).overdue).toBe(true);
    expect(requestProgress(campaign({ status: 'in_review', dueAt }), [], now).overdue).toBe(true);
    expect(requestProgress(campaign({ status: 'draft', dueAt }), [], now).overdue).toBe(false);
    expect(requestProgress(campaign({ status: 'closed', dueAt }), [], now).overdue).toBe(false);
    expect(requestProgress(campaign({ status: 'open', dueAt: '2026-11-21T08:00:00.000Z' }), [], now).overdue).toBe(false);
  });

  it('matches the seeded requests', () => {
    const data = generate({ banned });
    const byId = (id: string) => data.campaigns.find((item) => item.id === id)!;

    const reach = requestProgress(byId('cmp_reach'), data.changes, data.demoNow);
    expect(reach.steps.map((step) => step.state)).toEqual(['complete', 'current', 'upcoming', 'upcoming']);
    expect(reach.responses).toEqual({ done: 12, total: 31 });
    expect(reach.bestPriceCents).not.toBeNull();
    expect(reach.overdue).toBe(false);

    const rohs = requestProgress(byId('cmp_rohs'), data.changes, data.demoNow);
    expect(rohs.steps[2]?.state).toBe('current');
    expect(rohs.bestPriceCents).toBe(1150);

    const cbam = requestProgress(byId('cmp_cbam'), data.changes, data.demoNow);
    expect(cbam.steps[2]?.state).toBe('current');
    expect(cbam.bestPriceCents).toBeNull();

    const closed = requestProgress(byId('cmp_closed'), data.changes, data.demoNow);
    expect(closed.fill).toBe(1);
    const kept = data.changes.filter(
      (change) =>
        change.campaignId === 'cmp_closed' &&
        change.field === 'unitPrice' &&
        change.state !== 'rejected' &&
        typeof change.to === 'number',
    );
    expect(closed.bestPriceCents).toBe(Math.min(...kept.map((change) => change.to as number)));

    const draft = requestProgress(byId('cmp_draft'), data.changes, data.demoNow);
    expect(draft.steps[0]?.state).toBe('current');
    expect(draft.bestPriceCents).toBeNull();
    expect(draft.dueAt).toBeTruthy();
  });
});
