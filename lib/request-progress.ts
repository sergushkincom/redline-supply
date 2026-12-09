import { recipientStats } from './home';
import type { Campaign, ProposedChange } from './types';

export type ProgressStepId = 'sent' | 'responses' | 'review' | 'approved';
export type ProgressStepState = 'complete' | 'current' | 'upcoming';

export interface ProgressStep {
  id: ProgressStepId;
  state: ProgressStepState;
  /** 0–1. Response steps use answered ÷ recipients. Binary steps are 0 or 1. */
  ratio: number;
}

export interface RequestProgress {
  steps: [ProgressStep, ProgressStep, ProgressStep, ProgressStep];
  /** 0 at Sent, 1 at Approved. */
  fill: number;
  responses: { done: number; total: number };
  bestPriceCents: number | null;
  dueAt?: string;
  overdue: boolean;
}

type PriceChange = Pick<ProposedChange, 'campaignId' | 'field' | 'state' | 'to'>;

export function bestUnitPriceCents(changes: PriceChange[], campaignId: string): number | null {
  let best: number | null = null;
  for (const change of changes) {
    if (change.campaignId !== campaignId) continue;
    if (change.field !== 'unitPrice') continue;
    if (change.state === 'rejected') continue;
    if (typeof change.to !== 'number') continue;
    if (best === null || change.to < best) best = change.to;
  }
  return best;
}

export function segmentFill(fill: number, index: number): number {
  const start = index / 3;
  const end = (index + 1) / 3;
  if (fill >= end) return 1;
  if (fill <= start) return 0;
  return (fill - start) / (end - start);
}

function overdue(dueAt: string | undefined, nowIso: string, status: Campaign['status']): boolean {
  if (!dueAt || status === 'draft' || status === 'closed') return false;
  const due = Date.parse(dueAt);
  const now = Date.parse(nowIso);
  if (Number.isNaN(due) || Number.isNaN(now)) return false;
  return due < now;
}

export function requestProgress(
  campaign: Pick<Campaign, 'id' | 'status' | 'recipients' | 'dueAt'>,
  changes: PriceChange[],
  nowIso: string,
): RequestProgress {
  const stats = recipientStats(campaign as Campaign);
  const ratio = stats.recipients === 0 ? 0 : stats.responses / stats.recipients;
  const responses = { done: stats.responses, total: stats.recipients };

  let steps: RequestProgress['steps'];
  let fill: number;

  if (campaign.status === 'draft') {
    steps = [
      { id: 'sent', state: 'current', ratio: 0 },
      { id: 'responses', state: 'upcoming', ratio: 0 },
      { id: 'review', state: 'upcoming', ratio: 0 },
      { id: 'approved', state: 'upcoming', ratio: 0 },
    ];
    fill = 0;
  } else if (campaign.status === 'open') {
    steps = [
      { id: 'sent', state: 'complete', ratio: 1 },
      { id: 'responses', state: 'current', ratio },
      { id: 'review', state: 'upcoming', ratio: 0 },
      { id: 'approved', state: 'upcoming', ratio: 0 },
    ];
    fill = ratio / 3;
  } else if (campaign.status === 'in_review') {
    steps = [
      { id: 'sent', state: 'complete', ratio: 1 },
      { id: 'responses', state: 'complete', ratio },
      { id: 'review', state: 'current', ratio: 1 },
      { id: 'approved', state: 'upcoming', ratio: 0 },
    ];
    fill = 2 / 3;
  } else {
    steps = [
      { id: 'sent', state: 'complete', ratio: 1 },
      { id: 'responses', state: 'complete', ratio },
      { id: 'review', state: 'complete', ratio: 1 },
      { id: 'approved', state: 'complete', ratio: 1 },
    ];
    fill = 1;
  }

  return {
    steps,
    fill,
    responses,
    bestPriceCents: bestUnitPriceCents(changes, campaign.id),
    ...(campaign.dueAt ? { dueAt: campaign.dueAt } : {}),
    overdue: overdue(campaign.dueAt, nowIso, campaign.status),
  };
}
