import { createRng, type Rng } from '@jackdaw/engine';
import { describe, expect, it } from 'vitest';
import {
  craps,
  inHand,
  placePays,
  settleBet,
  type Bets,
  type CrapsState,
  type Point,
  type Spot,
} from './rules';

/** An Rng whose dice are chosen. */
const dice = (...d: number[]): Rng => ({ ...createRng(1), int: () => d.shift()! - 1 }) as Rng;
const setup = (n = 1, purse?: Record<string, number>): CrapsState => ({
  ...craps.setup({
    playerIds: ['wren', 'rook', 'magpie'].slice(0, n),
    options: { rolls: '15', betTime: 'off' },
    rng: createRng(1),
    now: 0,
    purse,
  }),
  shooter: 'wren',
});
const bet = (s: CrapsState, id: string, bets: Bets, rng = dice(1, 1)) =>
  craps.applyAction(s, id, { type: 'bet', roll: s.roll, bets }, rng, 0);
const next = (s: CrapsState) => craps.onTimer!(s, `show:${s.roll}`, createRng(1), 99_999);

describe('Craps', () => {
  it('settles the line', () => {
    const line = (t: number, p: Point | null) => [
      settleBet('pass', 10, t, p),
      settleBet('dont', 10, t, p),
    ];
    expect(line(7, null)).toEqual([10, -10]);
    expect(line(11, null)).toEqual([10, -10]);
    expect(line(2, null)).toEqual([-10, 10]);
    expect(line(12, null)).toEqual([-10, 0]);
    expect(line(6, null)).toEqual([null, null]);
    expect(line(6, 6)).toEqual([10, -10]);
    expect(line(7, 6)).toEqual([-10, 10]);
    expect(line(11, 6)).toEqual([null, null]);
  });

  it('keeps a house edge on every bet, and pays numbers their known odds', () => {
    const ways = (t: number) => 6 - Math.abs(7 - t);
    const mean = (spot: Spot, n: number, p: Point | null) =>
      Array.from({ length: 11 }, (_, i) => i + 2).reduce(
        (sum, t) => sum + ways(t) * (settleBet(spot, n, t, p) ?? 0),
        0,
      ) / n;
    for (const s of ['field', 'seven', 'craps'] as const) expect(mean(s, 1, null)).toBeLessThan(0);
    for (const p of [4, 5, 6, 8, 9, 10] as const) {
      expect(mean(`p${p}`, 30, 4)).toBeLessThan(0);
      expect(settleBet(`p${p}`, 30, 7, null)).toBeNull();
    }
    expect([placePays(4, 5), placePays(9, 5), placePays(8, 6), placePays(6, 5)]).toEqual([
      9, 7, 7, 5,
    ]);
  });

  it('plays a round: point, a number that stays up, and seven out', () => {
    let s = bet(setup(2), 'rook', { dont: 10 });
    expect(s.phase).toBe('bet');
    s = bet(s, 'wren', { pass: 10 }, dice(4, 4));
    expect([s.point, s.last!.call]).toEqual([8, 'point']);
    expect(s.bank.chips).toEqual({ wren: 200, rook: 200 });
    expect(inHand(s, 'wren')).toBe(190);
    s = next(s);
    expect(() => bet(s, 'wren', {})).toThrow('Line bets');
    s = bet(s, 'wren', { pass: 10, p6: 12 });
    s = next(bet(s, 'rook', { dont: 10 }, dice(3, 3)));
    expect(s.bank.chips.wren).toBe(214);
    expect(s.table.wren).toEqual({ pass: 10, p6: 12 });
    s = bet(s, 'wren', { pass: 10, p6: 12 });
    s = next(bet(s, 'rook', { dont: 10 }, dice(3, 4)));
    expect(s.bank.chips).toEqual({ wren: 192, rook: 210 });
    expect([s.point, s.shooter, s.table.wren]).toEqual([null, 'rook', {}]);
  });

  it('refuses bets that make no sense', () => {
    const s = setup(2);
    expect(() => bet(s, 'wren', { pass: 201 })).toThrow('that many');
    expect(() => bet(s, 'wren', { pass: 5, dont: 5 })).toThrow('not both');
    expect(() => bet(bet(s, 'wren', {}), 'wren', {})).toThrow('already');
    expect(() =>
      craps.applyAction(s, 'wren', { type: 'bet', roll: 3, bets: {} }, createRng(1), 0),
    ).toThrow('thrown');
    expect(craps.actionSchema.safeParse({ type: 'bet', roll: 0, bets: { p7: 5 } }).success).toBe(
      false,
    );
    expect(craps.actionSchema.safeParse({ type: 'bet', roll: 0, bets: { pass: -5 } }).success).toBe(
      false,
    );
  });

  it('plays the last round out, and skips anyone with no chips', () => {
    let s = { ...setup(3, { wren: 100, rook: 0, magpie: 100 }), roll: 14 };
    expect(craps.waitingOn!(s)).toEqual(['wren', 'magpie']);
    s = next(bet(bet(s, 'wren', { pass: 5 }), 'magpie', {}, dice(2, 2)));
    expect(s.phase).toBe('bet');
    s = next(bet(bet(s, 'wren', { pass: 5 }), 'magpie', {}, dice(3, 4)));
    expect(s.phase).toBe('over');
    expect(craps.getResult(s)!.winners).toEqual([]);
  });

  it('throws for anyone who runs out the clock, leaving their bets', () => {
    const s = craps.setup({
      playerIds: ['wren'],
      options: { rolls: '15', betTime: '30' },
      rng: createRng(1),
      now: 0,
    });
    const t = craps.nextTimer!(s)!;
    expect(t.at).toBe(30_000);
    expect(craps.onTimer!(s, t.id, createRng(1), 29_000)).toBe(s);
    expect(craps.onTimer!(s, t.id, createRng(1), 30_000).roll).toBe(1);
  });
});
