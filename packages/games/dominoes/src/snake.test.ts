import { createRng } from '@jackdaw/engine';
import { describe, expect, it } from 'vitest';
import { fits, lay, SET, type Laid } from './tiles';
import { snake } from './ui/snake';

/** Where each half of a drawn tile sits. */
function halves(line: Laid[], cols: number) {
  return snake(line, cols).spots.map((s, i) => {
    const t = line[i]!;
    // Unturned, `a` is on top; -90 puts it on the left and 90 on the right.
    const [ux, uy] = s.turn === 0 ? [0, -0.5] : s.turn === -90 ? [-0.5, 0] : [0.5, 0];
    return { ...s, t, a: [s.x + ux, s.y + uy], b: [s.x - ux, s.y - uy] };
  });
}

describe('the line on the felt', () => {
  it.each([12, 14, 22])('never overlaps, and matching halves touch (%i wide)', (cols) => {
    for (let seed = 1; seed < 80; seed++) {
      const rng = createRng(seed);
      let line: Laid[] = [];
      let rest = rng.shuffle([...SET]);
      for (;;) {
        const t = rest.find((x) => fits(line, x).length);
        if (!t) break;
        const before = snake(line, cols).spots;
        const end = rng.pick(fits(line, t));
        const next = lay(line, t, end, 'a');
        const after = snake(next, cols).spots;
        if (line.length)
          expect(end === 'left' ? after.slice(1) : after.slice(0, -1)).toEqual(before);
        line = next;
        rest = rest.filter((x) => x !== t);
      }
      const all = halves(line, cols);
      const size = (s: { turn: number }) => (s.turn ? [2, 1] : [1, 2]);
      for (let i = 0; i < all.length; i++)
        for (let j = 0; j < i; j++) {
          const p = all[i]!,
            q = all[j]!;
          const gapX = Math.abs(p.x - q.x) - (size(p)[0]! + size(q)[0]!) / 2;
          const gapY = Math.abs(p.y - q.y) - (size(p)[1]! + size(q)[1]!) / 2;
          expect(Math.max(gapX, gapY)).toBeGreaterThan(-1e-9);
        }
      for (let i = 1; i < all.length; i++) {
        const [p, q] = [all[i - 1]!, all[i]!];
        const cross = (d: typeof p) => d.t.a === d.t.b && d.turn === 0;
        const reach = Math.hypot(p.b[0]! - q.a[0]!, p.b[1]! - q.a[1]!);
        if (!cross(p) && !cross(q)) expect(reach).toBeCloseTo(1);
        else expect(reach).toBeLessThan(1.6);
      }
    }
  });
});
