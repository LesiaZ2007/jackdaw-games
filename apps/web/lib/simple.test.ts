import { expect, test } from 'vitest';
import { paceKeeper } from './simple';

/** Runs frames `gap` ms apart for `ms`, from `t`. Returns the time it ends and whether it asked. */
function run(p: ReturnType<typeof paceKeeper>, t: number, ms: number, gap: number) {
  let slow = false;
  const end = t + ms;
  for (; t < end; t += gap) slow = p.frame(t) || slow;
  return { t, slow };
}

test('a smooth game never asks, not even with a freeze now and then', () => {
  const p = paceKeeper(0);
  let t = 0;
  for (let i = 0; i < 6; i++) {
    const r = run(p, t, 9000, 17);
    expect(r.slow).toBe(false);
    t = r.t + 700;
  }
});

test('a game that keeps stuttering asks', () => {
  const p = paceKeeper(0);
  expect(run(p, 0, 9000, 90).slow).toBe(false);
  expect(run(p, 9000, 5000, 90).slow).toBe(true);
});

test('slow seconds while it loads, or before a rest, do not count', () => {
  const p = paceKeeper(0);
  const { t, slow } = run(p, 0, 4900, 200);
  expect(slow).toBe(false);
  run(p, t, 4000, 90);
  p.rest(t + 4000);
  expect(run(p, t + 4000, 8000, 90).slow).toBe(false);
});

test('a computer that slept is not slow', () => {
  const p = paceKeeper(0);
  let { t } = run(p, 0, 8000, 17);
  for (let i = 0; i < 8; i++) {
    t += 60_000;
    const r = run(p, t, 7000, 17);
    expect(r.slow).toBe(false);
    t = r.t;
  }
});
