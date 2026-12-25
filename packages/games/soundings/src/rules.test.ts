import { createRng } from '@jackdaw/engine';
import { describe, expect, it } from 'vitest';
import {
  around,
  deduce,
  depths,
  makeField,
  MOST_GIVEN,
  SIZES,
  spread,
  stuck,
  type SizeName,
} from './field';
import { HULLS, pointsFor, soundings, type SoundingsReveal, type SoundingsState } from './rules';

const rng = createRng(7);
const T0 = 1_000_000;
const names = Object.keys(SIZES) as SizeName[];
const start = (ids: string[], charts = 1, size: SizeName = 'cove', seed = 3): SoundingsState =>
  soundings.setup({
    playerIds: ids,
    options: { charts, size },
    rng: createRng(seed),
    now: T0,
  });
const open = (s: SoundingsState, id: string, cells: number[], at = T0 + 5_000) =>
  soundings.applyAction(s, id, { type: 'open', board: s.run.done[id]!.length, cells }, rng, at);
const safeOf = (s: SoundingsState, id: string) => {
  const n = s.run.done[id]!.length;
  const d = depths(SIZES[s.size], s.fields[n]!);
  return d.flatMap((v, i) => (v >= 0 && !s.logs[id]![n]!.open.includes(i) ? [i] : []));
};
const finish = (s0: SoundingsState, id: string) => {
  let s = s0;
  const n = s.run.done[id]!.length;
  while (s.run.done[id]!.length === n) s = open(s, id, safeOf(s, id).slice(0, 1));
  return s;
};

describe('the last board', () => {
  it('stays up for its ending before the results, won or lost', () => {
    const won = finish(start(['wren']), 'wren');
    let lost = start(['wren']);
    const mines = lost.fields[0]!;
    const under = depths(SIZES.cove, mines).flatMap((d, i) => (d < 0 ? [i] : []));
    for (const c of under.slice(0, HULLS)) lost = open(lost, 'wren', [c]);
    for (const s of [won, lost]) {
      expect(s.run.over).toBe(true);
      expect(soundings.getResult(s)).toBeNull();
      const timer = soundings.nextTimer!(s)!;
      expect(soundings.onTimer!(s, timer.id, rng, timer.at - 1)).toBe(s);
      const after = soundings.onTimer!(s, timer.id, rng, timer.at);
      expect(soundings.getResult(after)).not.toBeNull();
      expect(soundings.nextTimer!(after)).toBeNull();
    }
  });
});

describe('the field', () => {
  it('never needs a guess, at any size', () => {
    for (const name of names) {
      const r = createRng(11);
      for (let i = 0; i < 40; i++) {
        const f = makeField(SIZES[name], () => r.next());
        expect(new Set(f.mines).size).toBe(SIZES[name].mines);
        expect(depths(SIZES[name], f)[f.start]).toBe(0);
        expect(stuck(SIZES[name], f)).toBe(0);
        const water = SIZES[name].cols * SIZES[name].rows - SIZES[name].mines;
        const given = spread(SIZES[name], depths(SIZES[name], f), new Set(), f.start).length;
        expect(given / water).toBeLessThanOrEqual(MOST_GIVEN);
      }
    }
  });

  it('only ever deduces what is true', () => {
    const r = createRng(5);
    for (let k = 0; k < 150; k++) {
      const size = SIZES.bay;
      const all = r.shuffle(Array.from({ length: size.cols * size.rows }, (_, i) => i));
      const f = { start: 0, mines: all.slice(0, size.mines) };
      const depth = depths(size, f);
      const shown = depth.map((d) => (r.next() < 0.45 && d >= 0 ? d : null));
      const { safe, mines } = deduce(size, shown);
      expect(safe.filter((i) => depth[i]! < 0)).toEqual([]);
      expect(mines.filter((i) => depth[i]! >= 0)).toEqual([]);
    }
  });

  it('opens open water all at once, up to the numbers', () => {
    const size = { cols: 4, rows: 3, mines: 1 };
    const f = { start: 0, mines: [3] };
    expect(spread(size, depths(size, f), new Set(), 0).sort((a, b) => a - b)).toEqual([
      0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11,
    ]);
    expect(around(size)[0]).toEqual([1, 4, 5]);
  });
});

