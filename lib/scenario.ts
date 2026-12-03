export interface CostResult {
  cents: number;
  formula: 'quantity × unit_price';
  inputs: { quantity: number; unit_price: number };
}

export function totalCost(unitPriceCents: number, quantity: number): CostResult {
  return {
    cents: unitPriceCents * quantity,
    formula: 'quantity × unit_price',
    inputs: { quantity, unit_price: unitPriceCents },
  };
}

export type Rule =
  | { kind: 'max_suppliers'; count: number }
  | { kind: 'exclude_rating_below'; rating: number }
  | { kind: 'min_payment_terms'; days: number }
  | { kind: 'min_rating'; rating: number };

export function parseRule(text: string): { ok: true; rule: Rule } | { ok: false; error: string } {
  const input = text.trim();
  let match = input.match(/^max\s+(\d+)\s+suppliers?$/i);
  if (match) return { ok: true, rule: { kind: 'max_suppliers', count: Number(match[1]) } };
  match = input.match(/^exclude\s+rating\s+below\s+(\d+)$/i);
  if (match) return { ok: true, rule: { kind: 'exclude_rating_below', rating: Number(match[1]) } };
  match = input.match(/^payment\s+terms\s*(?:>=|≥)\s*(\d+)\s*days$/i);
  if (match) return { ok: true, rule: { kind: 'min_payment_terms', days: Number(match[1]) } };
  match = input.match(/^min(?:imum)?\s+rating\s+(\d+)$/i);
  if (match) return { ok: true, rule: { kind: 'min_rating', rating: Number(match[1]) } };
  return { ok: false, error: 'unsupported' };
}

export interface ScenarioSupplier {
  supplierId: string;
  name: string;
  rating: number;
  paymentTermsDays: number;
  totalCents: number;
}

export function ruleNote(rule: Rule): string {
  if (rule.kind === 'max_suppliers') return `max ${rule.count} suppliers`;
  if (rule.kind === 'exclude_rating_below') return `exclude rating below ${rule.rating}`;
  if (rule.kind === 'min_payment_terms') return `payment terms ≥ ${rule.days} days`;
  return `min rating ${rule.rating}`;
}

export function applyRules(
  suppliers: ScenarioSupplier[],
  rules: Rule[],
): { suppliers: ScenarioSupplier[]; notes: string[] } {
  let next = [...suppliers];
  const notes: string[] = [];
  for (const rule of rules) {
    if (rule.kind === 'exclude_rating_below') {
      next = next.filter((supplier) => supplier.rating >= rule.rating);
    } else if (rule.kind === 'min_rating') {
      next = next.filter((supplier) => supplier.rating >= rule.rating);
    } else if (rule.kind === 'min_payment_terms') {
      next = next.filter((supplier) => supplier.paymentTermsDays >= rule.days);
    } else if (rule.kind === 'max_suppliers') {
      next = [...next].sort((a, b) => a.totalCents - b.totalCents || a.name.localeCompare(b.name)).slice(0, rule.count);
    }
    notes.push(ruleNote(rule));
  }
  return { suppliers: next, notes };
}

export function rankByTotal<T extends { id: string; name: string; totalCents: number }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => a.totalCents - b.totalCents || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}

export function lowestIds(values: { id: string; amount: number | null }[]): Set<string> {
  const known = values.filter((item): item is { id: string; amount: number } => item.amount !== null);
  if (known.length === 0) return new Set();
  const min = Math.min(...known.map((item) => item.amount));
  return new Set(known.filter((item) => item.amount === min).map((item) => item.id));
}

// Quantity scenarios are plans, not saved fields.
// Ratio 1 (annual volume) keeps the quoted unit price and the supplier risk score.
// A higher rating discounts a larger quantity more, and starts from a shorter lead time.
// Lead time and the risk figure are estimates for the plan. They are not written on the supplier.
export const QUANTITY_SCENARIO_IDS = ['base', 'pilot', 'volume', 'draft'] as const;
export type QuantityScenarioId = (typeof QUANTITY_SCENARIO_IDS)[number];

const SCENARIO_FACTOR: Record<Exclude<QuantityScenarioId, 'draft'>, number> = {
  base: 1,
  pilot: 0.4,
  volume: 2.5,
};

export function isQuantityScenario(value: string): value is QuantityScenarioId {
  return (QUANTITY_SCENARIO_IDS as readonly string[]).includes(value);
}

export function baselineQty(articleId: string): number {
  const number = Number(articleId.replace(/\D/g, '')) || 1;
  return [100, 500, 1000, 2000, 10000][number % 5] ?? 1000;
}

export function scenarioQuantity(baseline: number, scenario: QuantityScenarioId, draftQty?: number): number {
  if (scenario === 'draft') return Math.max(1, Math.round(draftQty ?? baseline));
  return Math.max(1, Math.round(baseline * SCENARIO_FACTOR[scenario]));
}

export function quantityRatio(quantity: number, baseline: number): number {
  return quantity / Math.max(1, baseline);
}

export function volumePriceFactor(ratio: number, rating: number): number {
  const slope = 0.03 + rating * 0.012;
  const factor = 1 - (ratio - 1) * slope;
  return Math.min(1.18, Math.max(0.72, factor));
}

