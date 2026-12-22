import { it, expect } from 'vitest';
import { choose } from './bot';
import { createRng } from '@jackdaw/engine';
import { exercise } from '@jackdaw/boards/testing';
import { go } from './rules';
import { bans, key, place, score, tally } from './board';
const { act, start } = exercise(go, (p, rng) => {
  if (p.passes === 2) return { type: 'agree' };
  const to = rng
    .shuffle(p.cells.map((_, i) => i))
    .find((i) => !p.banned.includes(i) && place(p.cells, i, p.turn, p.n));
  return to === undefined || p.moves > 100 || rng.next() < 0.08
    ? { type: 'pass' }
    : { type: 'move', to };
});
it('captures, forbids suicide and prevents repeating even a distant position', () => {
  const s = start(),
    p = s.p;
  for (const i of [1, 9, 19]) p.cells[i] = 1;
  for (const i of [10, 2, 12, 20]) p.cells[i] = -1;
  const old = key(p);
  const q = act({ ...s, keys: [old] }, { type: 'move', to: 11 });
  expect(q.p.captures).toEqual([1, 0]);
  expect(bans(q.p, [old, key(start().p)])).toContain(10);
  expect(() => act(q, { type: 'move', to: 10 })).toThrow();
  expect(
    place(
      p.cells.map((v, i) => (i === 2 ? 0 : v)),
      0,
      -1,
      9,
    ),
  ).toBeNull();
});
it('requires fresh agreement after any edit and counts dead prisoners', () => {
  let s = act(start(), { type: 'move', to: 10 });
  s = act(act(s, { type: 'pass' }), { type: 'pass' });
  s = act(s, { type: 'agree' });
  s = act(s, { type: 'move', to: 10 });
  expect(s.p.agreed).toBe(false);
  expect(score({ ...s.p, territory: true })).toEqual([0, 8.5]);
  expect(act(s, { type: 'resume' }).p.passes).toBe(0);
  expect(act(act(s, { type: 'agree' }), { type: 'agree' }).rounds[0]?.winner).toBe(-1);
});
it('places distinct handicap stones and gives White the turn', () => {
  for (const size of ['9', '13', '19'] as const) {
    const s = start({ ...go.defaultOptions(2), size, handicap: '9' });
    expect(s.p.cells.filter(Boolean)).toHaveLength(9);
    expect(s.p.turn).toBe(-1);
  }
});

it('counts mixed boundaries as neutral and komi only once', () => {
  const p = start().p;
  p.cells[1] = p.cells[9] = 1;
  p.cells[79] = p.cells[71] = -1;
  expect(score(p)).toEqual([3, 10.5]);
  const { owners } = tally(p);
  expect([owners[0], owners[40], owners[80]]).toEqual([1, 0, -1]);
  expect(score({ ...p, territory: true, captures: [2, 3] })).toEqual([3, 11.5]);
});

it('bots finish a game among themselves without filling their own ground', () => {
  const rng = createRng(5);
  for (const level of ['easy', 'normal', 'hard'] as const) {
    let s = start(),
      n = 0;
    while (!s.rounds.length && n++ < 400) {
      const id = go.waitingOn!(s)[0]!;
      const a = go.bot!({ playerId: id, view: go.getPlayerView(s, id), rng, level } as never)!;
      s = act(s, a as never, id);
    }
    expect(s.rounds, level).toHaveLength(1);
    expect(s.p.moves, level).toBeLessThan(140);
    expect(s.p.cells.filter((v) => !v).length, level).toBeGreaterThan(4);
  }
});

it('a bot disputes marking a healthy group dead', () => {
  const p = start().p;
  p.cells[40] = 1;
  expect(choose({ ...p, passes: 2, dead: [40] }, 'hard', createRng(1))).toEqual({
    type: 'move',
    to: 40,
  });
});
