import { it, expect } from 'vitest';
import { createRng } from '@jackdaw/engine';

import { eights as game, type Action, type State } from './rules';
const birds = ['Wren', 'Rook', 'Robin', 'Finch', 'Heron', 'Magpie', 'Jay'];
const fresh = () =>
  game.setup({
    playerIds: birds.slice(0, 4),
    options: game.defaultOptions(4),
    rng: createRng(1),
    now: 0,
  });
const act = (s: State, id: string, a: Action) => game.applyAction(s, id, a, createRng(1), 0);
it('requires a call and obeys it', () => {
  const s = fresh();
  s.hands.Wren = ['8d', '3s'];
  s.hands.Rook = ['Kh', '6c'];
  expect(() => act(s, 'Wren', { type: 'play', card: '8d' })).toThrow();
  const t = act(s, 'Wren', { type: 'play', card: '8d', call: 'h' });
  expect(game.getPlayerView(t, 'Rook').legal).toEqual(['Kh']);
  expect(() => act(t, 'Rook', { type: 'draw' })).toThrow();
});
it('stacks only twos and makes the next player pay', () => {
  const s = fresh();
  s.options.twos = true;
  s.called = 'h';
  s.hands.Wren = ['2h', '4s'];
  s.hands.Rook = ['2s', '6c'];
  s.hands.Robin = ['7s'];
  const t = act(act(s, 'Wren', { type: 'play', card: '2h' }), 'Rook', { type: 'play', card: '2s' });
  expect(t.debt).toBe(4);
  expect(act(t, 'Robin', { type: 'draw' }).hands.Robin).toHaveLength(5);
});
it('skips, reverses and recycles without losing the top', () => {
  const s = fresh();
  Object.assign(s.options, { queens: true, aces: true });
  s.pile = ['5s', '3h'];
  s.called = 'h';
  s.stock = [];
  s.hands.Wren = ['Ah', 'Qh'];
  expect(act(s, 'Wren', { type: 'play', card: 'Ah' }).turn).toBe('Finch');
  expect(act(s, 'Wren', { type: 'play', card: 'Qh' }).turn).toBe('Robin');
  s.hands.Wren = ['4c'];
  const t = act(s, 'Wren', { type: 'draw' });
  expect(t.pile).toEqual(['3h']);
  expect(t.hands.Wren).toContain('5s');
});
it('hides every other hand and stock from each seat and the TV', () => {
  const s = fresh();
  for (const id of birds.slice(0, 4)) {
    const b = structuredClone(s);
    for (const p of Object.keys(b.hands)) if (p !== id) b.hands[p] = b.hands[p]!.map(() => 'Ac');
    b.stock.reverse();
    expect(game.getTableView(s)).toEqual(game.getTableView(b));
    expect(game.getPlayerView(s, id)).toEqual(game.getPlayerView(b, id));
  }
});
for (const level of ['easy', 'normal', 'hard', 'random'] as const)
  it(
    level + ' tables finish under the action cap',
    () => {
      for (let n = 2; n <= 7; n++)
        for (let seed = 1; seed <= 3; seed++) {
          const rng = createRng(seed * 41 + n);
          const playerIds = birds.slice(0, n);
          let s = game.setup({
            playerIds,
            options: game.optionsSchema.parse({
              draw: seed % 2 ? 'Until playable' : 'One',
              twos: true,
              queens: true,
              aces: true,
              match: '100 points',
            }),
            rng,
            now: 0,
          });
          let now = 0;
          for (let i = 0; i < 3500 && !game.getResult(s); i++) {
            const timer = game.nextTimer!(s);
            if (timer) {
              now = timer.at;
              s = game.onTimer!(s, timer.id, rng, now);
              continue;
            }
            const t = game.getTableView(s);
            const playerId = rng.pick(game.waitingOn!(s));
            const view = game.getPlayerView(s, playerId);
            const a: Action | null =
              level === 'random'
                ? view.draw
                  ? { type: 'draw' }
                  : (() => {
                      const card = rng.pick(view.legal);
                      return {
                        type: 'play' as const,
                        card,
                        call: card[0] === '8' ? rng.pick(['h', 's', 'c', 'd'] as const) : undefined,
                      };
                    })()
                : game.bot!({ playerId, playerIds, tableView: t, view, level, rng, now });
            s = game.applyAction(s, playerId, game.actionSchema.parse(a), rng, now);
          }
          expect(game.getResult(s)?.standings, 'seed ' + seed + ' for ' + n).toHaveLength(n);
        }
    },
    30000,
  );

it('scores the losing hands before a single-hand result and can save it early', () => {
  const s = fresh();
  expect(game.partialResult!(s)).toBeNull();
  s.hands = { Wren: ['8s'], Rook: ['Ah', '8h'], Robin: ['Qh'], Finch: ['Ts'] };
  const end = act(s, 'Wren', { type: 'play', card: '8s', call: 'c' });
  expect(end.scores.Wren).toBe(71);
  expect(game.partialResult!(end)?.winners).toEqual(['Wren']);
  expect(game.getResult(end)).toBeNull();
  const timer = game.nextTimer!(end)!;
  expect(game.getResult(game.onTimer!(end, timer.id, createRng(2), timer.at))?.winners).toEqual([
    'Wren',
  ]);
});
it('draws through misses and stops at the first playable card', () => {
  const s = fresh();
  s.options.draw = 'Until playable';
  s.hands.Wren = ['3c'];
  s.called = 'd';
  s.pile = ['4d'];
  s.stock = ['Ad', '9d', '6h'];
  const t = act(s, 'Wren', { type: 'draw' });
  expect(t.stock).toEqual(['Ad']);
  expect(game.getPlayerView(t, 'Wren').legal).toEqual(['9d']);
});
it('gives an ace another go when only two play', () => {
  const s = game.setup({
    playerIds: ['Wren', 'Rook'],
    options: { ...game.defaultOptions(2), aces: true },
    rng: createRng(1),
    now: 0,
  });
  s.called = 'h';
  s.hands.Wren = ['Ah', '4c'];
  expect(act(s, 'Wren', { type: 'play', card: 'Ah' }).turn).toBe('Wren');
});
it('counts a debt nobody can draw toward a stranded table', () => {
  const s = fresh();
  Object.assign(s, { stock: [], pile: ['2h'], called: 'h', debt: 2, stuck: 1 });
  s.hands.Wren = ['4s'];
  const t = act(s, 'Wren', { type: 'draw' });
  expect([t.debt, t.stuck]).toEqual([0, 2]);
});
