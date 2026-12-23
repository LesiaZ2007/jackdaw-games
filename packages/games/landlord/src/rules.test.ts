import { createRng, type Rng } from '@jackdaw/engine';
import { describe, expect, it } from 'vitest';
import { decomposeHand } from './bot';
import { BIG_JOKER, cardRank, SMALL_JOKER, type CardCode } from './cards';
import {
  classify,
  comboBeats,
  describeCombo,
  explainSelection,
  findBeatingPlays,
  matchCombo,
} from './combos';
import { landlord, type LandlordState } from './rules';

const seeded = (word: string): Rng =>
  createRng(
    [...word.padEnd(16, '.')].map((c) => c.charCodeAt(0).toString(16).padStart(2, '0')).join(''),
  );

const setup = (hands: '3' | '6' | '9' = '3', seed = 'lndrd'): LandlordState =>
  landlord.setup({
    playerIds: ['a', 'b', 'c'],
    options: { hands },
    rng: seeded(seed),
    now: 0,
  } as Parameters<typeof landlord.setup>[0]);

describe('Landlord cards and combinations', () => {
  it('orders ranks correctly from 3 through Big Joker', () => {
    expect(cardRank('3c')).toBeLessThan(cardRank('Tc'));
    expect(cardRank('Tc')).toBeLessThan(cardRank('Jc'));
    expect(cardRank('Ac')).toBeLessThan(cardRank('2c'));
    expect(cardRank('2c')).toBeLessThan(cardRank(SMALL_JOKER));
    expect(cardRank(SMALL_JOKER)).toBeLessThan(cardRank(BIG_JOKER));
  });

  it('classifies all 14 Dou Dizhu combinations', () => {
    expect(classify(['3c'])?.kind).toBe('single');
    expect(classify(['5c', '5d'])?.kind).toBe('pair');
    expect(classify(['8c', '8d', '8h'])?.kind).toBe('triple');
    expect(classify(['8c', '8d', '8h', '4s'])?.kind).toBe('triple-single');
    expect(classify(['8c', '8d', '8h', '4s', '4d'])?.kind).toBe('triple-pair');

    const str = classify(['5c', '6d', '7h', '8s', '9c']);
    expect(str?.kind).toBe('straight');
    expect(describeCombo(str!)).toBe('Straight, 5 to 9');

    expect(classify(['3c', '3d', '4h', '4s', '5c', '5d'])?.kind).toBe('pair-straight');
    expect(classify(['3c', '3d', '3h', '4c', '4d', '4h'])?.kind).toBe('airplane');
    expect(classify(['3c', '3d', '3h', '4c', '4d', '4h', '7s', '9d'])?.kind).toBe(
      'airplane-singles',
    );
    expect(classify(['3c', '3d', '3h', '4c', '4d', '4h', '7s', '7d', '9c', '9h'])?.kind).toBe(
      'airplane-pairs',
    );
    expect(classify(['Jc', 'Jd', 'Jh', 'Js', '3c', '5d'])?.kind).toBe('four-two-singles');
    expect(classify(['Jc', 'Jd', 'Jh', 'Js', '3c', '3d', '5h', '5s'])?.kind).toBe('four-two-pairs');
    expect(classify(['9c', '9d', '9h', '9s'])?.kind).toBe('bomb');
    expect(classify([SMALL_JOKER, BIG_JOKER])?.kind).toBe('rocket');
  });

  it('never lets loose cards hide a bomb or the rocket', () => {
    const plane = ['3c', '3d', '3h', '4c', '4d', '4h'] as const;
    expect(classify([...plane, SMALL_JOKER, BIG_JOKER])).toBeNull();
    expect(classify([...plane, '7c', '7d', '7h', '7s'])).toBeNull();
    expect(classify(['Jc', 'Jd', 'Jh', 'Js', SMALL_JOKER, BIG_JOKER])).toBeNull();
    expect(classify(['Kc', 'Kd', 'Kh', 'Ks', '3c', '3d', '3h', '3s'])).toBeNull();
    expect(classify([...plane, '7c', SMALL_JOKER])?.kind).toBe('airplane-singles');
  });

  it('rejects invalid combinations', () => {
    expect(classify(['3c', '4d', '5h', '6s'])).toBeNull(); // straight < 5
    expect(classify(['Jc', 'Qd', 'Kh', 'As', '2c'])).toBeNull(); // 2 in straight
    expect(classify(['Qc', 'Kd', 'Ah', 'js', 'jb'])).toBeNull(); // jokers in straight
    expect(classify(['3c', '3d', '4h', '4s'])).toBeNull(); // pair straight < 3 pairs
    expect(classify(['2c', '2d', '2h', '3c', '3d', '3h'])).toBeNull(); // 2 in airplane
    expect(classify(['3c', '4d'])).toBeNull();
  });

  it('compares combos, bombs, and rockets properly', () => {
    const pair3 = classify(['3c', '3d'])!;
    const pairA = classify(['Ac', 'Ad'])!;
    const str5 = classify(['3c', '4d', '5h', '6s', '7c'])!;
    const str6 = classify(['3c', '4d', '5h', '6s', '7c', '8d'])!;
    const bomb4 = classify(['4c', '4d', '4h', '4s'])!;
    const bombK = classify(['Kc', 'Kd', 'Kh', 'Ks'])!;
    const rocket = classify([SMALL_JOKER, BIG_JOKER])!;

    expect(comboBeats(pairA, pair3)).toBe(true);
    expect(comboBeats(pair3, pairA)).toBe(false);
    expect(comboBeats(str6, str5)).toBe(false);
    expect(comboBeats(bomb4, pairA)).toBe(true);
    expect(comboBeats(bomb4, str6)).toBe(true);
    expect(comboBeats(bombK, bomb4)).toBe(true);
    expect(comboBeats(bomb4, bombK)).toBe(false);
    expect(comboBeats(rocket, bombK)).toBe(true);
    expect(comboBeats(bombK, rocket)).toBe(false);
  });

  it('explains selections clearly', () => {
    const pair9 = classify(['9c', '9d'])!;
    expect(explainSelection(['3c', '3d'], pair9)).toMatchObject({
      legal: false,
    });
    expect(explainSelection(['Jc', 'Qd', 'Kh', 'As', '2c'], null).text).toContain('2 or jokers');
    expect(explainSelection(['Tc', 'Td'], pair9)).toMatchObject({
      legal: true,
      text: 'Pair of 10s',
    });
  });

  it('finds beating plays and decomposes hands cleanly', () => {
    const hand: CardCode[] = [
      '3c',
      '4d',
      '5h',
      '6s',
      '7c',
      '8d',
      '9h',
      '9s',
      'Jc',
      'Jd',
      'Jh',
      '2c',
      'js',
      'jb',
    ];
    const lead = classify(['4c', '5d', '6h', '7s', '8c'])!;
    const beats = findBeatingPlays(hand, lead);
    expect(beats.length).toBeGreaterThan(0);
    const groups = decomposeHand(hand);
    const flat = groups.flatMap((g) => g.cards);
    expect(flat).toHaveLength(hand.length);
  });
});

