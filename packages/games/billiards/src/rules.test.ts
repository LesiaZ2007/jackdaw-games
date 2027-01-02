import { createRng } from '@jackdaw/engine';
import { describe, expect, it } from 'vitest';
import { FOOT_X, H, Sim, type Shot, type Spot } from './physics';
import {
  actionSchema,
  billiards,
  judge,
  legalTargets,
  ownBalls,
  shooterOf,
  sideOf,
  type BilliardsOptions,
  type BilliardsState,
} from './rules';

const opts = (o: Partial<BilliardsOptions> = {}): BilliardsOptions => ({
  mode: 'Eight-ball',
  racks: '1',
  guide: 'Medium',
  clock: 'Off',
  ...o,
});
const start = (ids: string[], o: Partial<BilliardsOptions> = {}, seed = 3) =>
  billiards.setup({ playerIds: ids, options: opts(o), rng: createRng(seed), now: 0 });

/** A stand-in for a finished shot, so each ruling can be checked by itself. */
function played(
  s: BilliardsState,
  o: { first?: number | null; down?: number[]; rail?: boolean },
): Sim {
  const sim = new Sim(s.balls, { angle: 0, power: 1, sx: 0, sy: 0 });
  sim.firstHit = o.first === undefined ? 1 : o.first;
  sim.railAfter = o.rail ?? true;
  for (const n of o.down ?? []) {
    sim.balls[n]!.on = false;
    sim.potted.push({ n, pocket: 0 });
  }
  return sim;
}
const mid = (s: BilliardsState, o: Partial<BilliardsState> = {}): BilliardsState => ({
  ...s,
  turn: 0,
  rackShot: 4,
  hand: 'none',
  ...o,
});
const without = (balls: Spot[], ...down: number[]) =>
  balls.map((p, n) => (down.includes(n) ? null : p));

describe('racking', () => {
  it('puts the 8 in the middle with one of each group at the back corners', () => {
    for (let seed = 1; seed < 20; seed++) {
      const { balls } = start(['wren', 'rook'], {}, seed);
      expect(Math.abs(balls[8]![1] / 100 - H / 2)).toBeLessThan(1);
      const back = [...balls.entries()].filter(([n, p]) => n && p![0] / 100 > FOOT_X + 200);
      expect(back).toHaveLength(5);
      const ys = back.sort((a, b) => a[1]![1] - b[1]![1]).map(([n]) => n);
      expect(ys[0]! < 8).toBe(ys[4]! > 8);
    }
  });

  it('racks nine balls in a diamond, the 1 in front and the 9 in the middle', () => {
    const { balls } = start(['wren', 'rook'], { mode: 'Nine-ball' });
    expect(balls).toHaveLength(10);
    const xs = balls.slice(1).map((p) => p![0]);
    expect(Math.min(...xs)).toBe(balls[1]![0]);
    expect(Math.abs(balls[9]![1] / 100 - H / 2)).toBeLessThan(1);
  });
});

describe('eight-ball', () => {
  const s = mid(start(['wren', 'rook']));

  it('gives the group of the first ball sunk, and keeps the shooter at the table', () => {
    const r = judge(s, played(s, { first: 11, down: [11, 2] }));
    expect(r.groups).toEqual(['stripes', 'solids']);
    expect(r).toMatchObject({ foul: null, again: true, won: null });
  });

  it('leaves the table open after the break', () => {
    const b = { ...s, rackShot: 0 };
    expect(judge(b, played(b, { down: [3] }))).toMatchObject({ groups: null, again: true });
  });

  it('puts the 8 back up if it falls on the break', () => {
    const b = { ...s, rackShot: 0 };
    const r = judge(b, played(b, { down: [8] }));
    expect(r.won).toBeNull();
    expect(r.balls[8]).not.toBeNull();
  });

  it('calls each foul', () => {
    const g = { ...s, groups: ['solids', 'stripes'] as BilliardsState['groups'] };
    expect(judge(g, played(g, { first: 12 })).foul).toBe('Hit the 12 first');
    expect(judge(g, played(g, { first: 8 })).foul).toBe('Hit the 8 first');
    expect(judge(g, played(g, { first: null })).foul).toBe('Hit nothing');
    expect(judge(g, played(g, { rail: false })).foul).toBe('Nothing reached a cushion');
    expect(judge(g, played(g, { down: [0] })).foul).toBe('Cue ball down');
    expect(judge(g, played(g, { rail: false, down: [1] })).foul).toBeNull();
  });

  it('wins on the 8 only once the group is gone, and only cleanly', () => {
    const g = { ...s, groups: ['solids', 'stripes'] as BilliardsState['groups'] };
    expect(judge(g, played(g, { down: [8] })).won?.side).toBe(1);
    const ready = { ...g, balls: without(g.balls, 1, 2, 3, 4, 5, 6, 7) };
    expect(legalTargets(ready)).toEqual([8]);
    expect(judge(ready, played(ready, { first: 8, down: [8] })).won?.side).toBe(0);
    expect(judge(ready, played(ready, { first: 8, down: [8, 0] })).won?.side).toBe(1);
    // Sinking the last of a group with the 8 is too early.
    const last = { ...g, balls: without(g.balls, 1, 2, 3, 4, 5, 6) };
    expect(judge(last, played(last, { first: 7, down: [7, 8] })).won?.side).toBe(1);
  });

  it('splits four players into two sides who take turns', () => {
    const four = start(['wren', 'rook', 'finch', 'heron']);
    expect(four.sides).toEqual([
      ['wren', 'finch'],
      ['rook', 'heron'],
    ]);
    expect(sideOf(four, 'heron')).toBe(1);
  });
});

