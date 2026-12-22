import { createRng } from '@jackdaw/engine';
import { expect, it } from 'vitest';
import { mafia as game } from './rules';
import { helper } from './ui/helper';

it('guides each active player and stays quiet for the others', () => {
  const playerIds = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const rng = createRng(7);
  let s = game.setup({
    playerIds,
    rng,
    now: 1000,
    options: {
      ...game.defaultOptions(playerIds.length),
      mode: 'Werewolf',
      extras: ['witch', 'hunter'],
    },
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
  for (const id of playerIds) {
    s = game.applyAction(s, id, { type: 'ready', on: true }, rng, 1200);
    check();
  }
  expect(s.phase).toBe('night');
  const advance = () => {
    const t = game.nextTimer!(s)!;
    s = game.onTimer!(s, t.id, rng, t.at);
  };
  advance();
  expect(s.phase).toBe('witch');
  check();
  advance();
  check([]);
  advance();
  expect(s.phase).toBe('day');
  check(s.alive);
  advance();
  expect(s.phase).toBe('vote');
  check();
  const hunter = s.alive.find((id) => s.roles[id] === 'hunter')!;
  for (const id of s.alive) {
    s = game.applyAction(
      s,
      id,
      { type: 'vote', target: id === hunter ? 'skip' : hunter },
      rng,
      s.since + 1,
    );
    check();
  }
  advance();
  expect(s.phase).toBe('hunter');
  check();
});