export function scenarioUnitCents(quotedCents: number, quantity: number, baseline: number, rating: number): number {
  return Math.round(quotedCents * volumePriceFactor(quantityRatio(quantity, baseline), rating));
}

export function scenarioLeadDays(paymentTermsDays: number, rating: number, quantity: number, baseline: number): number {
  const ratio = quantityRatio(quantity, baseline);
  const base = 14 + Math.round(paymentTermsDays / 10) - rating;
  const extra = Math.round((ratio - 1) * 8);
  return Math.max(5, base + extra);
}

export function scenarioRisk(riskScore: number, quantity: number, baseline: number): number {
  const ratio = quantityRatio(quantity, baseline);
  return Math.min(99, Math.max(1, Math.round(riskScore * (0.85 + 0.15 * ratio))));
}

export function parseCompareParam(param: string | undefined | null): {
  open: boolean;
  left: QuantityScenarioId;
  right: QuantityScenarioId;
} {
  const text = param?.trim() ?? '';
  if (!text) return { open: false, left: 'base', right: 'volume' };
  const [rawLeft, rawRight] = text.split(',');
  const left = rawLeft && isQuantityScenario(rawLeft) ? rawLeft : 'base';
  let right: QuantityScenarioId = rawRight && isQuantityScenario(rawRight) ? rawRight : 'volume';
  if (rawRight === undefined && left === right) right = left === 'base' ? 'volume' : 'base';
  return { open: true, left, right };
}

export type CompareMetric = 'quantity' | 'unitPrice' | 'totalCost' | 'leadTime' | 'risk';
export type CompareTone = 'ready' | 'bad' | 'neutral';

export function compareTone(left: number, right: number, metric: CompareMetric): CompareTone {
  if (left === right || metric === 'quantity') return 'neutral';
  return right < left ? 'ready' : 'bad';
}

export function valueTone(value: number, other: number, metric: CompareMetric): CompareTone {
  if (value === other || metric === 'quantity') return 'neutral';
  return value < other ? 'ready' : 'bad';
}

export interface CompareLineInput {
  articleId: string;
  partNo: string;
  name: string;
  quotedCents: number | null;
}

export interface CompareSupplierInput {
  id: string;
  supplierId: string;
  name: string;
  rating: number;
  paymentTermsDays: number;
  riskScore: number;
  lines: CompareLineInput[];
}

export interface CompareLine {
  articleId: string;
  partNo: string;
  name: string;
  baseline: number;
  quantity: number;
  quotedCents: number | null;
  unitCents: number | null;
  totalCents: number | null;
  leadDays: number | null;
}

export interface CompareSnapshot {
  id: string;
  supplierId: string;
  name: string;
  rating: number;
  paymentTermsDays: number;
  riskScore: number;
  quantity: number;
  unitCents: number | null;
  totalCents: number | null;
  leadDays: number | null;
  risk: number;
  lines: CompareLine[];
}

export function evaluateScenario(
  supplier: CompareSupplierInput,
  scenario: QuantityScenarioId,
  draft: Record<string, number> = {},
): CompareSnapshot {
  const lines: CompareLine[] = supplier.lines.map((line) => {
    const baseline = baselineQty(line.articleId);
    const quantity = scenarioQuantity(baseline, scenario, draft[line.articleId]);
    if (line.quotedCents === null) {
      return {
        articleId: line.articleId,
        partNo: line.partNo,
        name: line.name,
        baseline,
        quantity,
        quotedCents: null,
        unitCents: null,
        totalCents: null,
        leadDays: null,
      };
    }
    const unitCents = scenarioUnitCents(line.quotedCents, quantity, baseline, supplier.rating);
    return {
      articleId: line.articleId,
      partNo: line.partNo,
      name: line.name,
      baseline,
      quantity,
      quotedCents: line.quotedCents,
      unitCents,
      totalCents: totalCost(unitCents, quantity).cents,
      leadDays: scenarioLeadDays(supplier.paymentTermsDays, supplier.rating, quantity, baseline),
    };
  });
  const priced = lines.filter(
    (line): line is CompareLine & { unitCents: number; totalCents: number; leadDays: number } =>
      line.unitCents !== null && line.totalCents !== null && line.leadDays !== null,
  );
  const quantity = lines.reduce((sum, line) => sum + line.quantity, 0);
  const pricedQty = priced.reduce((sum, line) => sum + line.quantity, 0);
  const pricedBaseline = priced.reduce((sum, line) => sum + line.baseline, 0);
  const total = priced.length > 0 ? priced.reduce((sum, line) => sum + line.totalCents, 0) : null;
  const leads = priced.map((line) => line.leadDays);
  return {
    id: supplier.id,
    supplierId: supplier.supplierId,
    name: supplier.name,
    rating: supplier.rating,
    paymentTermsDays: supplier.paymentTermsDays,
    riskScore: supplier.riskScore,
    quantity,
    unitCents: pricedQty > 0 && total !== null ? Math.round(total / pricedQty) : null,
    totalCents: total,
    leadDays: leads.length > 0 ? Math.max(...leads) : null,
    risk:
      pricedBaseline > 0
        ? scenarioRisk(supplier.riskScore, pricedQty, pricedBaseline)
        : Math.min(99, Math.max(1, Math.round(supplier.riskScore))),
    lines,
  };
}
