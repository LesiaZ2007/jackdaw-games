import { createRng, GameError, type BotLevel } from '@jackdaw/engine';
import { describe, expect, it } from 'vitest';
import { bestKeep, decide } from './bot';
import { over, total, yacht, type YachtOptions, type YachtState } from './rules';
import { BOXES, openBoxes, totalOf, UPPER, worth, type Card } from './score';

const start = (n: number, options: Partial<YachtOptions> = {}) => {
  const ids = ['a', 'b', 'c', 'd'].slice(0, n);
  return yacht.setup({
    playerIds: ids,
    options: { pace: 'turns', extra: true, ...options },
    rng: createRng(1),
    now: 0,
  });
};
const rng = createRng(3);
const roll = (s: YachtState, id: string, keep: number[] = []) =>
  yacht.applyAction(
    s,
    id,
    { type: 'roll', round: s.round, after: s.cups[id]!.rolls, keep },
    rng,
    0,
  );
const score = (s: YachtState, id: string, box: (typeof BOXES)[number]) =>
  yacht.applyAction(s, id, { type: 'score', round: s.round, box }, rng, 0);
const withDice = (s: YachtState, id: string, dice: number[]): YachtState => ({
  ...s,
  cups: { ...s.cups, [id]: { dice, rolls: 1, kept: [] } },
});

describe('boxes', () => {
  it.each([
    ['threes', [3, 3, 1, 3, 6], 9],
    ['three', [2, 2, 2, 5, 6], 17],
    ['three', [2, 2, 3, 5, 6], 0],
    ['four', [4, 4, 4, 4, 1], 17],
    ['house', [2, 2, 5, 5, 5], 25],
    ['house', [2, 2, 5, 5, 6], 0],
    ['small', [3, 4, 5, 6, 3], 30],
    ['small', [1, 2, 3, 5, 6], 0],
    ['large', [2, 3, 4, 5, 6], 40],
    ['large', [1, 2, 3, 4, 6], 0],
    ['yacht', [6, 6, 6, 6, 6], 50],
    ['chance', [1, 2, 3, 4, 6], 16],
  ] as const)('%s with %j is %i', (box, dice, points) => {
    expect(worth(box, dice)).toBe(points);
  });
  it('adds 35 at 63 up top', () => {
    const card: Card = { ones: 3, twos: 6, threes: 9, fours: 12, fives: 15, sixes: 17 };
    expect(totalOf(card)).toBe(62);
    expect(totalOf({ ...card, sixes: 18 })).toBe(98);
  });
});

describe('a turn', () => {
  it('keeps what you hold and rolls the rest, three times at most', () => {
    let s = roll(start(1), 'a');
    const first = s.cups['a']!.dice;
    s = roll(s, 'a', [0, 3]);
    expect(s.cups['a']!.dice[0]).toBe(first[0]);
    expect(s.cups['a']!.dice[3]).toBe(first[3]);
    s = roll(s, 'a', []);
    expect(() => roll(s, 'a')).toThrow(GameError);
  });
  it('refuses a roll sent twice, scoring before rolling, and filling a box twice', () => {
    const s = start(1);
    expect(() => score(s, 'a', 'ones')).toThrow();
    const r = roll(s, 'a');
    expect(() =>
      yacht.applyAction(r, 'a', { type: 'roll', round: 0, after: 0, keep: [] }, rng, 0),
    ).toThrow();
    const next = roll(score(r, 'a', 'chance'), 'a');
    expect(() => score(next, 'a', 'chance')).toThrow();
  });
  it('passes round the table in turns', () => {
    let s = start(2);
    expect(() => roll(s, 'b')).toThrow();
    s = score(roll(s, 'a'), 'a', 'ones');
    expect(s.up).toEqual(['b']);
    expect(s.round).toBe(0);
    s = score(roll(s, 'b'), 'b', 'ones');
    expect(s).toMatchObject({ up: ['a'], round: 1 });
  });
  it('waits for everyone when playing together', () => {
    let s = start(3, { pace: 'together' });
    s = score(roll(s, 'c'), 'c', 'ones');
    expect(yacht.waitingOn!(s)).toEqual(['a', 'b']);
    expect(() => roll(s, 'c')).toThrow();
    s = score(roll(s, 'a'), 'a', 'ones');
    s = score(roll(s, 'b'), 'b', 'ones');
    expect(s).toMatchObject({ up: ['a', 'b', 'c'], round: 1 });
  });
  it('pays 100 for a second yacht, unless that is off', () => {
    const five = [4, 4, 4, 4, 4];
    for (const [extra, points] of [
      [true, 170],
      [false, 70],
    ] as const) {
      let s = score(withDice(start(1, { extra }), 'a', five), 'a', 'yacht');
      s = score(withDice(s, 'a', five), 'a', 'fours');
      expect(total(s, 'a')).toBe(points);
    }
  });
});

it('keeps four of a kind and goes for the fifth', () => {
  expect(bestKeep({}, [6, 6, 6, 6, 2], 1)).toEqual([6, 6, 6, 6]);
  const card: Card = Object.fromEntries(BOXES.filter((b) => b !== 'large').map((b) => [b, 0]));
  expect(bestKeep(card, [2, 3, 4, 5, 5], 1)).toEqual([2, 3, 4, 5]);
});

/** Bots alone, to the end. */
function play(levels: Record<string, BotLevel>, seed: number, pace: YachtOptions['pace']) {
  const ids = Object.keys(levels);
  let s = yacht.setup({
    playerIds: ids,
    options: { pace, extra: true },
    rng: createRng(seed),
    now: 0,
  });
  const dice = createRng(seed);
  for (let i = 0; i < 2000 && !over(s); i++) {
    const id = s.up[0]!;
    const view = yacht.getPlayerView(s, id);
    const action = yacht.bot!({
      playerId: id,
      playerIds: ids,
      view,
      tableView: view,
      rng: dice,
      now: 0,
      level: levels[id]!,
    })!;
    s = yacht.applyAction(s, id, action, dice, 0);
  }
  return s;
}
it('bots finish a game, and better ones score more', () => {
  const sum = { easy: 0, normal: 0, hard: 0 };
  for (let seed = 1; seed <= 12; seed++) {
    const s = play(
      { easy: 'easy', normal: 'normal', hard: 'hard' },
      seed,
      seed % 2 ? 'turns' : 'together',
    );
    expect(over(s)).toBe(true);
    for (const id of s.ids) {
      expect(openBoxes(s.cards[id]!)).toEqual([]);
      sum[id as keyof typeof sum] += total(s, id) / 12;
    }
    const r = yacht.getResult(s)!;
    expect(r.standings).toHaveLength(3);
    expect(r.recap).toHaveLength(39);
  }
  console.log(sum);
  expect(sum.normal).toBeGreaterThan(sum.easy);
  expect(sum.hard).toBeGreaterThan(sum.easy + 20);
}, 60_000);
it('ends early on the score so far', () => {
  expect(yacht.partialResult!(start(2))).toBeNull();
  const s = score(withDice(start(2), 'a', [6, 6, 6, 1, 1]), 'a', 'sixes');
  expect(yacht.partialResult!(s)!.winners).toEqual(['a']);
  expect(UPPER).toHaveLength(6);
});

it('a beginner never holds all five to roll again', () => {
  const card: Card = { ones: 3, three: 0, four: 0, house: 0, yacht: 0, chance: 12 };
  expect(decide(card, [1, 1, 1, 1, 1], 2, 'easy', createRng(1))).toHaveProperty('box');
});
