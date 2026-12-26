import { describe, expect, it } from 'vitest';
import { layout } from '../../geometry';
import { coastOf, pushed, rough, type Spot2 } from './coast';

const L = layout('classic');
/** Twice the area; clockwise on the board is positive. */
const area = (loop: Spot2[]) =>
  loop.reduce((n, p, i) => {
    const q = loop[(i + 1) % loop.length]!;
    return n + p.x * q.z - q.x * p.z;
  }, 0);

describe('the coast', () => {
  it('is one loop round the classic island', () => {
    const loops = coastOf(L, () => true);
    expect(loops).toHaveLength(1);
    expect(loops[0]).toHaveLength(30);
    expect(area(loops[0]!)).toBeGreaterThan(0);
  });

  it('runs the other way round a lake', () => {
    const middle = L.tiles.findIndex((t) => t.neighbours.length === 6 && !t.x && !t.y);
    const lake = middle < 0 ? 9 : middle;
    const loops = coastOf(L, (i) => i !== lake).sort((a, b) => a.length - b.length);
    expect(loops.map((l) => l.length)).toEqual([6, 30]);
    expect(area(loops[0]!)).toBeLessThan(0);
    expect(area(loops[1]!)).toBeGreaterThan(0);
  });

  it('goes round each island by itself', () => {
    const far = L.tiles.length - 1;
    const loops = coastOf(L, (i) => i === 0 || i === far);
    expect(loops.map((l) => l.length)).toEqual([6, 6]);
  });

  it('has none where there is no land', () => {
    expect(coastOf(L, () => false)).toEqual([]);
  });

  it('is pushed out to sea by the same distance along every side', () => {
    const [loop] = coastOf(L, () => true);
    const out = pushed(loop!, 0.25);
    loop!.forEach((p, i) => {
      const q = loop![(i + 1) % loop!.length]!;
      const l = Math.hypot(q.x - p.x, q.z - p.z);
      const off = (o: Spot2) => ((q.z - p.z) * (o.x - p.x) - (q.x - p.x) * (o.z - p.z)) / l;
      expect(off(out[i]!)).toBeCloseTo(0.25);
      expect(off(out[(i + 1) % out.length]!)).toBeCloseTo(0.25);
    });
  });

  it('is cut by hand, but the same way every time', () => {
    const [loop] = coastOf(L, () => true);
    const cut = rough(loop!, 4, 0.03, 8);
    expect(cut).toHaveLength(120);
    expect(cut).toEqual(rough(loop!, 4, 0.03, 8));
    expect(cut).not.toEqual(rough(loop!, 4, 0.03, 9));
    loop!.forEach((p, i) => {
      expect(Math.abs(cut[i * 4]!.x - p.x)).toBeLessThanOrEqual(0.03);
      expect(Math.abs(cut[i * 4]!.z - p.z)).toBeLessThanOrEqual(0.03);
    });
  });
});
