import { it, expect } from 'vitest';
import { createRng } from '@jackdaw/engine';

import { hearts as game, type Action, type State, playable, penalties } from './rules';
const birds = ['Wren', 'Rook', 'Robin', 'Finch', 'Heron', 'Magpie', 'Jay'];
const fresh = () =>
  game.setup({
    playerIds: birds.slice(0, 4),
    options: game.defaultOptions(4),
    rng: createRng(1),
    now: 0,
  });
const act = (s: State, id: string, a: Action) => game.applyAction(s, id, a, createRng(1), 0);
it('keeps passes private and rejects duplicates', () => {
  const s = fresh();
  const cards = s.hands.Wren!.slice(0, 3);
  expect(() => act(s, 'Wren', { type: 'pass', cards: cards.map(() => cards[0]!) })).toThrow();
  const a = act(s, 'Wren', { type: 'pass', cards });
  const b = act(s, 'Wren', { type: 'pass', cards: s.hands.Wren!.slice(3, 6) });
  expect(game.getTableView(a)).toEqual(game.getTableView(b));
  expect(game.getPlayerView(a, 'Rook')).toEqual(game.getPlayerView(b, 'Rook'));
  let next = a;
  for (const id of s.ids.slice(1))
    next = act(next, id, { type: 'pass', cards: s.hands[id]!.slice(0, 3) });
  expect(next.hands.Rook).toEqual(expect.arrayContaining(cards));
  expect(game.getPlayerView(next, next.turn).legal).toEqual(['2c']);
});
it('protects the first trick and unbroken hearts', () => {
  const s = fresh();
  s.turn = 'Rook';
  s.hands.Rook = ['Qs', '3h', '5d'];
  s.trick = [{ by: 'Wren', card: '2c' }];
  expect(playable(s, 'Rook')).toEqual(['5d']);
  s.trick = [];
  s.seen = ['2c'];
  expect(playable(s, 'Rook')).toEqual(['Qs', '5d']);
  s.broken = true;
  expect(playable(s, 'Rook')).toContain('3h');
  expect(penalties({ Wren: 26, Rook: 0 }, 'Subtract')).toEqual({ Wren: -26, Rook: 0 });
  expect(penalties({ Wren: 26, Rook: 0 }, 'Add to others')).toEqual({ Wren: 0, Rook: 26 });
});
it('hides every other hand and stock from each seat and the TV', () => {
  const s = fresh();
  for (const id of birds.slice(0, 4)) {
    const b = structuredClone(s);
    for (const p of Object.keys(b.hands)) if (p !== id) b.hands[p] = b.hands[p]!.map(() => 'Ac');

    expect(game.getTableView(s)).toEqual(game.getTableView(b));
    expect(game.getPlayerView(s, id)).toEqual(game.getPlayerView(b, id));
  }
});
for (const level of ['easy', 'normal', 'hard', 'random'] as const)
  it(
    level + ' tables finish under the action cap',
    () => {
      for (let n = 3; n <= 6; n++)
        for (let seed = 1; seed <= 3; seed++) {
          const rng = createRng(seed * 41 + n);
          const playerIds = birds.slice(0, n);
          let s = game.setup({
            playerIds,
            options: game.optionsSchema.parse({
              target: '50',
              moon: seed % 2 ? 'Subtract' : 'Add to others',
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
                ? t.turn
                  ? { type: 'play', card: rng.pick(view.legal) }
                  : { type: 'pass', cards: rng.shuffle(view.legal).slice(0, 3) }
                : game.bot!({ playerId, playerIds, tableView: t, view, level, rng, now });
            s = game.applyAction(s, playerId, game.actionSchema.parse(a), rng, now);
          }
          expect(game.getResult(s)?.standings, 'seed ' + seed + ' for ' + n).toHaveLength(n);
        }
    },
    30000,
  );

it('collects the first queen and counts only completed hands when saving', () => {
  const s = fresh();
  s.turn = 'Finch';
  s.seen = ['2c', '3c', '4c', '5c'];
  s.trick = [
    { card: 'As', by: 'Wren' },
    { card: 'Qs', by: 'Rook' },
    { card: 'Js', by: 'Robin' },
  ];
  s.hands = { Wren: [], Rook: [], Robin: [], Finch: ['6h'] };
  const t = act(s, 'Finch', { type: 'play', card: '6h' });
  expect(game.partialResult!(t)).toBeNull();
  const timer = game.nextTimer!(t)!;
  expect(game.onTimer!(t, timer.id, createRng(3), timer.at - 1)).toBe(t);
  const end = game.onTimer!(t, timer.id, createRng(3), timer.at);
  expect(end.scores.Wren).toBe(14);
  expect(game.getTableView(end).direction).toBe('right');
  expect(game.partialResult!(end)?.winners).not.toContain('Wren');
});
