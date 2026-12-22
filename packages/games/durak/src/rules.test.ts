import { it, expect } from 'vitest';
import { createRng } from '@jackdaw/engine';
import { sort, suit } from '@jackdaw/cards';
import { durak as game, type Action, type State } from './rules';
const birds = ['Wren', 'Rook', 'Robin', 'Finch', 'Heron', 'Magpie', 'Jay'];
const fresh = () =>
  game.setup({
    playerIds: birds.slice(0, 4),
    options: game.defaultOptions(4),
    rng: createRng(1),
    now: 0,
  });
const act = (s: State, id: string, a: Action) => game.applyAction(s, id, a, createRng(1), 0);
it('leaves trump underneath and opens with the lowest held trump', () => {
  const s = fresh();
  expect(s.stock.at(-1)).toEqual(s.board.trump);
  const low = sort(
    Object.values(s.hands)
      .flat()
      .filter((c) => suit(c) === suit(s.board.trump)),
  )[0]!;
  expect(s.hands[s.board.attacker]).toContain(low);
});
it('serializes competing throws and refuses a stale pass', () => {
  const s = fresh();
  Object.assign(s.board, { attacker: 'Wren', defender: 'Rook', limit: 2 });
  s.hands = { Wren: ['6h', '6d'], Rook: ['7h', 'Ks'], Robin: ['6s'], Finch: ['6c'] };
  const a = act(s, 'Wren', { type: 'play', revision: 0, card: '6h' });
  const b = act(a, 'Rook', { type: 'take', revision: 1 });
  const c = act(b, 'Robin', { type: 'play', revision: 2, card: '6s' });
  expect(c.hands.Rook).toContain('6s');
  expect(() => act(c, 'Finch', { type: 'play', revision: 2, card: '6c' })).toThrow();
  expect(() => act(c, 'Wren', { type: 'pass', revision: 2 })).toThrow();
  expect(b.board.pairs).toHaveLength(1);
});
it('transfers only to a seat with room', () => {
  const s = fresh();
  Object.assign(s.board, { attacker: 'Wren', defender: 'Rook' });
  s.board.options.transfer = true;
  s.hands.Wren = ['6h'];
  s.hands.Rook = ['6s', '7h'];
  s.hands.Robin = ['9h'];
  const b = act(s, 'Wren', { type: 'play', revision: 0, card: '6h' });
  const move: Action = { type: 'transfer', revision: 1, card: '6s' };
  expect(() => act(b, 'Rook', move)).toThrow();
  b.hands.Robin!.push('9s');
  expect(act(b, 'Rook', move).board.defender).toBe('Robin');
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
      for (let n = 2; n <= 6; n++)
        for (let seed = 1; seed <= 6; seed++) {
          const rng = createRng(seed * 41 + n);
          const playerIds = birds.slice(0, n);
          let s = game.setup({
            playerIds,
            options: game.optionsSchema.parse({
              deck: seed % 2 ? '52' : '36',
              throwers: seed % 3 ? 'Everyone' : 'Neighbors',
              transfer: !!(seed % 2),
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
                ? rng.pick(view.moves)
                : game.bot!({ playerId, playerIds, tableView: t, view, level, rng, now });
            s = game.applyAction(s, playerId, game.actionSchema.parse(a), rng, now);
          }
          expect(game.getResult(s)?.standings, 'seed ' + seed + ' for ' + n).toHaveLength(n);
        }
    },
    30000,
  );

it('restricts neighbor throws and takes simultaneous passes in either order', () => {
  const s = fresh();
  Object.assign(s.board, { attacker: 'Wren', defender: 'Rook' });
  s.board.options.throwers = 'Neighbors';
  s.hands = { Wren: ['6h', '6d'], Rook: ['7h', 'Ks'], Robin: ['6s'], Finch: ['6c'] };
  const t = act(act(s, 'Wren', { type: 'play', revision: 0, card: '6h' }), 'Rook', {
    type: 'cover',
    revision: 1,
    card: '7h',
    under: '6h',
  });
  expect(game.waitingOn!(t)).toEqual(['Wren', 'Robin']);
  const pass: Action = { type: 'pass', revision: 2 };
  expect(() => act(t, 'Finch', { type: 'play', revision: 2, card: '6c' })).toThrow();
  const a = act(act(t, 'Wren', pass), 'Robin', pass);
  expect(a).toEqual(act(act(t, 'Robin', pass), 'Wren', pass));
  expect(a.board.attacker).toBe('Rook');
});
