import { describe, expect, it } from 'vitest';
import { generate } from '@/lib/mock/generate';
import { berlinDayNumber, deadlineSpan, fortnightDays, homeDeadlines } from '@/lib/home-timeline';

const data = generate();

describe('home timeline', () => {
  it('covers fourteen Berlin days from the demo clock', () => {
    const days = fortnightDays(data.demoNow);
    expect(days).toHaveLength(14);
    expect(days[0]?.day).toBe(20);
    expect(days[0]?.month).toBe(11);
    expect(days[13]?.day).toBe(3);
    expect(days[13]?.month).toBe(12);
    expect(days.some((day) => day.weekend)).toBe(true);
  });

  it('counts Berlin calendar days, not raw UTC hours', () => {
    expect(berlinDayNumber('2026-11-20T08:00:00.000Z')).toBe(berlinDayNumber('2026-11-20T22:30:00.000Z'));
    expect(berlinDayNumber('2026-11-21T08:00:00.000Z') - berlinDayNumber('2026-11-20T08:00:00.000Z')).toBe(1);
  });

  it('lists review, overdue and expiring deadlines for the buyer', () => {
    const items = homeDeadlines(data, 'buyer');
    expect(items.map((item) => item.kind)).toEqual(
      expect.arrayContaining(['review', 'overdue', 'expiring']),
    );
    expect(items.some((item) => item.name.includes('RoHS refresh'))).toBe(true);
    expect(items.some((item) => item.kind === 'expiring' && item.name.includes('RoHS declaration.pdf'))).toBe(true);
    expect(items.filter((item) => item.kind === 'expiring')).toHaveLength(4);
    expect(items.every((item) => item.href.startsWith('/'))).toBe(true);
  });

  it('marks overdue and expiring items urgent, and reviews not', () => {
    const items = homeDeadlines(data, 'buyer');
    expect(items.filter((item) => item.kind === 'review').every((item) => item.urgent === false)).toBe(true);
    expect(items.filter((item) => item.kind !== 'review').every((item) => item.urgent)).toBe(true);
  });

  it('draws a bar from today through the due day', () => {
    expect(deadlineSpan(data.demoNow, '2026-11-20T08:00:00.000Z')).toEqual({ start: 1, span: 1 });
    expect(deadlineSpan(data.demoNow, '2026-11-21T08:00:00.000Z')).toEqual({ start: 1, span: 2 });
    expect(deadlineSpan(data.demoNow, '2026-11-27T08:00:00.000Z')).toEqual({ start: 1, span: 8 });
  });
});
