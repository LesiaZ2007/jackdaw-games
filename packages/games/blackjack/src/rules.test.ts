import type { Code } from '@jackdaw/cards';
import { createRng, type BotLevel, type Rng } from '@jackdaw/engine';
import { describe, expect, it } from 'vitest';
import { book, count, isNatural } from './hand';
import {
  active,
  blackjack,
  LOAN,
  START,
  worth,
  type BlackjackAction,
  type BlackjackState,
} from './rules';
import { deck } from '@jackdaw/cards';

const c = (s: string) => s.split(' ') as Code[];
/** A shoe that deals these cards in order. */
const shoe = (cards: string): Rng => {
  const list = c(cards);
  const pack = deck();
  return { ...createRng(1), int: () => pack.indexOf(list.shift()!) };
};
const setup = (n = 1, rounds: '5' | '10' = '5') =>
  blackjack.setup({
    playerIds: ['a', 'b', 'c', 'd', 'e', 'f', 'g'].slice(0, n),
    options: { rounds },
    rng: createRng(1),
    now: 0,
  });
const bet = (s: BlackjackState, id: string, amount: number, rng: Rng) =>
  blackjack.applyAction(s, id, { type: 'bet', round: s.round, amount }, rng, 0);
const act = (
  s: BlackjackState,
  id: string,
  type: 'hit' | 'stand' | 'double' | 'split',
  rng: Rng,
) => {
  const hand = active(s, id);
  return blackjack.applyAction(
    s,
    id,
    { type, round: s.round, hand, cards: s.hands[id]![hand]!.cards.length },
    rng,
    0,
  );
};

describe('counting', () => {
  it.each([
    ['As Kd', 21, true],
    ['As Ad', 12, true],
    ['As 6d Tc', 17, false],
    ['As Ad 9c', 21, true],
    ['Ts 6d Tc', 26, false],
  ] as const)('%s is %i', (cards, total, soft) => {
    expect(count(c(cards))).toEqual({ total, soft });
  });
  it('knows a natural', () => {
    expect(isNatural(c('As Jd'))).toBe(true);
    expect(isNatural(c('7s 7d 7c'))).toBe(false);
  });
  it('plays by the book', () => {
    const can = { double: true, split: true };
    expect(book(c('8s 8d'), 10, can)).toBe('split');
    expect(book(c('Ts Td'), 6, can)).toBe('stand');
    expect(book(c('5s 5d'), 6, can)).toBe('double');
    expect(book(c('Ts 6d'), 10, can)).toBe('hit');
    expect(book(c('Ts 2d'), 4, can)).toBe('stand');
    expect(book(c('As 7d'), 9, can)).toBe('hit');
  });
});

