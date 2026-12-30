import { describe, expect, it } from 'vitest';
import { squarify } from '@/lib/treemap';

describe('squarify', () => {
  it('gives a larger supplier a larger tile', () => {
    const rects = squarify(
      [
        { id: 'small', value: 2 },
        { id: 'large', value: 20 },
        { id: 'mid', value: 8 },
      ],
      400,
      240,
    );
    const area = Object.fromEntries(rects.map((rect) => [rect.id, rect.w * rect.h]));
    expect(area.large).toBeGreaterThan(area.mid);
    expect(area.mid).toBeGreaterThan(area.small);
  });

  it('fills the frame without overlapping tiles', () => {
    const items = Array.from({ length: 12 }, (_, index) => ({ id: `s${index}`, value: index + 1 }));
    const rects = squarify(items, 320, 180, 3);
    expect(rects).toHaveLength(12);
    const total = rects.reduce((sum, rect) => sum + rect.w * rect.h, 0);
    expect(total).toBeGreaterThan(320 * 180 * 0.7);
    for (let i = 0; i < rects.length; i += 1) {
      const a = rects[i];
      expect(a.x).toBeGreaterThanOrEqual(0);
      expect(a.y).toBeGreaterThanOrEqual(0);
      expect(a.x + a.w).toBeLessThanOrEqual(320.01);
      expect(a.y + a.h).toBeLessThanOrEqual(180.01);
      for (let j = i + 1; j < rects.length; j += 1) {
        const b = rects[j];
        const overlap = a.x < b.x + b.w - 0.01 && a.x + a.w > b.x + 0.01 && a.y < b.y + b.h - 0.01 && a.y + a.h > b.y + 0.01;
        expect(overlap).toBe(false);
      }
    }
  });

  it('returns nothing for an empty frame', () => {
    expect(squarify([{ id: 's01', value: 4 }], 0, 120)).toEqual([]);
  });
});
