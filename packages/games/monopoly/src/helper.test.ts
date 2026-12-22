import { createRng } from '@jackdaw/engine';
import { expect, it } from 'vitest';
import { monopoly as game } from './rules';
import { helper } from './ui/helper';

it('guides each active player and stays quiet for the others', () => {
  const playerIds = ['a', 'b'];
  const rng = createRng(7);
  let s = game.setup({ playerIds, rng, now: 1000, options: game.defaultOptions(playerIds.length) });
  function check(active: string[] = game.waitingOn!(s)) {
    for (const id of playerIds) {
      const line = helper.now!(game.getPlayerView(s, id), id, game.getTableView(s));
      if (active.includes(id)) {
        expect(line).toMatch(/^.{1,100}$/);
      } else expect(line).toBeNull();
    }
  }
  check();
  const faces = [0, 1];
  s = game.applyAction(
    s,
    s.turn,
    { type: 'roll' },
    { ...rng, int: () => faces.shift() ?? 0 },
    1100,
  );
  expect(s.phase).toBe('buy');
  check();
  s = game.applyAction(s, s.turn, { type: 'decline' }, rng, 1200);
  check();
  for (const id of playerIds) {
    s = game.applyAction(s, id, { type: 'pass' }, rng, 1300);
    check();
  }
  expect(s.phase).toBe('done');
  const debtor = s.turn;
  const owner = playerIds.find((id) => id !== debtor)!;
  s.seats[debtor]!.cash = 100;
  for (const space of [1, 3]) s.deeds[space] = { owner, mortgaged: false, houses: 4 };
  for (const space of [21, 23, 24]) s.deeds[space] = { owner: debtor, mortgaged: false, houses: 0 };
  s.seats[debtor]!.pos = 0;
  s.phase = 'roll';
  faces.push(0, 1);
  s = game.applyAction(
    s,
    debtor,
    { type: 'roll' },
    { ...rng, int: () => faces.shift() ?? 0 },
    1400,
  );
  expect(s.phase).toBe('debt');
  check();
});
