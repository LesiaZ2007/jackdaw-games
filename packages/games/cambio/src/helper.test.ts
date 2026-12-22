import { createRng } from '@jackdaw/engine';
import { expect, it } from 'vitest';
import { cambio as game } from './rules';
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
  for (const id of playerIds) {
    s = game.applyAction(s, id, { type: 'ready' }, rng, 1100);
    check();
  }
  for (let i = 0; i < 40; i++) {
    const who = s.toAct!;
    s = game.applyAction(s, who, { type: 'draw' }, rng, 1200 + i);
    check();
    s = game.applyAction(s, who, { type: 'discard' }, rng, 1200 + i);
    check();
    if (s.power?.kind === 'king') {
      s = game.applyAction(
        s,
        who,
        { type: 'kingLook', mySlot: 0, player: who === 'a' ? 'b' : 'a', slot: 0 },
        rng,
        1300,
      );
      check();
      break;
    }
    if (s.power) s = game.applyAction(s, who, { type: 'skipPower' }, rng, 1200 + i);
  }
  expect(s.step).toBe('king');
});
