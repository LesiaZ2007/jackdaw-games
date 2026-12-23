import { createRng, type Rng } from '@jackdaw/engine';
import { describe, expect, it } from 'vitest';
import { buildMemory } from './bot';
import { FISH, FISH_BY_RANK } from './fish';
import { gofish, handSizeFor, TOTAL_BOOKS, type GoFishState } from './rules';

const seeded = (word: string): Rng =>
  createRng(
    [...word.padEnd(16, '.')].map((c) => c.charCodeAt(0).toString(16).padStart(2, '0')).join(''),
  );

const setup = (playerIds: string[], seed = 'gofish'): GoFishState =>
  gofish.setup({
    playerIds,
    options: {},
    rng: seeded(seed),
    now: 0,
  } as Parameters<typeof gofish.setup>[0]);

describe('Go Fish bots', () => {
  it('remember the whole game when no window is given', () => {
    const base = gofish.getPlayerView(setup(['a', 'b', 'c']), 'a');
    const entry = { got: 0, fishedMatch: false, booksMade: [] };
    const view = {
      ...base,
      log: [
        { ...entry, seq: 1, asker: 'b', target: 'c', rank: '7' },
        { ...entry, seq: 2, asker: 'c', target: 'b', rank: '9' },
      ],
    } as unknown as Parameters<typeof buildMemory>[0];
    expect(buildMemory(view, 0).holds.b!.has('7')).toBe(true);
    expect(buildMemory(view, 1).holds.b!.has('7')).toBe(false);
  });
});