describe('soundings', () => {
  it('starts everyone with the same water open', () => {
    const s = start(['a', 'b']);
    expect(s.logs.a).toEqual(s.logs.b);
    expect(s.logs.a![0]!.open.length).toBeGreaterThan(8);
  });

  it('is worth five points, and two less for each mine hit', () => {
    expect([0, 1, 2, HULLS].map(pointsFor)).toEqual([5, 3, 1, 0]);
    let s = start(['a', 'b'], 2);
    s = finish(s, 'a');
    expect(s.run.done.a![0]).toMatchObject({ won: true, points: 5, note: 'Clean' });
    s = open(s, 'a', [s.fields[1]!.mines[0]!]);
    s = finish(s, 'a');
    expect(s.run.done.a![1]).toMatchObject({ won: true, points: 3, note: '1 mine' });
    expect(s.run.closesAt).not.toBeNull();
    const { charts } = soundings.partialResult!(s)!.reveal as SoundingsReveal;
    expect(charts.map((c) => c.hits)).toEqual([{ a: 0 }, { a: 1 }]);
  });

  it('sinks on the third mine, and only then shows the rest', () => {
    let s = start(['a']);
    const [x, y, z, hidden] = s.fields[0]!.mines as [number, number, number, number];
    s = open(open(s, 'a', [x]), 'a', [y]);
    const mid = soundings.getPlayerView(s, 'a').chart!;
    expect(mid.cells[x]).toBe(-1);
    expect(mid.cells[hidden]).toBeNull();
    s = open(s, 'a', [z]);
    expect(s.run.done.a![0]).toMatchObject({ won: false, points: 0, note: 'Lost' });
    expect(soundings.getPlayerView(s, 'a').last!.cells[hidden]).toBe(-1);
  });

  it('stops a handful of taps at the first mine', () => {
    const s = start(['a']);
    const safe = safeOf(s, 'a')[0]!;
    const next = open(s, 'a', [s.fields[0]!.mines[0]!, safe]);
    expect(next.logs.a![0]!.hits).toHaveLength(1);
    expect(next.logs.a![0]!.open).not.toContain(safe);
  });

  it("never tells anyone where the mines are, or which squares somebody else's opened", () => {
    const s = open(start(['a', 'b'], 2), 'a', [safeOf(start(['a', 'b'], 2), 'a')[0]!]);
    expect(Object.keys(soundings.getTableView(s)).sort()).toEqual(['progress', 'run']);
    expect(Object.keys(soundings.getTableView(s).progress.a!).sort()).toEqual([
      'hits',
      'of',
      'open',
    ]);
    const v = soundings.getPlayerView(s, 'b');
    expect(v.chart!.cells.filter((c) => c === -1)).toEqual([]);
    expect(JSON.stringify(v)).not.toContain('"fields"');
    expect(v.chart!.cells.filter((c) => c !== null)).toHaveLength(s.logs.b![0]!.open.length);
  });

  it('refuses squares already open, off the chart, or on a finished chart', () => {
    const s = start(['a', 'b'], 2);
    expect(() => open(s, 'a', [s.fields[0]!.start])).toThrow(/already open/);
    expect(() => open(s, 'a', [63])).toThrow(/off the board/);
    const on = finish(s, 'a');
    expect(() =>
      soundings.applyAction(on, 'a', { type: 'open', board: 0, cells: [1] }, rng, T0),
    ).toThrow(/already counted/);
  });

  it('bots finish at every level, and sharper ones hit fewer mines', () => {
    const hits = { easy: 0, normal: 0, hard: 0 };
    for (const level of ['easy', 'normal', 'hard'] as const)
      for (let seed = 1; seed <= 14; seed++) {
        const r = createRng(seed);
        let s = start(['a'], 2, 'bay', seed);
        let now = T0;
        for (let i = 0; i < 3000 && !s.run.over; i++) {
          now += 1500;
          const action = soundings.bot!({
            view: soundings.getPlayerView(s, 'a'),
            playerId: 'a',
            now,
            level,
            rng: r,
          } as never) as never;
          if (action) s = soundings.applyAction(s, 'a', action, r, now);
        }
        expect(s.run.over).toBe(true);
        hits[level] += s.logs.a!.reduce((n, l) => n + l.hits.length, 0);
      }
    expect(hits.hard).toBeLessThan(hits.normal);
    expect(hits.normal).toBeLessThan(hits.easy);
  });
});
