import { describe, expect, it } from 'vitest';
import { seed } from '@/lib/seed';
import { supplierHistory } from '@/lib/supplier-history';

describe('supplier history', () => {
  it('lists requests, replies and certificates for the first supplier', () => {
    const events = supplierHistory(seed, 's01');
    expect(events.some((event) => event.kind === 'request')).toBe(true);
    expect(events.some((event) => event.kind === 'reply')).toBe(true);
    expect(events.some((event) => event.kind === 'certificate' && event.expiresAt)).toBe(true);
    expect(events.filter((event) => event.kind === 'decision')).toHaveLength(0);
  });

  it('lists review decisions for a supplier on the closed campaign', () => {
    const events = supplierHistory(seed, 's33');
    const decisions = events.filter((event) => event.kind === 'decision');
    expect(decisions.length).toBeGreaterThan(0);
    expect(decisions.every((event) => event.decision === 'approve' || event.decision === 'reject')).toBe(true);
    expect(events.some((event) => event.kind === 'request')).toBe(true);
    expect(events.some((event) => event.kind === 'reply')).toBe(true);
    expect(events.some((event) => event.kind === 'certificate')).toBe(true);
  });

  it('places a certificate on its expiry date and skips draft requests', () => {
    const events = supplierHistory(seed, 's01');
    const certificate = events.find((event) => event.kind === 'certificate');
    expect(certificate?.at).toBe(certificate?.expiresAt);
    expect(events.some((event) => event.campaignId === 'cmp_draft')).toBe(false);
  });

  it('sorts newest first', () => {
    const events = supplierHistory(seed, 's33');
    const times = events.map((event) => event.at);
    expect(times).toEqual([...times].sort((left, right) => right.localeCompare(left)));
  });
});
