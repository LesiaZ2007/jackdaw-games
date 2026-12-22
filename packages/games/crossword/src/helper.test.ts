import { createRng } from '@jackdaw/engine';
import { expect, it } from 'vitest';
import { crossword as game } from './rules';
import { helper } from './ui/helper';

it('gives a short tip before and after choosing a clue', () => {
  const playerIds = ['a'];
  const rng = createRng(7);
  let s = game.setup({ playerIds, rng, now: 1000, options: game.defaultOptions(playerIds.length) });
  function check(active: string[]) {
    for (const id of playerIds) {
      const line = helper.now!(game.getPlayerView(s, id), id, game.getTableView(s));
      if (active.includes(id)) {
        expect(line).toMatch(/^.{1,100}$/);
      } else expect(line).toBeNull();
    }
  }
  check(playerIds);
  const clue = game.getPlayerView(s, 'a').clues[0]!;
  s = game.applyAction(
    s,
    'a',
    { type: 'focus', cell: clue.cells[0]!, direction: clue.direction },
    rng,
    1100,
  );
  check(playerIds);
});