describe('Landlord rules and flow', () => {
  it('deals 17 cards each and 3 kitty cards hidden during bidding', () => {
    const s = setup('3', 'deal-test');
    expect(s.ids).toHaveLength(3);
    expect(s.hands.a).toHaveLength(17);
    expect(s.hands.b).toHaveLength(17);
    expect(s.hands.c).toHaveLength(17);
    expect(s.kitty).toHaveLength(3);
    const all = [...s.hands.a!, ...s.hands.b!, ...s.hands.c!, ...s.kitty];
    expect(new Set(all).size).toBe(54);

    // Hidden during bidding
    const tv = landlord.getTableView(s);
    expect(tv.kitty).toEqual([]);
    expect(tv).not.toHaveProperty('hands');
  });

  it('redeals on all pass and forces the first bidder after two redeals', () => {
    let s = setup('3', 'redeal-test');
    const rng = seeded('redeal-rng');

    // First deal: all pass
    for (let i = 0; i < 3; i++) {
      s = landlord.applyAction(s, s.turn, { type: 'bid', seq: s.seq, amount: 0 }, rng, i);
    }
    expect(s.redeals).toBe(1);
    expect(s.phase).toBe('bid');

    // Second deal: all pass
    for (let i = 0; i < 3; i++) {
      s = landlord.applyAction(s, s.turn, { type: 'bid', seq: s.seq, amount: 0 }, rng, 10 + i);
    }
    expect(s.redeals).toBe(2);
    expect(s.turn).toBe(s.ids[s.firstBidder]);
    // Passing must now throw for the first bidder
    expect(() =>
      landlord.applyAction(s, s.turn, { type: 'bid', seq: s.seq, amount: 0 }, rng, 20),
    ).toThrow();
    // Bidding 1 is accepted
    s = landlord.applyAction(s, s.turn, { type: 'bid', seq: s.seq, amount: 1 }, rng, 21);
    expect(s.highBid).toBe(1);
  });

  it('handles bidding 3, kitty reveal, two-pass clear, and spring scoring', () => {
    const rng = seeded('spring-rng');
    let s: LandlordState = {
      ids: ['a', 'b', 'c'],
      options: { hands: '3' },
      handNumber: 1,
      totalHands: 3,
      phase: 'bid',
      firstBidder: 0,
      redeals: 0,
      turn: 'a',
      seq: 0,
      hands: {
        a: ['3c', '3d', '3h', '3s'],
        b: ['4c', '5d'],
        c: ['6c', '7d'],
      },
      kitty: ['js', 'jb', '8c'],
      bids: [],
      highBid: 0,
      highBidder: null,
      landlord: null,
      lastPlay: null,
      trickActions: {},
      passes: 0,
      bombsThisHand: 0,
      rocketThisHand: false,
      playCounts: { a: 0, b: 0, c: 0 },
      scores: { a: 0, b: 0, c: 0 },
      history: [],
    };

    s = landlord.applyAction(s, 'a', { type: 'bid', seq: s.seq, amount: 3 }, rng, 1);
    expect(s.phase).toBe('play');
    expect(s.landlord).toBe('a');
    expect(s.hands.a).toHaveLength(7);
    expect(landlord.getTableView(s).kitty).toHaveLength(3);

    // Lead a single 8c, two passes clear the table.
    s = landlord.applyAction(s, 'a', { type: 'play', seq: s.seq, cards: ['8c'] }, rng, 2);
    s = landlord.applyAction(s, 'b', { type: 'pass', seq: s.seq }, rng, 3);
    s = landlord.applyAction(s, 'c', { type: 'pass', seq: s.seq }, rng, 4);
    expect(s.turn).toBe('a');
    expect(s.lastPlay).toBeNull();

    // Play bomb (doubles stake)
    s = landlord.applyAction(
      s,
      'a',
      { type: 'play', seq: s.seq, cards: ['3c', '3d', '3h', '3s'] },
      rng,
      5,
    );
    s = landlord.applyAction(s, 'b', { type: 'pass', seq: s.seq }, rng, 6);
    s = landlord.applyAction(s, 'c', { type: 'pass', seq: s.seq }, rng, 7);

    // Finish with rocket (doubles stake again) + spring (neither farmer played -> doubles again!)
    s = landlord.applyAction(s, 'a', { type: 'play', seq: s.seq, cards: ['js', 'jb'] }, rng, 8);
    expect(s.handNumber).toBe(2);
    const h = s.history[0]!;
    expect(h.landlordWon).toBe(true);
    expect(h.bombs).toBe(1);
    expect(h.rocket).toBe(true);
    expect(h.spring).toBe(true);
    expect(h.stake).toBe(3 * 2 ** 3); // 24
    expect(h.deltas).toEqual({ a: 48, b: -24, c: -24 });
  });

  it('never leaks other players hands or the unrevealed kitty', () => {
    const s = setup('3', 'leak-test');
    const tv = landlord.getTableView(s);
    const tvJson = JSON.stringify(tv);
    expect(tv).not.toHaveProperty('hands');
    expect(tv.kitty).toEqual([]);
    expect(tvJson).not.toMatch(/"([2-9TJQKA][cdsh]|js|jb)"/);

    for (const viewer of s.ids) {
      const pv = landlord.getPlayerView(s, viewer);
      expect(pv).not.toHaveProperty('hands');
      expect(pv.hand).toHaveLength(17);
      const secrets = [
        ...s.ids.filter((id) => id !== viewer).flatMap((id) => s.hands[id]!),
        ...s.kitty,
      ];
      for (const card of secrets) {
        expect(pv.hand).not.toContain(card);
      }
      const pvWithoutOwnHand = JSON.stringify({ ...pv, hand: [] });
      expect(pvWithoutOwnHand).not.toMatch(/"([2-9TJQKA][cdsh]|js|jb)"/);
    }
  });

  it.each([
    ['easy', '3'],
    ['normal', '3'],
    ['hard', '6'],
  ] as const)('simulates %s bots cleanly for %s hands', (level, hands) => {
    let s = setup(hands, `sim-${level}-${hands}`);
    const rng = seeded(`play-${level}-${hands}`);
    let steps = 0;
    while (s.phase !== 'over' && steps < 2500) {
      const pv = landlord.getPlayerView(s, s.turn);
      const act = landlord.bot!({
        view: pv,
        playerId: s.turn,
        level,
        rng,
        now: steps * 1000,
      } as Parameters<NonNullable<typeof landlord.bot>>[0]);
      expect(act).not.toBeNull();
      s = landlord.applyAction(s, s.turn, act!, rng, steps * 1000);
      steps++;
    }
    expect(s.phase).toBe('over');
    expect(s.history).toHaveLength(Number(hands));
    // Zero-sum invariant
    expect(s.scores.a! + s.scores.b! + s.scores.c!).toBe(0);
    const res = landlord.getResult(s)!;
    expect(res.winners.length).toBeGreaterThanOrEqual(1);
    expect(res.story).toBeDefined();
    expect(res.recap?.length).toBe(Number(hands));
  });
});

