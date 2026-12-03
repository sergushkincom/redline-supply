import { describe, expect, it } from 'vitest';
import {
  applyRules,
  baselineQty,
  compareTone,
  evaluateScenario,
  parseCompareParam,
  parseRule,
  rankByTotal,
  scenarioQuantity,
  scenarioRisk,
  scenarioUnitCents,
  totalCost,
  valueTone,
} from '@/lib/scenario';

describe('scenario math', () => {
  it('shows quantity times unit price', () => {
    const result = totalCost(12350, 1000);
    expect(result.cents).toBe(12_350_000);
    expect(result.formula).toBe('quantity × unit_price');
    expect(result.inputs).toEqual({ quantity: 1000, unit_price: 12350 });
  });

  it('parses the supported plain-language rules', () => {
    expect(parseRule('max 2 suppliers')).toEqual({ ok: true, rule: { kind: 'max_suppliers', count: 2 } });
    expect(parseRule('exclude rating below 3')).toEqual({ ok: true, rule: { kind: 'exclude_rating_below', rating: 3 } });
    expect(parseRule('payment terms ≥ 30 days')).toEqual({ ok: true, rule: { kind: 'min_payment_terms', days: 30 } });
    expect(parseRule('payment terms >= 45 days')).toEqual({ ok: true, rule: { kind: 'min_payment_terms', days: 45 } });
    expect(parseRule('min rating 4')).toEqual({ ok: true, rule: { kind: 'min_rating', rating: 4 } });
    expect(parseRule('give the work to my cousin').ok).toBe(false);
  });

  it('filters and keeps the cheapest suppliers when a max is set', () => {
    const suppliers = [
      { supplierId: 'a', name: 'A', rating: 2, paymentTermsDays: 14, totalCents: 300 },
      { supplierId: 'b', name: 'B', rating: 5, paymentTermsDays: 45, totalCents: 100 },
      { supplierId: 'c', name: 'C', rating: 4, paymentTermsDays: 30, totalCents: 200 },
    ];
    const result = applyRules(suppliers, [
      { kind: 'exclude_rating_below', rating: 3 },
      { kind: 'min_payment_terms', days: 30 },
      { kind: 'max_suppliers', count: 1 },
    ]);
    expect(result.suppliers.map((item) => item.supplierId)).toEqual(['b']);
    expect(result.notes).toHaveLength(3);
  });

  it('ranks by total, then name', () => {
    const ranked = rankByTotal([
      { id: 'c', name: 'Cee', totalCents: 50 },
      { id: 'a', name: 'Aye', totalCents: 10 },
      { id: 'b', name: 'Bee', totalCents: 50 },
    ]);
    expect(ranked.map((item) => item.id)).toEqual(['a', 'b', 'c']);
    expect(ranked[0]?.totalCents).toBe(10);
  });
});

describe('quantity compare', () => {
  const supplier = {
    id: 'contact',
    supplierId: 's',
    name: 'Example Metals',
    rating: 5,
    paymentTermsDays: 30,
    riskScore: 40,
    lines: [{ articleId: 'x2', partNo: 'P-2', name: 'Bracket', quotedCents: 10_000 }],
  };

  it('keeps the quoted price at annual volume', () => {
    expect(baselineQty('x2')).toBe(1000);
    expect(scenarioQuantity(1000, 'base')).toBe(1000);
    expect(scenarioQuantity(1000, 'pilot')).toBe(400);
    expect(scenarioQuantity(1000, 'volume')).toBe(2500);
    expect(scenarioQuantity(1000, 'draft', 42)).toBe(42);
    expect(scenarioQuantity(1000, 'draft')).toBe(1000);
    expect(scenarioQuantity(1000, 'draft', 0)).toBe(1);
    expect(scenarioUnitCents(12_345, 1000, 1000, 5)).toBe(12_345);

    const annual = evaluateScenario(supplier, 'base');
    expect(annual.quantity).toBe(1000);
    expect(annual.unitCents).toBe(10_000);
    expect(annual.totalCents).toBe(10_000_000);
    expect(annual.leadDays).toBe(12);
    expect(annual.risk).toBe(40);
  });

  it('moves price, lead time and risk with the quantity', () => {
    const pilot = evaluateScenario(supplier, 'pilot');
    const volume = evaluateScenario(supplier, 'volume');
    expect(pilot).toMatchObject({ quantity: 400, unitCents: 10_540, totalCents: 4_216_000, leadDays: 7, risk: 36 });
    expect(volume).toMatchObject({ quantity: 2500, unitCents: 8650, totalCents: 21_625_000, leadDays: 24, risk: 49 });
    expect(compareTone(pilot.unitCents ?? 0, volume.unitCents ?? 0, 'unitPrice')).toBe('ready');
    expect(compareTone(pilot.totalCents ?? 0, volume.totalCents ?? 0, 'totalCost')).toBe('bad');
    expect(compareTone(pilot.leadDays ?? 0, volume.leadDays ?? 0, 'leadTime')).toBe('bad');
    expect(compareTone(pilot.quantity, volume.quantity, 'quantity')).toBe('neutral');
    expect(valueTone(volume.unitCents ?? 0, pilot.unitCents ?? 0, 'unitPrice')).toBe('ready');
    expect(valueTone(pilot.unitCents ?? 0, volume.unitCents ?? 0, 'unitPrice')).toBe('bad');
    expect(scenarioRisk(96, 2500, 1000)).toBe(99);
    expect(scenarioRisk(1, 400, 1000)).toBe(1);
  });

  it('blends the unit price across lines', () => {
    const row = evaluateScenario(
      {
        ...supplier,
        lines: [
          { articleId: 'x2', partNo: 'P-2', name: 'Bracket', quotedCents: 10_000 },
          { articleId: 'x1', partNo: 'P-1', name: 'Clip', quotedCents: 2000 },
        ],
      },
      'base',
    );
    expect(row.quantity).toBe(1500);
    expect(row.totalCents).toBe(11_000_000);
    expect(row.unitCents).toBe(7333);
    expect(row.leadDays).toBe(12);
  });

  it('reads the compare param', () => {
    expect(parseCompareParam(undefined)).toEqual({ open: false, left: 'base', right: 'volume' });
    expect(parseCompareParam('')).toEqual({ open: false, left: 'base', right: 'volume' });
    expect(parseCompareParam('pilot,volume')).toEqual({ open: true, left: 'pilot', right: 'volume' });
    expect(parseCompareParam('volume')).toEqual({ open: true, left: 'volume', right: 'base' });
    expect(parseCompareParam('1')).toEqual({ open: true, left: 'base', right: 'volume' });
    expect(parseCompareParam('pilot,pilot')).toEqual({ open: true, left: 'pilot', right: 'pilot' });
    expect(parseCompareParam('nope,pilot')).toEqual({ open: true, left: 'base', right: 'pilot' });
  });
});
