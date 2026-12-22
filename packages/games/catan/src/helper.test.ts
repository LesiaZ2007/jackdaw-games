import { createRng } from '@jackdaw/engine';
import { expect, it } from 'vitest';
import { catan as game } from './rules';
import { helper } from './ui/helper';
import { playSetup, seedFor, withDev, hand } from './testkit';
it('guides each active player and stays quiet for the others', () => {
  const playerIds = ['a', 'b', 'c'];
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
  s = playSetup(s);
  check();
  const roll = (total: number) =>
    game.applyAction(s, s.turn, { type: 'roll' }, createRng(seedFor(total)), 1200);
  const main = roll(6);
  s.hands.a = hand({ ore: 8 });
  s = roll(7);
  expect(s.phase).toBe('discard');
  check();
  s = game.applyAction(s, 'a', { type: 'discard', cards: { ore: 4 } }, rng, 1300);
  expect(s.phase).toBe('robber');
  check();
  s = main;
  check();
  s = game.applyAction(
    withDev(s, s.turn, ['roadBuilding']),
    s.turn,
    { type: 'play', card: 'roadBuilding' },
    rng,
    1400,
  );
  expect(s.phase).toBe('roadBuilding');
  check();
  s = { ...main, phase: 'pick', owed: { b: ['gold'] } };
  check();
  s = game.applyAction(s, 'b', { type: 'pick', resource: 'ore' }, rng, 1500);
  check();
});
