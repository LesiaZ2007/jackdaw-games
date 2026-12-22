import { createRng } from '@jackdaw/engine';
import { describe, expect, it } from 'vitest';
import { BANK, phrasesOf } from './bank';
import { CROWS, pointsFor, scarecrow, type ScarecrowState } from './rules';

const rng = createRng(7);
const T0 = 1_000_000;
const start = (ids: string[], texts: string[]): ScarecrowState => ({
  ...scarecrow.setup({
    playerIds: ids,
    options: { from: 'list', turns: 1, phrases: texts.length, kind: 'any' },
    rng: createRng(3),
    now: T0,
  }),
  phrases: texts.map((text) => ({ text, kind: 'home' })),
});
const say = (s: ScarecrowState, id: string, letters: string, at = T0 + 5_000) =>
  [...letters].reduce(
    (now, letter) =>
      scarecrow.applyAction(
        now,
        id,
        { type: 'letter', board: now.run.done[id]!.length, letter },
        rng,
        at,
      ),
    s,
  );

describe('the bank', () => {
  const all = phrasesOf('any').map((p) => p.text);
  it('has only phrases that fit a phone, each once, with ten or more of every kind', () => {
    expect(all.filter((t) => !/^[a-z]+( [a-z]+)*$/.test(t))).toEqual([]);
    expect(all.filter((t) => t.length > 24 || t.split(' ').some((w) => w.length > 13))).toEqual([]);
    expect(new Set(all).size).toBe(all.length);
    for (const list of Object.values(BANK)) expect(list.length).toBeGreaterThan(30);
  });
});

describe('scarecrow', () => {
  it('fills every place a letter goes and counts a crow for each wrong one', () => {
    const s = say(start(['a', 'b'], ['bunk bed', 'teapot']), 'a', 'bxz');
    const v = scarecrow.getPlayerView(s, 'a');
    expect(v.phrase!.words).toEqual([
      ['b', null, null, null],
      ['b', null, null],
    ]);
    expect(v.phrase).toMatchObject({ hits: ['b'], misses: ['x', 'z'] });
    expect(v.progress.a).toEqual({
      filled: [
        [true, false, false, false],
        [true, false, false],
      ],
      crows: 2,
    });
  });

  it('is worth a point for the phrase and one for each crow that could still have come', () => {
    let s = say(start(['a', 'b'], ['bunk bed', 'teapot']), 'a', 'xbunked');
    expect(s.run.done.a![0]).toMatchObject({ won: true, points: 6 });
    s = say(s, 'a', 'teapo');
    expect(s.run.done.a![1]).toMatchObject({ won: true, points: 7 });
    expect(s.run.closesAt).toBe(T0 + 5_000 + 90_000);
    expect([0, 6, CROWS].map(pointsFor)).toEqual([7, 1, 0]);
  });

  it('is lost at the seventh crow, and only then shows the phrase', () => {
    let s = say(start(['a'], ['teapot', 'bunk bed']), 'a', 'zxqwyj');
    expect(JSON.stringify(scarecrow.getPlayerView(s, 'a'))).not.toContain('teapot');
    s = say(s, 'a', 'k');
    const v = scarecrow.getPlayerView(s, 'a');
    expect(v.finished[0]).toMatchObject({ answer: 'teapot', won: false });
    expect(s.run.done.a![0]).toMatchObject({ won: false, points: 0 });
  });

  it("never sends letters or phrases to the table or to somebody else's phone", () => {
    const s = say(start(['a', 'b'], ['bunk bed', 'teapot']), 'a', 'bunkedt');
    for (const v of [scarecrow.getTableView(s), scarecrow.getPlayerView(s, 'b')]) {
      const text = JSON.stringify(v);
      expect(text).not.toContain('bunk');
      expect(text).not.toContain('teapot');
      expect(Object.values(v.progress).map((p) => Object.keys(p))).toEqual([
        ['filled', 'crows'],
        ['filled', 'crows'],
      ]);
      expect(JSON.stringify(v.progress)).toMatch(/^[^"]*("(a|b|filled|crows)"[^"]*)+$/);
    }
  });

  it('refuses a repeated letter and a letter for a phrase already over', () => {
    const s = say(start(['a', 'b'], ['bunk bed', 'teapot']), 'a', 'b');
    expect(() => say(s, 'a', 'b')).toThrow(/already tried B/);
    const on = say(s, 'a', 'unked');
    expect(() =>
      scarecrow.applyAction(on, 'a', { type: 'letter', board: 0, letter: 'z' }, rng, T0),
    ).toThrow(/already counted/);
  });

  it('bots finish at every level, and sharper ones attract fewer crows', () => {
    const crows = { easy: 0, normal: 0, hard: 0 };
    for (const level of ['easy', 'normal', 'hard'] as const) {
      for (let seed = 1; seed <= 12; seed++) {
        const r = createRng(seed);
        let s = scarecrow.setup({
          playerIds: ['a'],
          options: { from: 'list', turns: 1, phrases: 3, kind: 'any' },
          rng: r,
          now: T0,
        });
        let now = T0;
        for (let i = 0; i < 2000 && !s.run.over; i++) {
          now += 1500;
          const action = scarecrow.bot!({
            view: scarecrow.getPlayerView(s, 'a'),
            playerId: 'a',
            now,
            level,
            rng: r,
          } as never) as never;
          if (action) s = scarecrow.applyAction(s, 'a', action, r, now);
        }
        expect(s.run.over).toBe(true);
        crows[level] += s.tried.a!.reduce(
          (n, t, i) => n + t.filter((c) => !s.phrases[i]!.text.includes(c)).length,
          0,
        );
      }
    }
    expect(crows.hard).toBeLessThan(crows.normal);
    expect(crows.normal).toBeLessThan(crows.easy);
  });
});
