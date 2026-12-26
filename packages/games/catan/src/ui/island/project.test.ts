import { describe, expect, it } from 'vitest';
import { layout } from '../../geometry';
import { TILE, inside, project, ring, viewOf } from './project';

const L = layout('classic');

describe.each([
  ['laptop', true],
  ['phone', false],
])('the tilted view (%s)', (_, wide) => {
  const v = viewOf(L.bounds, wide);

  it('draws nearer things larger and lower, and higher things further up', () => {
    const far = project(v, 0, L.bounds[1]);
    const near = project(v, 0, L.bounds[3]);
    expect(near.k).toBeGreaterThan(far.k);
    expect(near.y).toBeGreaterThan(far.y);
    expect(project(v, 0, v.aim, TILE).y).toBeLessThan(project(v, 0, v.aim).y);
  });

  it('is even on both sides of the middle, and life size where the eye rests', () => {
    expect(project(v, 2, 1).x).toBeCloseTo(-project(v, -2, 1).x);
    expect(project(v, 1, v.aim)).toEqual({ x: 1, y: 0, k: 1 });
  });

  it('keeps every tile the right way up and apart from the rest', () => {
    const faces = L.tiles.map((t) =>
      t.corners.map((c) => project(v, L.corners[c]!.x, L.corners[c]!.y, TILE)),
    );
    L.tiles.forEach((t, i) => {
      const middle = project(v, t.x, t.y, TILE);
      expect(faces.flatMap((f, n) => (inside(middle, f) ? [n] : []))).toEqual([i]);
    });
  });
});

describe('outlines', () => {
  it('closes a path, and draws nothing for no points', () => {
    expect(
      ring([
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 1, y: 1 },
      ]),
    ).toBe('M0.000 0.000L1.000 0.000L1.000 1.000Z');
    expect(ring([])).toBe('');
  });
});
