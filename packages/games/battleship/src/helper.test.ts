import { createRng } from '@jackdaw/engine';
import { expect, it } from 'vitest';
import { battleship as game } from './rules';
import { helper } from './ui/helper';
import { dealFleet } from './fleet';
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
  for (const id of playerIds) {
    s = game.applyAction(s, id, { type: 'place', ships: dealFleet(rng) }, rng, 1100);
    check();
  }
  s = game.applyAction(s, s.toAct!, { type: 'fire', cells: [0] }, rng, 1200);
  check();
});
