import { createRng } from '@jackdaw/engine';
import { expect, it } from 'vitest';
import { secretHitler as game } from './rules';
import { helper } from './ui/helper';

it('guides each active player and stays quiet for the others', () => {
  const playerIds = ['a', 'b', 'c', 'd', 'e'];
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
  const elect = () => {
    check();
    const chancellor = game.getTableView(s).eligible.find((id) => s.roles[id] !== 'hitler')!;
    s = game.applyAction(s, s.president, { type: 'nominate', chancellor }, rng, 1100);
    check();
    for (const id of playerIds) {
      s = game.applyAction(s, id, { type: 'vote', ja: true }, rng, 1200);
      check();
    }
    s = game.applyAction(s, s.president, { type: 'discard', policy: s.hand[0]! }, rng, 1300);
    check();
    return chancellor;
  };
  const start = s;
  s = { ...start, fascist: 5 };
  const chancellor = elect();
  s = game.applyAction(s, chancellor, { type: 'veto' }, rng, 1400);
  check();
  s = game.applyAction(s, s.president, { type: 'vetoReply', accept: true }, rng, 1500);
  expect(s.phase).toBe('post');
  check();
  s = { ...start, fascist: 2, deck: ['liberal', 'fascist', 'fascist', ...start.deck.slice(3)] };
  const partner = elect();
  s = game.applyAction(s, partner, { type: 'enact', policy: 'fascist' }, rng, 1400);
  expect(s.phase).toBe('power');
  check();
});
