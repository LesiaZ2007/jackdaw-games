import { createRng } from '@jackdaw/engine';
import { expect, it } from 'vitest';
import { uno as game } from './rules';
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
  for (let i = 0; i < 80 && s.phase === 'play'; i++) {
    const playerId = s.toAct!;
    if (s.uncalled) {
      check(playerIds);
      s = game.applyAction(s, s.uncalled, { type: 'call' }, rng, 1200 + i);
      check();
      break;
    }
    check();
    const action = game.bot!({
      playerId,
      playerIds,
      view: game.getPlayerView(s, playerId),
      tableView: game.getTableView(s),
      rng,
      now: 1100 + i,
      level: 'normal',
    })!;
    s = game.applyAction(
      s,
      playerId,
      action.type === 'play' ? { ...action, call: false } : action,
      rng,
      1100 + i,
    );
  }
  expect(s.called.length).toBeGreaterThan(0);
});
