import { expect, it } from 'vitest';
import { HOLES } from './courses';
import { sight } from './ui/sight';
it('shows the first rail contact and a short reflected bank', () => {
  const h = HOLES[0]!;
  const { to, bank } = sight(h, { x: 300, y: 240 }, 0, 0);
  expect(to).toEqual({ x: 514, y: 240 });
  expect(bank).toEqual({ x: 376, y: 240 });
});
it('ends the guide at water, a pipe or the cup', () => {
  const lawn = HOLES[0]!,
    pier = HOLES[7]!,
    pipe = HOLES[9]!;
  for (const [h, y] of [
    [lawn, 188],
    [pier, 657],
    [pipe, pipe.pipe!.entry.y + 36],
  ] as const) {
    const from = h === pipe ? { x: pipe.pipe!.entry.x, y: 800 } : h.tee;
    const guide = sight(h, from, 2700, 0);
    expect(guide.bank).toBeNull();
    expect(guide.to.y).toBeCloseTo(y);
  }
});
it('shows a gate where it stands at the current tick', () => {
  const h = HOLES[4]!;
  const from = { x: 210, y: 700 };
  expect(sight(h, from, 2700, 0).to.y).toBeCloseTo(603);
  expect(sight(h, from, 2700, 180).to.y).toBeLessThan(579);
});