describe('nine-ball', () => {
  const s = mid(start(['wren', 'rook', 'finch'], { mode: 'Nine-ball' }));
  it('asks for the lowest ball first', () => {
    expect(judge(s, played(s, { first: 2 })).foul).toBe('Hit the 2 first');
    const later = { ...s, balls: without(s.balls, 1, 2) };
    expect(judge(later, played(later, { first: 3 })).foul).toBeNull();
  });
  it('is won by the 9 off a clean hit, and brings it back after a foul', () => {
    expect(judge(s, played(s, { down: [9] })).won?.side).toBe(0);
    const r = judge(s, played(s, { first: 4, down: [9] }));
    expect(r.won).toBeNull();
    expect(r.balls[9]).not.toBeNull();
  });
});

describe('cutthroat', () => {
  const s = mid(start(['wren', 'rook', 'finch'], { mode: 'Cutthroat' }));
  it('is for three', () => {
    expect(billiards.validateOptions!(opts({ mode: 'Cutthroat' }), 4)).toMatch(/three/);
    expect(billiards.validateOptions!(opts({ mode: 'Cutthroat' }), 3)).toBeNull();
    expect(billiards.defaultOptions(3).mode).toBe('Cutthroat');
  });
  it('shoots on after sinking someone else’s ball, not after your own', () => {
    expect(ownBalls(s, 1)).toEqual([6, 7, 8, 9, 10]);
    expect(judge(s, played(s, { down: [7] })).again).toBe(true);
    expect(judge(s, played(s, { down: [2] })).again).toBe(false);
  });
  it('goes to the last one with a ball up', () => {
    const end = { ...s, balls: without(s.balls, 6, 7, 8, 9, 10, 11, 12, 13, 14) };
    expect(judge(end, played(end, { first: 15, down: [15] })).won?.side).toBe(0);
  });
});

describe('playing', () => {
  const shoot = (s: BilliardsState, by: string, o: Partial<Shot> & { place?: [number, number] }) =>
    billiards.applyAction(
      s,
      by,
      { type: 'shoot', shot: s.shot, angle: 0, power: 900, ...o },
      createRng(1),
      1000,
    );

  it('refuses the wrong player, a stale shot and a bad place', () => {
    const s = start(['wren', 'rook']);
    const me = shooterOf(s);
    const other = me === 'wren' ? 'rook' : 'wren';
    expect(() => shoot(s, other, {})).toThrow(/not your shot/i);
    expect(() =>
      billiards.applyAction(s, me, { type: 'shoot', shot: 5, angle: 0, power: 9 }, createRng(1), 0),
    ).toThrow(/already/);
    expect(() => shoot(s, me, { place: [90000, 50000] })).toThrow(/behind the line/);
    const free = { ...s, hand: 'anywhere' as const };
    expect(() => shoot(free, me, { place: [FOOT_X * 100, 50000] })).toThrow(/does not fit/);
    expect(actionSchema.safeParse({ type: 'shoot', shot: 0, angle: 1, power: 0 }).success).toBe(
      false,
    );
  });

  it('gives ball in hand and the table to the other side after a foul', () => {
    const s = start(['wren', 'rook']);
    const me = shooterOf(s);
    // Away from the rack, softly: hits nothing.
    const n = shoot(s, me, { angle: 50000, power: 50 });
    expect(n.last?.foul).toBe('Hit nothing');
    expect(n.hand).toBe('anywhere');
    expect(shooterOf(n)).not.toBe(me);
  });

  it('passes the table when the shot clock runs out', () => {
    let s = start(['wren', 'rook'], { clock: '30 seconds' });
    const me = shooterOf(s);
    s = shoot(s, me, { angle: 50000, power: 50 });
    const t = billiards.nextTimer!(s)!;
    const n = billiards.onTimer!(s, t.id, createRng(1), t.at);
    expect(shooterOf(n)).toBe(me);
    expect(n.hand).toBe('anywhere');
    expect(billiards.onTimer!(n, t.id, createRng(1), t.at)).toBe(n);
  });
});

describe('solo practice', () => {
  it.each(['Eight-ball', 'Nine-ball', 'Cutthroat'] as const)(
    'uses one untimed %s rack with every ball playable',
    (mode) => {
      const options = opts({ mode, racks: '5', guide: 'Long', clock: '30 seconds' });
      expect(billiards.meta.minPlayers).toBe(1);
      expect(billiards.validateOptions!(options, 1)).toBeNull();
      const s = start(['a'], options);
      expect(s).toMatchObject({ target: 1, clockMs: null, guide: 'Long', sides: [['a']] });
      expect(legalTargets(s)).toHaveLength(mode === 'Nine-ball' ? 9 : 15);
      expect(judge(s, played(s, { first: 9, down: [8, 9] }))).toMatchObject({
        won: null,
        groups: null,
        foul: null,
      });
      const miss = billiards.applyAction(
        s,
        'a',
        { type: 'shoot', shot: 0, angle: 50000, power: 50 },
        createRng(1),
        100,
      );
      expect(miss.stats.a).toMatchObject({ shots: 1, fouls: 1 });
      expect(miss.hand).toBe('anywhere');
      expect(billiards.waitingOn!(miss)).toEqual(['a']);
      expect(billiards.nextTimer!(miss)).toBeNull();
      expect(billiards.partialResult!(miss)).toBeNull();
      expect(judge(miss, played(miss, { rail: false })).foul).toMatch(/cushion/);
      const last = { ...miss, balls: miss.balls.map((p, n) => (n === 0 || n === 4 ? p : null)) };
      expect(judge(last, played(last, { first: 4, down: [4, 0] }))).toMatchObject({
        won: { side: 0 },
        foul: 'Cue ball down',
      });
    },
  );
});