describe('combinations that read two ways', () => {
  const four = (r: string) => ['c', 'd', 'h', 's'].map((x) => `${r}${x}`) as CardCode[];

  it('never offers a play that does not beat the lead', () => {
    const leads: CardCode[][] = [
      ['3c', '3d', '3h', '4c', '4d', '4h', '7c', '7d'],
      [...four('3'), '6c', '6d', '7c', '7d'],
    ];
    for (const cards of leads) {
      const lead = classify(cards)!;
      const plays = findBeatingPlays([...four('4'), ...four('5'), ...four('6')], lead);
      expect(plays.length).toBeGreaterThan(0);
      for (const play of plays) expect(comboBeats(matchCombo(play, lead)!, lead)).toBe(true);
    }
  });

  it('refuses two bombs in a row as a plane with wings', () => {
    expect(classify([...four('3'), ...four('4')])?.kind).not.toBe('airplane-singles');
  });
});

describe('everybody level', () => {
  it('is a draw with no winners', () => {
    const scores = { a: 0, b: 0, c: 0 };
    const s = {
      ...setup(),
      phase: 'over',
      scores,
      history: [
        {
          hand: 1,
          landlord: 'a',
          bombs: 0,
          rocket: false,
          spring: false,
          deltas: scores,
          scoresAfter: scores,
        },
      ],
    } as unknown as LandlordState;
    const res = landlord.getResult(s)!;
    expect(res.winners).toEqual([]);
    expect(res.standings!.every((x) => x.outcome === 'draw')).toBe(true);
  });
});