describe('Go Fish rules', () => {
  it('defines 13 distinct fish species', () => {
    expect(FISH).toHaveLength(13);
    expect(new Set(FISH.map((f) => f.slug)).size).toBe(13);
    expect(new Set(FISH.map((f) => f.rank)).size).toBe(13);
    expect(FISH_BY_RANK.K.slug).toBe('swordfish');
  });

  it('deals 7 cards for 2-3 players and 5 cards for 4-6 players', () => {
    expect(handSizeFor(2)).toBe(7);
    expect(handSizeFor(3)).toBe(7);
    expect(handSizeFor(4)).toBe(5);
    expect(handSizeFor(6)).toBe(5);

    const s2 = setup(['a', 'b']);
    expect(
      s2.hands.a!.length +
        s2.hands.b!.length +
        s2.pond.length +
        Object.values(s2.books).flat().length * 4,
    ).toBe(52);
    expect(s2.hands.a!.length).toBe(7);

    const s5 = setup(['a', 'b', 'c', 'd', 'e']);
    expect(s5.hands.a!.length).toBe(5);
    expect(s5.pond.length).toBe(27);
  });

  it('transfers all cards of the asked rank and lets the asker go again', () => {
    const s: GoFishState = {
      ids: ['a', 'b'],
      turn: 'a',
      turnSeq: 0,
      hands: {
        a: ['7c', '2d'],
        b: ['7d', '7h', '9s'],
      },
      pond: ['3c', '4d'],
      books: { a: [], b: [] },
      log: [],
      over: false,
      streak: { id: 'a', count: 0, bestId: 'a', bestCount: 0 },
    };

    const next = gofish.applyAction(
      s,
      'a',
      { type: 'ask', turnSeq: 0, target: 'b', rank: '7' },
      seeded('x'),
      100,
    );
    expect(next.turn).toBe('a');
    expect(next.hands.a).toEqual(['2d', '7c', '7d', '7h']);
    expect(next.hands.b).toEqual(['9s']);
    expect(next.log[0]).toMatchObject({
      got: 2,
      fished: false,
      fishedMatch: false,
      again: true,
      booksMade: [],
    });
  });

  it('draws from the pond on a miss, going again only if the drawn card matches', () => {
    const base: GoFishState = {
      ids: ['a', 'b'],
      turn: 'a',
      turnSeq: 0,
      hands: { a: ['7c'], b: ['9s'] },
      pond: ['7h'],
      books: { a: [], b: [] },
      log: [],
      over: false,
      streak: { id: 'a', count: 0, bestId: 'a', bestCount: 0 },
    };

    const lucky = gofish.applyAction(
      base,
      'a',
      { type: 'ask', turnSeq: 0, target: 'b', rank: '7' },
      seeded('x'),
      100,
    );
    expect(lucky.turn).toBe('a');
    expect(lucky.log[0]).toMatchObject({ got: 0, fished: true, fishedMatch: true, again: true });

    const miss: GoFishState = { ...base, pond: ['3s'] };
    const unlucky = gofish.applyAction(
      miss,
      'a',
      { type: 'ask', turnSeq: 0, target: 'b', rank: '7' },
      seeded('x'),
      100,
    );
    expect(unlucky.turn).toBe('b');
    expect(unlucky.hands.a).toEqual(['3s', '7c']);
    expect(unlucky.log[0]).toMatchObject({
      got: 0,
      fished: true,
      fishedMatch: false,
      again: false,
    });
  });

  it('lays down a book immediately and refills an empty hand from the pond', () => {
    const s: GoFishState = {
      ids: ['a', 'b'],
      turn: 'a',
      turnSeq: 0,
      hands: { a: ['7c', '7d', '7h'], b: ['7s'] },
      pond: ['2c', '3d'],
      books: { a: [], b: [] },
      log: [],
      over: false,
      streak: { id: 'a', count: 0, bestId: 'a', bestCount: 0 },
    };

    const next = gofish.applyAction(
      s,
      'a',
      { type: 'ask', turnSeq: 0, target: 'b', rank: '7' },
      seeded('x'),
      100,
    );
    expect(next.books.a).toEqual(['7']);
    expect(next.hands.a).toEqual(['3d']);
    expect(next.hands.b).toEqual(['2c']);
    expect(next.turn).toBe('a');
    expect(next.log[0]!.booksMade).toEqual(['7']);
  });

  it('rejects illegal moves and stale turn numbers', () => {
    const s = setup(['a', 'b']);
    expect(() =>
      gofish.applyAction(
        s,
        'b',
        { type: 'ask', turnSeq: 0, target: 'a', rank: '7' },
        seeded('x'),
        1,
      ),
    ).toThrow();
    expect(() =>
      gofish.applyAction(
        s,
        'a',
        { type: 'ask', turnSeq: 0, target: 'a', rank: '7' },
        seeded('x'),
        1,
      ),
    ).toThrow();
    const unheld = (
      ['A', '2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K'] as const
    ).find((r) => !s.hands.a!.some((c) => c[0] === r))!;
    expect(() =>
      gofish.applyAction(
        s,
        'a',
        { type: 'ask', turnSeq: 0, target: 'b', rank: unheld },
        seeded('x'),
        1,
      ),
    ).toThrow();
    expect(() =>
      gofish.applyAction(
        s,
        'a',
        { type: 'ask', turnSeq: 1, target: 'b', rank: s.hands.a![0]![0] as '7' },
        seeded('x'),
        1,
      ),
    ).toThrow();
  });

  it('never leaks other hands or the pond in player/table views or the public log', () => {
    let s = setup(['a', 'b', 'c'], 'leak-check');
    const rng = seeded('leak-run');
    for (let step = 0; step < 30 && !s.over; step++) {
      const table = gofish.getTableView(s);
      const tableJson = JSON.stringify(table);
      expect(table).not.toHaveProperty('hands');
      expect(table).not.toHaveProperty('pond');
      // No specific card code (rank+suit) should appear anywhere in the table view.
      expect(tableJson).not.toMatch(/"[2-9TJQKA][cdsh]"/);

      const pv = gofish.getPlayerView(s, 'a');
      expect(pv).not.toHaveProperty('hands');
      expect(pv).not.toHaveProperty('pond');
      expect(pv.hand.length).toBe(s.hands.a!.length);
      for (const secretCard of [...s.hands.b!, ...s.hands.c!, ...s.pond]) {
        expect(pv.hand).not.toContain(secretCard);
      }
      // Log entries must not contain secret drawn card codes.
      expect(JSON.stringify(pv.log)).not.toMatch(/"[2-9TJQKA][cdsh]"/);

      const view = gofish.getPlayerView(s, s.turn);
      const act = gofish.bot!({
        view,
        playerId: s.turn,
        now: step * 1000,
        level: 'hard',
        rng,
      } as Parameters<NonNullable<typeof gofish.bot>>[0]);
      if (!act) break;
      s = gofish.applyAction(s, s.turn, act, rng, step * 1000);
    }
  });

  it.each([
    [2, 'easy'],
    [3, 'normal'],
    [4, 'hard'],
    [6, 'hard'],
  ] as const)('simulates %d-player %s bots cleanly to 13 books', (count, level) => {
    const ids = Array.from({ length: count }, (_, i) => `p${i + 1}`);
    let s = setup(ids, `sim-${count}-${level}`);
    const rng = seeded(`play-${count}-${level}`);
    let turns = 0;
    while (!s.over && turns < 400) {
      const view = gofish.getPlayerView(s, s.turn);
      const act = gofish.bot!({
        view,
        playerId: s.turn,
        now: turns * 1000,
        level,
        rng,
      } as Parameters<NonNullable<typeof gofish.bot>>[0]);
      expect(act).not.toBeNull();
      s = gofish.applyAction(s, s.turn, act!, rng, turns * 1000);
      turns++;
    }
    expect(s.over).toBe(true);
    const total = Object.values(s.books).reduce((n, b) => n + b.length, 0);
    expect(total).toBe(TOTAL_BOOKS);
    expect(s.pond).toHaveLength(0);
    for (const id of ids) expect(s.hands[id]).toHaveLength(0);
    const res = gofish.getResult(s)!;
    expect(res.winners.length).toBeGreaterThanOrEqual(1);
    expect(res.standings).toHaveLength(count);
    expect(res.story).toBeDefined();
  });
});

describe('the score chart', () => {
  it('starts from books that were dealt whole', () => {
    const s = setup(['a', 'b']);
    const done = { ...s, over: true, books: { a: ['A'], b: [] } } as GoFishState;
    const asked: GoFishState = {
      ...done,
      books: { a: ['A'], b: ['2'] },
      log: [
        {
          seq: 1,
          asker: 'b',
          target: 'a',
          rank: '2',
          got: 1,
          fished: false,
          fishedMatch: false,
          booksMade: ['2'],
        },
      ] as GoFishState['log'],
    };
    const chart = gofish.getResult(asked)!.story!.charts![0]! as unknown as {
      series: { playerId: string; points: number[] }[];
    };
    const points = Object.fromEntries(chart.series.map((x) => [x.playerId, x.points]));
    expect(points).toEqual({ a: [1, 1], b: [0, 1] });
  });
});

describe('everybody level', () => {
  it('is a draw with no winners', () => {
    const s: GoFishState = { ...setup(['a', 'b']), over: true, books: { a: ['A'], b: ['2'] } };
    const res = gofish.getResult(s)!;
    expect(res.winners).toEqual([]);
    expect(res.standings!.every((x) => x.outcome === 'draw')).toBe(true);
  });
});
