import { createRng } from '@jackdaw/engine';
import { expect, it } from 'vitest';
import { slapstick as game } from './rules';
import { helper } from './ui/helper';
import { CAST, castOf, myMoment, resultLine, withNames } from './ui/words';
import { lineSize } from './ui/scene';

const playerIds = ['a', 'b', 'c', 'd'];
const name = (id: string) => ({ a: 'Wren', b: 'Rook', c: 'Magpie', d: 'Robin' })[id] ?? '?';

/** Plays a whole game with bots, showing every state on the way. */
function play(each: (s: ReturnType<typeof game.setup>) => void) {
  const rng = createRng(7);
  let now = 1000;
  let s = game.setup({ playerIds, rng, now, options: game.defaultOptions(playerIds.length) });
  for (let i = 0; i < 400 && s.phase !== 'over'; i++) {
    each(s);
    now += 100;
    const acting = playerIds.find((playerId) => {
      const action = game.bot!({
        playerId,
        playerIds,
        view: game.getPlayerView(s, playerId),
        tableView: game.getTableView(s),
        rng,
        now,
        level: 'normal',
      });
      if (action) s = game.applyAction(s, playerId, action, rng, now);
      return action;
    });
    if (!acting) {
      const timer = game.nextTimer!(s)!;
      now = timer.at;
      s = game.onTimer!(s, timer.id, rng, now);
    }
  }
  expect(s.phase).toBe('over');
  return s;
}

it('guides whoever has something to do, and nobody else', () => {
  play((s) => {
    for (const id of playerIds) {
      const v = game.getPlayerView(s, id);
      const todo =
        v.tasks.some((t) => t.line === null) || (v.votesDue > 0 && v.myVotes.length === 0);
      const line = helper.now!(v, id, game.getTableView(s));
      if (todo) expect(line).toMatch(/^.{1,100}$/);
      else expect(line).toBeNull();
    }
  });
});

it('gives the two authors a moment of their own, and says how each matchup came out', () => {
  const s = play(() => {});
  for (const m of s.history) {
    expect(resultLine(m, name)).toMatch(/^[^{}?]+[.!]$/);
    for (const id of playerIds) expect(myMoment(m, id, name) !== null).toBe(m.players.includes(id));
  }
});

it('writes names into prompts', () => {
  expect(withNames('What {a} says about {b}', name)).toBe('What Wren says about Rook');
});

it('casts two different animals for every matchup', () => {
  const seen = new Set<string>();
  for (let round = 1; round <= 3; round++)
    for (let n = 1; n <= 12; n++) {
      const [l, r] = castOf(round, n);
      expect(l).not.toBe(r);
      seen.add(l.id).add(r.id);
    }
  expect(seen.size).toBe(CAST.length);
});

it('sets a line smaller for its length or its longest word', () => {
  expect(lineSize('Mostly soup')).toBe('a');
  expect(lineSize('Synchronized sulking')).toBe('b');
  expect(lineSize('Congratulations, me')).toBe('c');
  expect(lineSize('My cousin Gerald, who is technically still a deputy mayor')).toBe('c');
});
