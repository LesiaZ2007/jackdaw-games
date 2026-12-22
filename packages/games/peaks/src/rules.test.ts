import { createRng } from '@jackdaw/engine';
import { describe, expect, it } from 'vitest';
import {
  bestRun,
  CARDS,
  cleared,
  FRONT,
  isFree,
  makeDeal,
  playable,
  replay,
  solve,
  SPOTS,
  start,
  step,
  TURN,
  type Deal,
} from './day';
import { AHEAD, HOURS, peaks, type PeaksState } from './rules';

/** Any word as a seed. */
const seeded = (word: string) =>
  createRng(
    [...word.padEnd(16, '.')].map((c) => c.charCodeAt(0).toString(16).padStart(2, '0')).join(''),
  );

const make = (players = ['a', 'b'], season: 'summer' | 'autumn' | 'winter' = 'summer', days = 2) =>
  peaks.setup({
    playerIds: players,
    options: { days, season },
    rng: seeded('peaks'),
    now: 0,
  } as Parameters<typeof peaks.setup>[0]);
const send = (
  s: PeaksState,
  id: string,
  moves: number[],
  from = s.moves[id]!.at(-1)!.length,
  now = 1000,
) =>
  peaks.applyAction(
    s,
    id,
    { type: 'moves', board: s.run.done[id]!.length, from, moves },
    seeded('x'),
    now,
  );

describe('the mountains', () => {
  it('stands 28 cards in three peaks, each with two in front but the bottom row', () => {
    expect(SPOTS).toHaveLength(CARDS);
    FRONT.forEach((f, i) => {
      const n = [...Array(CARDS).keys()].filter((j) => f & (1 << j)).length;
      expect(n).toBe(i < 18 ? 2 : 0);
    });
    expect([...Array(CARDS).keys()].filter((i) => isFree(0, i))).toEqual(
      [...Array(10).keys()].map((i) => i + 18),
    );
  });

  it('takes one higher or one lower, and goes round from king to ace', () => {
    const deal: Deal = { cards: Array(CARDS).fill(5) as number[], pack: [13, 4, 9] };
    deal.cards[18] = 1;
    deal.cards[19] = 12;
    const d = start(deal);
    expect(playable(deal, d)).toEqual([18, 19]);
    const a = step(deal, d, 18, 3)!;
    expect(a).toMatchObject({ up: 1, run: 1, points: 1 });
    expect(step(deal, a, 19, 3)).toBeNull();
    const b = step(deal, a, TURN, 3)!;
    expect(b).toMatchObject({ up: 4, run: 0, hour: 1, points: 1 });
    // Each card in a run is worth one more than the last.
    const c = step(deal, b, 20, 3)!;
    expect(c.points).toBe(2);
    expect(step(deal, c, 9, 3)).toBeNull();
  });

  it.each(['summer', 'autumn', 'winter'] as const)(
    'only deals %s days that can be cleared',
    (season) => {
      const rng = seeded(season);
      const hours = HOURS[season];
      const began = performance.now();
      for (let i = 0; i < 12; i++) {
        const deal = makeDeal(hours, (p) => rng.shuffle(p));
        expect(deal.pack).toHaveLength(hours);
        const way = solve(deal, hours)!;
        const d = replay(deal, way, hours);
        expect(cleared(d)).toBe(true);
        expect(d.points).toBeGreaterThan(28 + 50);
      }
      expect((performance.now() - began) / 12).toBeLessThan(400);
    },
  );

  it('finds the longest run', () => {
    const deal: Deal = { cards: Array(CARDS).fill(13) as number[], pack: [5] };
    [6, 7, 8, 4, 3].forEach((r, i) => (deal.cards[18 + i] = r));
    expect(bestRun(deal, start(deal), 1000)).toEqual([18, 19, 20]);
  });
});

describe('a game', () => {
  it('never shows the hours to come beyond the next few', () => {
    const s = make();
    const v = peaks.getPlayerView(s, 'a');
    expect(v.day!.pack).toEqual(s.deals[0]!.pack.slice(0, 1 + AHEAD));
    expect(JSON.stringify(peaks.getTableView(s))).not.toContain('pack');
    const t = send(s, 'a', [TURN, TURN]);
    expect(peaks.getPlayerView(t, 'a').day!.pack).toHaveLength(3 + AHEAD);
    expect(peaks.getPlayerView(t, 'b').day!.pack).toHaveLength(1 + AHEAD);
  });

  it('counts a resend once and refuses a gap or a card that does not fit', () => {
    const s = send(make(), 'a', [TURN]);
    expect(() => send(s, 'a', [TURN], 0)).toThrow('already counted');
    expect(send(s, 'a', [TURN, TURN], 0).moves.a![0]).toEqual([TURN, TURN]);
    expect(() => send(s, 'a', [TURN], 5)).toThrow('missing');
    expect(() => send(s, 'a', [0])).toThrow("doesn't fit");
    expect(() =>
      peaks.applyAction(
        s,
        'a',
        { type: 'moves', board: 1, from: 0, moves: [TURN] },
        seeded('x'),
        1,
      ),
    ).toThrow();
  });

  it('ends a day when the mountains are down or the light is gone', () => {
    let s = make();
    s = send(s, 'a', solve(s.deals[0]!, 24)!);
    expect(s.run.done.a![0]).toMatchObject({ won: true, note: 'All down' });
    expect(s.moves.a).toHaveLength(2);
    s = send(s, 'b', Array(23).fill(TURN) as number[]);
    if (!s.run.done.b!.length) {
      const day = replay(s.deals[0]!, s.moves.b![0]!, 24);
      s = send(s, 'b', bestRun(s.deals[0]!, day, 9999));
    }
    expect(s.run.done.b![0]).toMatchObject({ won: false });
  });

  it('scores more for a longer run and for light to spare', () => {
    const s = make(['a']);
    const way = solve(s.deals[0]!, 24)!;
    const end = replay(s.deals[0]!, way, 24);
    const before = replay(s.deals[0]!, way.slice(0, -1), 24);
    expect(end.points - before.points).toBeGreaterThanOrEqual(1 + 5 * (23 - end.hour));
  });

  it.each(['easy', 'normal', 'hard'] as const)('is played to the end by %s bots', (level) => {
    let s = make(['a', 'b'], 'autumn', 2);
    let now = 0;
    const rng = seeded(level);
    let sends = 0;
    for (let i = 0; i < 6000 && !s.run.over; i++) {
      now += 1500;
      const timer = peaks.nextTimer!(s);
      if (timer && now >= timer.at) {
        s = peaks.onTimer!(s, timer.id, rng, now);
        continue;
      }
      for (const playerId of ['a', 'b']) {
        const view = peaks.getPlayerView(s, playerId);
        const act = peaks.bot!({ view, playerId, now, level, rng } as Parameters<
          NonNullable<typeof peaks.bot>
        >[0]);
        if (act) {
          s = peaks.applyAction(s, playerId, act, rng, now);
          sends++;
        }
      }
    }
    expect(s.run.over).toBe(true);
    expect(sends).toBeLessThan(260);
    const r = peaks.getResult(s)!;
    expect(r.standings?.length).toBe(2);
  });
});
