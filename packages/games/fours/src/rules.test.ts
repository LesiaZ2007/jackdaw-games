import { createRng } from '@jackdaw/engine';
import { describe, expect, it } from 'vitest';
import { PUZZLES } from './bank';
import { fours, MISTAKES, type FoursState } from './rules';

const rng = createRng(5);
const T0 = 1_000_000;
const start = (ids: string[], boards = 2, hints = true): FoursState =>
  fours.setup({ playerIds: ids, options: { boards, hints }, rng: createRng(9), now: T0 });
const group = (s: FoursState, id: string, kind: number) => {
  const c = s.cabinets[s.run.done[id]!.length]!;
  return c.kind.flatMap((k, i) => (k === kind ? [i] : []));
};
const pick = (s: FoursState, id: string, drawers: number[], at = T0 + 5000) => {
  const board = s.run.done[id]!.length;
  const turn = s.tries[id]![board]?.length ?? 0;
  return fours.applyAction(s, id, { type: 'group', board, turn, drawers }, rng, at);
};
/** Four that don't belong: three of one group and one of another. */
const wrong = (s: FoursState, id: string, n: number) => {
  const a = group(s, id, 0);
  const b = group(s, id, 1);
  return [...a.slice(0, 3), b[n]!];
};

describe('the puzzle book', () => {
  it('has forty puzzles of sixteen different words', () => {
    expect(PUZZLES.length).toBe(40);
    for (const p of PUZZLES) {
      expect(p.groups).toHaveLength(4);
      for (const g of p.groups) expect(g.words, g.name).toHaveLength(4);
      expect(new Set(p.groups.flatMap((g) => g.words.map((w) => w.toLowerCase()))).size).toBe(16);
      for (const g of p.groups) for (const w of g.words) expect(w.length).toBeLessThanOrEqual(12);
    }
    const names = PUZZLES.flatMap((p) => p.groups.map((g) => g.name));
    expect(names.filter((n) => !n.trim())).toEqual([]);
  });

  it('has only one way to split each, even counting the decoys', () => {
    for (const p of PUZZLES) {
      const words = p.groups.flatMap((g, k) => g.words.map((w) => ({ w, can: [k] })));
      for (const [w, k] of Object.entries(p.also)) words.find((x) => x.w === w)!.can.push(k);
      let ways = 0;
      const room = [4, 4, 4, 4];
      const fill = (i: number) => {
        if (i === words.length) return void ways++;
        for (const k of words[i]!.can)
          if (room[k]!) {
            room[k]!--;
            fill(i + 1);
            room[k]!++;
          }
      };
      fill(0);
      expect(ways, p.groups[0]!.name).toBe(1);
    }
  });
});

describe('four of a kind', () => {
  it('finds groups, gives the last one free, and scores what is left', () => {
    let s = start(['a', 'b']);
    s = pick(s, 'a', wrong(s, 'a', 0));
    expect(fours.getPlayerView(s, 'a').cabinet!.miss).toMatchObject({ near: true });
    for (const k of [0, 1, 2]) s = pick(s, 'a', group(s, 'a', k));
    expect(s.run.done.a).toMatchObject([{ won: true, points: 4 + MISTAKES - 1 }]);
    expect(fours.getPlayerView(s, 'a').previous!.groups).toHaveLength(4);
    expect(fours.getPlayerView(s, 'a').board).toBe(1);
  });

  it('ends a cabinet at the fourth mistake and shows the groups', () => {
    let s = start(['a']);
    for (let i = 0; i < 4; i++) s = pick(s, 'a', wrong(s, 'a', i));
    expect(s.run.done.a).toMatchObject([{ won: false, points: 0 }]);
    expect(fours.getPlayerView(s, 'a').previous!.groups.every((g) => !g.mine)).toBe(true);
  });

  it('refuses repeats, sorted drawers and resends', () => {
    let s = start(['a']);
    s = pick(s, 'a', wrong(s, 'a', 0));
    expect(() => pick(s, 'a', wrong(s, 'a', 0).reverse())).toThrow(/already tried/);
    s = pick(s, 'a', group(s, 'a', 2));
    expect(() => pick(s, 'a', group(s, 'a', 2))).toThrow(/already sorted/);
    expect(() =>
      fours.applyAction(
        s,
        'a',
        { type: 'group', board: 0, turn: 0, drawers: group(s, 'a', 1) },
        rng,
        T0,
      ),
    ).toThrow(/already counted/);
    expect(
      fours.actionSchema.safeParse({ type: 'group', board: 0, turn: 0, drawers: [1, 1, 2, 3] })
        .success,
    ).toBe(false);
  });

  it('keeps group names and other players’ words secret', () => {
    let s = start(['a', 'b']);
    s = pick(s, 'a', group(s, 'a', 1));
    const names = s.cabinets[0]!.names;
    const table = JSON.stringify(fours.getTableView(s));
    const a = JSON.stringify(fours.getPlayerView(s, 'a'));
    const b = JSON.stringify(fours.getPlayerView(s, 'b'));
    names.forEach((n, k) => {
      expect(table).not.toContain(n);
      expect(b).not.toContain(n);
      if (k === 1) expect(a).toContain(n);
      else expect(a).not.toContain(n);
    });
    for (const w of s.cabinets[1]!.words) expect(a).not.toContain(`"${w}"`);
    expect(JSON.parse(a)).not.toHaveProperty('cabinet.kind');
    const quiet = pick(start(['a'], 1, false), 'a', wrong(start(['a'], 1, false), 'a', 0));
    expect(fours.getPlayerView(quiet, 'a').cabinet!.miss!.near).toBe(false);
  });

  it('bots finish at every level', () => {
    for (let seed = 0; seed < 30; seed++) {
      const level = (['easy', 'normal', 'hard'] as const)[seed % 3]!;
      let s = start(['a', 'b'], 3);
      const r = createRng(seed);
      let now = T0;
      for (let i = 0; i < 5000 && !s.run.over; i++) {
        now += 1500;
        for (const id of ['a', 'b']) {
          const action = fours.bot!({
            playerId: id,
            playerIds: ['a', 'b'],
            view: fours.getPlayerView(s, id),
            tableView: fours.getTableView(s),
            rng: r,
            now,
            level,
          });
          // A refused try would bench the bot, so none may be (a repeated slip, say).
          if (action) s = fours.applyAction(s, id, action, r, now);
        }
        const t = fours.nextTimer!(s);
        if (t && now >= t.at) s = fours.onTimer!(s, t.id, r, now);
      }
      expect(s.run.over).toBe(true);
      expect(fours.getResult(s)!.standings).toHaveLength(2);
    }
  });
});
