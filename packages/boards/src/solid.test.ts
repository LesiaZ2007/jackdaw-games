import { describe, expect, it } from 'vitest';
import { lathe, rounded, slab, type Shape } from './ui/solid/shapes';

/** Every triangle's own direction must agree with the way its corners say they face. */
function insideOut(s: Shape, middle: [number, number, number]) {
  let wrong = 0;
  for (let i = 0; i < s.length; i += 18) {
    const at = [0, 1, 2].map((k) => s[i + k]! + s[i + 6 + k]! + s[i + 12 + k]!),
      n = [3, 4, 5].map((k) => s[i + k]! + s[i + 6 + k]! + s[i + 12 + k]!);
    if (n.reduce((t, v, k) => t + v * (at[k]! / 3 - middle[k]!), 0) < 0) wrong++;
  }
  return wrong;
}
describe('shapes made in code', () => {
  it('face outward', () => {
    const disc = lathe([
      [0, -0.1],
      [0.3, -0.1],
      [0.4, 0],
      [0.3, 0.1],
      [0, 0.1],
    ]);
    expect(insideOut(disc, [0, 0, 0])).toBe(0);
    expect(insideOut(slab(rounded(4, 3, 0.2), -0.5, 0), [0, -0.25, 0])).toBe(0);
  });
  it('have corners that all point somewhere, one unit long', () => {
    const s = lathe([
      [0, 0],
      [0.4, 0.2],
      [0, 0.4],
    ]);
    for (let i = 3; i < s.length; i += 6)
      expect(Math.hypot(s[i]!, s[i + 1]!, s[i + 2]!)).toBeCloseTo(1, 4);
  });
});