describe('paying', () => {
  it('pays three to two on a blackjack, and deals once every bet is down', () => {
    const rng = shoe('As Kd 9c 8c 7h Td');
    let s = bet(setup(2), 'a', 10, rng);
    expect(s.phase).toBe('bet');
    s = bet(s, 'b', 10, rng);
    expect(s.hands['a']![0]!.done).toBe(true);
    s = act(s, 'b', 'stand', shoe('Td'));
    expect(s.dealer).toEqual(c('7h Td'));
    expect(s.chips).toEqual({ a: 115, b: 100 });
    expect(s.log.map((e) => e.outcomes[0])).toEqual(['blackjack', 'push']);
  });
  it('lets the dealer stand on 17 and draw to 16', () => {
    let s = bet(setup(), 'a', 10, shoe('Ts 9d 6c'));
    s = act(s, 'a', 'stand', shoe('Td 5c'));
    expect(s.dealer).toHaveLength(3);
    expect(s.chips['a']).toBe(90);
    s = bet(s, 'a', 10, shoe('Ts 9d Ac'));
    s = act(s, 'a', 'stand', shoe('6d'));
    expect(s.dealer).toEqual(c('Ac 6d'));
    expect(s.chips['a']).toBe(100);
  });
  it('takes the bet on going over, with no card for the dealer', () => {
    let s = bet(setup(), 'a', 10, shoe('Ts 6d 6c'));
    s = act(s, 'a', 'hit', shoe('Kd'));
    expect(s.hands['a']![0]!.outcome).toBe('bust');
    expect(s.dealer).toHaveLength(1);
    expect(s.chips['a']).toBe(90);
  });
  it('doubles for one card', () => {
    let s = bet(setup(), 'a', 10, shoe('5s 6d 6c'));
    s = act(s, 'a', 'double', shoe('Kd Kc Kh'));
    expect(s.chips['a']).toBe(120);
  });
  it('splits a pair into two hands, and split aces get one card each', () => {
    let s = bet(setup(), 'a', 10, shoe('8s 8d 6c'));
    s = act(s, 'a', 'split', shoe('3d Th'));
    expect(s.chips['a']).toBe(80);
    s = act(s, 'a', 'double', shoe('Kd'));
    expect(active(s, 'a')).toBe(1);
    s = act(s, 'a', 'stand', shoe('Td Tc'));
    expect(s.log[0]!.net).toBe(30);
    s = bet(s, 'a', 10, shoe('As Ad 6c'));
    s = act(s, 'a', 'split', shoe('Kd 5h Tc Tc'));
    expect(s.hands['a']!.map((h) => h.outcome)).toEqual(['win', 'win']);
    expect(s.log[1]!.net).toBe(20);
  });
  it("loses only the first bet to a dealer's blackjack", () => {
    let s = bet(setup(), 'a', 10, shoe('5s 6d Ac'));
    s = act(s, 'a', 'double', shoe('Kd Kc'));
    expect(s.chips['a']).toBe(90);
    s = bet(s, 'a', 10, shoe('8s 8d Ac'));
    s = act(s, 'a', 'split', shoe('Kd Kh'));
    s = act(s, 'a', 'stand', shoe(''));
    s = act(s, 'a', 'stand', shoe('Kc'));
    expect(s.chips['a']).toBe(80);
    // Even when the split hand played second went over.
    s = bet(s, 'a', 10, shoe('8s 8d Ac'));
    s = act(s, 'a', 'split', shoe('Kd 7h'));
    s = act(s, 'a', 'stand', shoe(''));
    s = act(s, 'a', 'hit', shoe('Td Kc'));
    expect(s.hands['a']!.map((h) => h.outcome)).toEqual(['lose', 'bust']);
    expect(s.chips['a']).toBe(70);
  });
  it('lends counters to anyone who runs out, and counts the loan against them', () => {
    let s = bet(setup(), 'a', 100, shoe('Ts 6d 6c'));
    s = act(s, 'a', 'hit', shoe('Kd'));
    expect(s.chips['a']).toBe(LOAN);
    expect(worth(s, 'a')).toBe(0);
  });
  it('refuses bets you cannot cover, resends and doubles without counters', () => {
    const s = setup();
    expect(() => bet(s, 'a', 101, createRng(1))).toThrow();
    const p = bet(s, 'a', 60, shoe('5s 6d 6c'));
    expect(() => act(p, 'a', 'double', createRng(1))).toThrow();
    const q = act(p, 'a', 'hit', shoe('2d'));
    const again: BlackjackAction = { type: 'hit', round: 0, hand: 0, cards: 2 };
    expect(() => blackjack.applyAction(q, 'a', again, createRng(1), 0)).toThrow();
  });
});

describe('whole games', () => {
  it.each(['easy', 'normal', 'hard'] as BotLevel[])('%s bots finish', (level) => {
    for (let seed = 1; seed <= 25; seed++) {
      const rng = createRng(seed);
      let s = setup((seed % 7) + 1, '10');
      for (let n = 0; s.phase !== 'over'; n++) {
        expect(n).toBeLessThan(2000);
        const id = blackjack.waitingOn!(s)[0]!;
        const a = blackjack.bot!({
          view: blackjack.getPlayerView(s, id),
          tableView: blackjack.getTableView(s),
          playerId: id,
          level,
          rng,
        } as never)!;
        expect(blackjack.actionSchema.safeParse(a).success).toBe(true);
        s = blackjack.applyAction(s, id, a, rng, 0);
        for (const x of s.ids) expect(s.chips[x]).toBeGreaterThanOrEqual(0);
      }
      const r = blackjack.getResult(s)!;
      for (const x of s.ids)
        expect(START + s.log.filter((e) => e.id === x).reduce((t, e) => t + e.net, 0)).toBe(
          worth(s, x),
        );
      expect(r.stats!.rows).toHaveLength(s.ids.length);
    }
  });
  it('has nothing hidden to leak: the dealer holds one card until everyone is done', () => {
    const s = bet(setup(), 'a', 10, shoe('Ts 6d 6c'));
    expect(blackjack.getPlayerView(s, 'a').dealer).toHaveLength(1);
  });
});
