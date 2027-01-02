import { describe, expect, it } from 'vitest';
import { sparklinePath } from '@/lib/sparkline';

const box = { left: 2, right: 74, top: 4, bottom: 26 };
/** Every y in the path, control points included: the numbers come in x,y pairs. */
const ys = (path: string) => path.match(/-?[\d.]+/g)!.map(Number).filter((_, index) => index % 2 === 1);

describe('sparklinePath', () => {
  it('starts and ends at the edges of the box', () => {
    const path = sparklinePath([10, 20, 15], box);
    expect(path.startsWith('M2,')).toBe(true);
    expect(path).toMatch(/74,[\d.]+$/);
  });

  it('keeps the scale at zero, so a small change looks small', () => {
    const [first, last] = [ys(sparklinePath([100, 98], box))[0], ys(sparklinePath([100, 98], box)).at(-1)!];
    expect(first).toBe(4);
    expect(last - first).toBeCloseTo(0.44, 2);
  });

  it('never draws above the highest or below the lowest value', () => {
    const all = ys(sparklinePath([40, 90, 20, 85, 30, 30, 70], box));
    // The values themselves are the first y and then every third one.
    const values = all.filter((_, index) => index % 3 === 0);
    expect(Math.min(...all)).toBe(Math.min(...values));
    expect(Math.max(...all)).toBe(Math.max(...values));
  });

  it('draws nothing it was not given', () => {
    expect(sparklinePath([], box)).toBe('');
    expect(sparklinePath([5], box)).toMatch(/^M2,[\d.]+$/);
    expect(sparklinePath([0, 0, 0], box)).not.toContain('NaN');
  });
});
