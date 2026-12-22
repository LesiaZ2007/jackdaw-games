import { createRng } from '@jackdaw/engine';
import { expect, it } from 'vitest';
import { scarecrow as game } from './rules';
import { helper } from './ui/helper';

it('guides each active player and stays quiet for the others', () => {
  const playerIds = ['a', 'b'];
  const rng = createRng(7);
  let s = game.setup({
    playerIds,
    rng,
    now: 1000,
    options: { ...game.defaultOptions(playerIds.length), from: 'players' },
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
  const id = s.setting!.setter;
  s = game.applyAction(
    s,
    id,
    { type: 'set', board: 0, text: 'garden path', clue: 'Outside' },
    rng,
    1500,
  );
  check();
  s = game.applyAction(
    s,
    game.waitingOn!(s)[0]!,
    { type: 'letter', board: 0, letter: 'e' },
    rng,
    1700,
  );
  check();
});
