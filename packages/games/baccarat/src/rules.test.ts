import type { Code } from '@jackdaw/cards';
import { createRng } from '@jackdaw/engine';
import { describe, expect, it } from 'vitest';
import {
  baccarat,
  bankerDraws,
  play,
  settleBet,
  total,
  type BaccaratState,
  type Bets,
} from './rules';

const cards = (s: string) => s.split(' ') as Code[];
const setup = (n = 2, purse?: Record<string, number>): BaccaratState =>
  baccarat.setup({
    playerIds: ['wren', 'rook', 'magpie'].slice(0, n),
    options: { hands: '10', betTime: 'off' },
    rng: createRng(1),
    now: 0,
    purse,
  });
const bet = (s: BaccaratState, id: string, bets: Bets, seed = 1) =>
  baccarat.applyAction(s, id, { type: 'bet', hand: s.hand, bets }, createRng(seed), 0);

describe('Baccarat', () => {
  it('counts to nine and drops the ten', () => {
    expect(total(cards('Ac 8d'))).toBe(9);
    expect(total(cards('Kc 7d 5h'))).toBe(2);
    expect(total(cards('Tc Qd'))).toBe(0);
  });

  it('draws by the book', () => {
    // A natural stops both hands.
    expect(play(cards('9c 2d Kc 3d 5h 5s')).banker).toHaveLength(2);
    // Player stands on 6; the Banker then draws to 5.
    expect(play(cards('6c 2d Kc 3d 5h 5s'))).toEqual({
      player: cards('6c Kc'),
      banker: cards('2d 3d 5h'),
    });
    // The Player's third card decides for the Banker.
    const table: [number, number[]][] = [
      [2, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]],
      [3, [0, 1, 2, 3, 4, 5, 6, 7, 9]],
      [4, [2, 3, 4, 5, 6, 7]],
      [5, [4, 5, 6, 7]],
      [6, [6, 7]],
      [7, []],
    ];
    for (const [b, on] of table)
      expect(Array.from({ length: 10 }, (_, t) => t).filter((t) => bankerDraws(b, t))).toEqual(on);
    expect([5, 6].map((b) => bankerDraws(b, null))).toEqual([true, false]);
  });

  it('pays even money, half on a Banker six, eight on a tie and eleven on a pair', () => {
    const c = { player: cards('4c 4d'), banker: cards('Kc 6d'), b: 6, side: 'player' as const };
    expect(settleBet('player', 10, c)).toBe(10);
    expect(settleBet('banker', 10, c)).toBe(-10);
    expect(settleBet('banker', 11, { ...c, side: 'banker' })).toBe(5);
    expect(settleBet('banker', 11, { ...c, side: 'banker', b: 7 })).toBe(11);
    expect(settleBet('tie', 5, { ...c, side: 'tie' })).toBe(40);
    expect(settleBet('player', 5, { ...c, side: 'tie' })).toBe(0);
    expect([settleBet('pairP', 5, c), settleBet('pairB', 5, c)]).toEqual([55, -5]);
  });

  it('comes out as the real game does over many hands', () => {
    const n = { player: 0, banker: 0, tie: 0 };
    const rng = createRng(9);
    let s = setup(1);
    for (let i = 0; i < 4000; i++) {
      s = baccarat.applyAction(
        { ...s, phase: 'bet', recap: [], road: [] },
        'wren',
        { type: 'bet', hand: s.hand, bets: {} },
        rng,
        0,
      );
      n[s.last!.side]++;
    }
    expect(n.banker / 4000).toBeCloseTo(0.4586, 1);
    expect(n.player / 4000).toBeCloseTo(0.4462, 1);
    expect(n.tie / 4000).toBeGreaterThan(0.07);
    expect(n.tie / 4000).toBeLessThan(0.12);
  });

  it("shows no one another player's bets until the cards are out", () => {
    let s = bet(setup(), 'wren', { banker: 37 });
    for (const v of [baccarat.getTableView(s), baccarat.getPlayerView(s, 'rook')]) {
      expect(JSON.stringify(v)).not.toContain('37');
      expect(v.ready).toEqual(['wren']);
      expect(v.last).toBeNull();
    }
    expect(baccarat.getPlayerView(s, 'wren').mine).toEqual({ banker: 37 });
    s = bet(s, 'rook', {});
    expect(baccarat.getTableView(s).last!.bets.wren).toEqual({ banker: 37 });
    expect(s.phase).toBe('show');
  });

  it('refuses bets that make no sense', () => {
    const s = setup();
    expect(() => bet(s, 'wren', { player: 5, banker: 5 })).toThrow('not both');
    expect(() => bet(s, 'wren', { tie: 201 })).toThrow('that many');
    expect(() => bet(bet(s, 'wren', {}), 'wren', {})).toThrow('already');
    expect(() => bet(setup(2, { wren: 0, rook: 9 }), 'wren', {})).toThrow('no chips');
  });
});
