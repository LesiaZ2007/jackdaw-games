import { createRng, type BotLevel } from '@jackdaw/engine';
import { describe, expect, it } from 'vitest';
import { dominoes, type DominoAction, type DominoOptions, type DominoState } from './rules';
import { endCount, fits, fivesFor, lay, pipsOf, SET, type Laid, type Tile } from './tiles';

const IDS = ['a', 'b', 'c', 'd'];
const start = (n: number, options: Partial<DominoOptions> = {}, seed = 1) =>
  dominoes.setup({
    playerIds: IDS.slice(0, n),
    options: { rules: 'draw', target: '100', partners: false, ...options },
    rng: createRng(seed),
    now: 0,
  });
const rng = createRng(5);
const act = (s: DominoState, id: string, a: DominoAction) => dominoes.applyAction(s, id, a, rng, 0);
const play = (
  s: DominoState,
  id: string,
  tile: [number, number],
  end: 'left' | 'right' = 'right',
) => act(s, id, { type: 'play', ply: s.ply, tile, end });
const line = (...t: [number, number][]): Laid[] =>
  t.map(([a, b]) => ({ a, b, by: 'a', end: 'right' as const }));
const rig = (
  s: DominoState,
  hands: Record<string, Tile[]>,
  more: Partial<DominoState> = {},
): DominoState => ({ ...s, hands, yard: [], turn: 'a', ...more });

describe('tiles', () => {
  it('has 28 different tiles', () => {
    expect(new Set(SET.map(String)).size).toBe(28);
  });
  it('turns a tile so the matching halves touch', () => {
    const l = line([2, 5]);
    expect(lay(l, [3, 5], 'right', 'a').at(-1)).toMatchObject({ a: 5, b: 3 });
    expect(lay(l, [2, 6], 'left', 'a')[0]).toMatchObject({ a: 6, b: 2 });
    expect(fits(l, [2, 5])).toEqual(['left', 'right']);
    expect(fits(l, [3, 4])).toEqual([]);
  });
  it('counts doubles twice at the ends', () => {
    expect(endCount(line([5, 5]))).toBe(10);
    expect(endCount(line([5, 5], [5, 0]))).toBe(10);
    expect(endCount(line([4, 1], [1, 6]))).toBe(10);
    expect(fivesFor(line([4, 1], [1, 3]))).toBe(0);
    expect(fivesFor(line([5, 1], [1, 5], [5, 5]))).toBe(15);
  });
});

describe('dealing', () => {
  it.each([
    [2, 'draw', 7, 14],
    [3, 'draw', 5, 13],
    [4, 'draw', 5, 8],
    [4, 'block', 7, 0],
  ] as const)('%i players, %s: %i each, %i left', (n, rules, each, yard) => {
    const s = start(n, { rules });
    for (const id of s.ids) expect(s.hands[id]).toHaveLength(each);
    expect(s.yard).toHaveLength(yard);
  });
  it('the highest double leads the first hand', () => {
    const s = start(4, { rules: 'block' });
    expect(s.hands[s.turn]!.some((t) => t[0] === 6 && t[1] === 6)).toBe(true);
  });
  it('partners needs four', () => {
    const o = { ...start(2).options, partners: true };
    expect(dominoes.validateOptions!(o, 3)).toBeTruthy();
    expect(dominoes.validateOptions!(o, 4)).toBeNull();
  });
});

