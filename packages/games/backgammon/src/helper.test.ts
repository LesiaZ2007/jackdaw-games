import { createRng } from '@jackdaw/engine';
import { expect, it } from 'vitest';
import { backgammon as game } from './rules';
import { helper } from './ui/helper';
import { legalTurns } from './board';
it('guides each active player and stays quiet for the others', () => {
  const playerIds = ['a', 'b'];
  const rng = createRng(7);
  let s = game.setup({
    playerIds,
    rng,
    now: 1000,
    options: { ...game.defaultOptions(playerIds.length), cube: 'On' },
  });
  function check(active: string[] = game.waitingOn!(s)) {
    for (const id of playerIds) {
      const line = helper.now!(game.getPlayerView(s, id), id, game.getTableView(s));
      if (active.includes(id)) {
        expect(line).toMatch(/^.{1,100}$/);
      } else expect(line).toBeNull();
    }
  }
  check();
  s = game.applyAction(
    s,
    s.players[s.turn!]!,
    { type: 'move', steps: legalTurns(s.pos, s.turn!, s.dice!)[0]! },
    rng,
    1100,
  );
  check();
  s = game.applyAction(s, s.players[s.turn!]!, { type: 'double' }, rng, 1200);
  check();
  s = game.applyAction(s, s.players[1 - s.turn!]!, { type: 'drop' }, rng, 1300);
  check([]);
});
