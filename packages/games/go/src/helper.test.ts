import { createRng } from '@jackdaw/engine';
import { expect, it } from 'vitest';
import { go as game } from './rules';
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
  for (const type of ['pass', 'pass', 'agree', 'resume'] as const) {
    s = game.applyAction(s, game.waitingOn!(s)[0]!, { type }, rng, 1300);
    check();
  }
});
