import { createRng } from '@jackdaw/engine';
import { expect, it } from 'vitest';
import { wavelength as game } from './rules';
import { helper } from './ui/helper';

it('guides each active player and stays quiet for the others', () => {
  const playerIds = ['a', 'b', 'c', 'd'];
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
  s = game.applyAction(s, s.round.psychic, { type: 'clue', card: 0, text: 'A garden' }, rng, 1200);
  check();
  while (s.phase === 'guess') {
    s = game.applyAction(s, game.waitingOn!(s)[0]!, { type: 'lock', on: true }, rng, 1400);
    check();
  }
  expect(s.phase).toBe('call');
  while (s.phase === 'call') {
    s = game.applyAction(s, game.waitingOn!(s)[0]!, { type: 'call', side: 'left' }, rng, 1500);
    check();
  }
  expect(s.phase).toBe('reveal');
});