describe('play', () => {
  it('skips a player who cannot move and has nothing to draw', () => {
    const s = rig(start(3), {
      a: [
        [1, 2],
        [2, 3],
      ],
      b: [[5, 5]],
      c: [[2, 6]],
    });
    const n = play(s, 'a', [1, 2]);
    expect(n.turn).toBe('c');
    expect(n.note).toMatchObject({ kind: 'play', skipped: ['b'] });
    expect(n.lacks.b).toEqual([1, 2]);
  });
  it('draws until something fits, then plays on', () => {
    const s = rig(
      start(2),
      { a: [[1, 1]], b: [[5, 5]] },
      {
        line: line([2, 3]),
        yard: [
          [4, 4],
          [0, 0],
          [3, 6],
          [1, 3],
        ],
      },
    );
    const n = act(s, 'a', { type: 'draw', ply: s.ply });
    expect(n.hands.a).toEqual([
      [1, 1],
      [4, 4],
      [0, 0],
      [3, 6],
    ]);
    expect(n.yard).toHaveLength(1);
    expect(n.turn).toBe('a');
    expect(() => act(n, 'a', { type: 'draw', ply: n.ply })).toThrow('fits');
  });
  it('going out scores what the others hold', () => {
    const s = rig(start(3), {
      a: [[1, 2]],
      b: [[5, 5]],
      c: [
        [2, 6],
        [0, 1],
      ],
    });
    const n = play(s, 'a', [1, 2]);
    expect(n.scores).toEqual([19, 0, 0]);
    expect(n.log[0]).toMatchObject({ side: 0, by: 'a', blocked: false, points: 19 });
    expect(n.pauseUntil).toBeGreaterThan(0);
    const next = act(n, 'b', { type: 'next', hand: 0 });
    expect(next).toMatchObject({ hand: 1, turn: 'a', line: [], pauseUntil: null });
    expect(() => act(next, 'c', { type: 'next', hand: 0 })).toThrow('started');
  });
  it('a blocked line goes to the lightest hand, less its own pips', () => {
    const s = rig(start(2), {
      a: [
        [1, 2],
        [0, 0],
      ],
      b: [[5, 5]],
    });
    // 1-2 leaves ones and twos open; nobody has either.
    const n = play(s, 'a', [1, 2]);
    expect(n.log[0]).toMatchObject({ blocked: true, by: 'a', points: 10 });
  });
  it('a tied block scores nothing', () => {
    const s = rig(start(2), {
      a: [
        [1, 2],
        [4, 6],
      ],
      b: [[5, 5]],
    });
    expect(play(s, 'a', [1, 2]).log[0]).toMatchObject({ side: null, by: null, points: 0 });
  });
  it('partners share the score and only count the other side', () => {
    const s = rig(start(4, { partners: true }), {
      a: [[1, 2]],
      b: [[5, 5]],
      c: [[6, 6]],
      d: [[0, 1]],
    });
    expect(play(s, 'a', [1, 2]).scores).toEqual([11, 0]);
  });
  it('All Fives scores the ends and can win mid-hand', () => {
    const s = rig(
      start(2, { rules: 'fives', target: '50' }),
      {
        a: [
          [4, 6],
          [0, 0],
        ],
        b: [[5, 5]],
      },
      { scores: [40, 0], line: line([4, 1], [1, 4]) },
    );
    const n = play(s, 'a', [4, 6]);
    expect(n.scores[0]).toBe(50);
    expect(n.done).toBe(true);
    expect(dominoes.getResult(n)?.winners).toEqual(['a']);
  });
  it('refuses tiles that are not held or do not fit, and old moves', () => {
    const s = rig(start(2), { a: [[1, 2]], b: [[5, 5]] }, { line: line([3, 4]) });
    expect(() => play(s, 'a', [5, 5])).toThrow("don't have");
    expect(() => play(s, 'a', [1, 2])).toThrow("doesn't fit");
    expect(() => play(s, 'b', [5, 5])).toThrow('turn');
    expect(() => act(s, 'a', { type: 'play', ply: s.ply + 1, tile: [1, 2], end: 'left' })).toThrow(
      'turn',
    );
  });
});

describe('secrets', () => {
  it('never shows another hand or the boneyard until the hand ends', () => {
    const s = start(3);
    const t = dominoes.getTableView(s) as unknown as Record<string, unknown>;
    expect(t.hands).toBeUndefined();
    expect(t.yard).toBe(13);
    expect(t.mine).toBeUndefined();
    const v = dominoes.getPlayerView(s, 'b');
    expect(v.mine).toEqual(s.hands.b);
    const { mine: _mine, ...rest } = v;
    expect(rest).toEqual(t);
    expect(rest.log).toEqual([]);
  });
});

function simulate(n: number, options: Partial<DominoOptions>, levels: BotLevel[], seed: number) {
  const r = createRng(seed);
  let s = start(n, options, seed);
  for (let i = 0; i < 6000; i++) {
    const res = dominoes.getResult(s);
    if (res) return { s, res };
    if (s.pauseUntil) {
      s = dominoes.onTimer!(s, dominoes.nextTimer!(s)!.id, r, s.pauseUntil);
      continue;
    }
    const id = s.turn;
    const a = dominoes.bot!({
      view: dominoes.getPlayerView(s, id),
      tableView: dominoes.getTableView(s),
      playerId: id,
      level: levels[s.ids.indexOf(id) % levels.length]!,
      rng: r,
    } as Parameters<NonNullable<typeof dominoes.bot>>[0]);
    s = dominoes.applyAction(s, id, a!, r, 0);
    const held = s.ids.reduce((k, x) => k + s.hands[x]!.length, 0);
    expect(held + s.yard.length + s.line.length).toBe(28);
    for (let k = 1; k < s.line.length; k++) expect(s.line[k]!.a).toBe(s.line[k - 1]!.b);
  }
  throw new Error('never ended');
}

describe('whole games', () => {
  it.each([
    [2, {}],
    [3, { rules: 'block' }],
    [4, { rules: 'fives' }],
    [4, { rules: 'block', partners: true, target: '150' }],
  ] as [number, Partial<DominoOptions>][])('%i players %o finish', (n, o) => {
    for (let seed = 1; seed < 12; seed++) {
      const { s, res } = simulate(n, o, ['hard', 'normal', 'easy'], seed);
      expect(res.winners.length).toBe(o.partners ? 2 : 1);
      expect(res.standings).toHaveLength(n);
      for (const h of s.log) if (!h.blocked) expect(pipsOf(h.hands[h.by!]!)).toBe(0);
    }
  });
  it('hard beats easy more often than not', () => {
    let won = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const flip = seed % 2 === 0;
      const { res } = simulate(2, {}, flip ? ['easy', 'hard'] : ['hard', 'easy'], seed);
      if (res.winners[0] === (flip ? 'b' : 'a')) won++;
    }
    expect(won).toBeGreaterThan(36);
  });
});

it('a game won on a count mid-hand shows those points in the chart', () => {
  const { s, res } = Array.from({ length: 40 }, (_, seed) =>
    simulate(2, { rules: 'fives' }, ['hard', 'hard'], seed + 1),
  ).find(({ s }) => (s.log.at(-1)?.scores ?? []).join() !== s.scores.join())!;
  const line = res.story!.charts![0]!.series.find((x) => x.playerId === res.winners[0])!;
  expect(line.points.at(-1)).toBe(Math.max(...s.scores));
});
