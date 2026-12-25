import { createRng } from '@jackdaw/engine';
import { expect, it } from 'vitest';
import { buzzard as game } from './rules';
import { helper } from './ui/helper';

it('guides everyone who has something to do and stays quiet for the others', () => {
  const playerIds = ['wren', 'rook', 'finch'];
  const rng = createRng(7);
  let now = 1000;
  let s = game.setup({
    playerIds,
    rng,
    now,
    options: { length: 'Quick', time: 'Normal', penalty: true },
  });
  const seen = new Set<string>();
  function check() {
    seen.add(s.phase);
    const busy = game.waitingOn!(s);
    for (const id of playerIds) {
      const line = helper.now!(game.getPlayerView(s, id), id, game.getTableView(s));
      if (busy.includes(id)) expect(line, s.phase).toMatch(/^.{1,100}$/);
      else expect(line, s.phase).toBeNull();
    }
  }
  for (let i = 0; i < 600 && s.phase !== 'over'; i++) {
    check();
    // Everyone moves as soon as they can; the clock does the rest.
    const before = s;
    for (const playerId of playerIds) {
      const action = game.bot!({
        playerId,
        playerIds,
        view: game.getPlayerView(s, playerId),
        tableView: game.getTableView(s),
        rng,
        now,
        level: 'normal',
      });
      if (!action) continue;
      s = game.applyAction(s, playerId, action, rng, now);
      check();
    }
    if (s !== before) continue;
    const t = game.nextTimer!(s);
    if (!t) break;
    now = Math.max(now, t.at);
    s = game.onTimer!(s, t.id, rng, now);
  }
  expect(s.phase).toBe('over');
  expect([...seen]).toEqual(
    expect.arrayContaining(['pick', 'stake', 'clue', 'answer', 'lastStake', 'lastClue']),
  );
});
