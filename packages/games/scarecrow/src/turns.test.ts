import { createRng } from '@jackdaw/engine';
import { describe, expect, it } from 'vitest';
import { scarecrow, type ScarecrowAction, type ScarecrowState } from './rules';
import { GUESS_MS, HURRY_MS, phraseProblem, tidy, WRITE_MS } from './turns';

const T0 = 1_000_000;
const rng = createRng(5);
const begin = (ids = ['a', 'b', 'c'], turns = 1) =>
  scarecrow.setup({
    playerIds: ids,
    options: { from: 'players', turns, phrases: 3, kind: 'any' },
    rng: createRng(3),
    now: T0,
  });
const act = (s: ScarecrowState, id: string, a: ScarecrowAction, at = T0 + 1000) =>
  scarecrow.applyAction(s, id, a, rng, at);
const say = (s: ScarecrowState, id: string, letters: string, at = T0 + 1000) =>
  [...letters].reduce(
    (n, letter) => act(n, id, { type: 'letter', board: s.run.done[id]!.length, letter }, at),
    s,
  );

describe('taking turns to set the phrase', () => {
  it('only lets the setter put one in, and keeps it off every other screen', () => {
    const s = begin();
    const [setter, g1, g2] = s.run.players as [string, string, string];
    expect(scarecrow.waitingOn!(s)).toEqual([setter]);
    expect(() => act(s, g1, { type: 'set', board: 0, text: 'teapot' })).toThrow(/your turn/);
    const on = act(s, setter, { type: 'set', board: 0, text: '  Tea   POT ', clue: 'Kitchen' });
    expect(scarecrow.getPlayerView(on, setter).phrase!.answer).toBe('tea pot');
    for (const v of [
      scarecrow.getTableView(on),
      scarecrow.getPlayerView(on, g1),
      scarecrow.getPlayerView(on, g2),
    ])
      expect(JSON.stringify(v)).not.toMatch(/tea|pot/);
    expect(scarecrow.getTableView(on).setting).toMatchObject({ clue: 'Kitchen', stage: 'guess' });
    expect(() => say(on, setter, 't')).toThrow(/yours/);
    expect(scarecrow.waitingOn!(on)).toEqual([g1, g2]);
  });

  it('pays the setter the average crows, and passes the turn on', () => {
    let s = begin();
    const [setter, g1, g2] = s.run.players as [string, string, string];
    s = act(s, setter, { type: 'set', board: 0, text: 'teapot' });
    s = say(s, g1, 'xteapo');
    // Through, so the whole phrase shows for them and nobody else.
    expect(scarecrow.getPlayerView(s, g1).phrase!.answer).toBe('teapot');
    expect(JSON.stringify(scarecrow.getPlayerView(s, g2))).not.toContain('teapot');
    s = say(s, g2, 'xzqteapo');
    expect(s.run.done[g1]![0]!.points).toBe(6);
    expect(s.run.done[g2]![0]!.points).toBe(4);
    expect(s.run.done[setter]![0]!.points).toBe(2);
    expect(s.setting).toMatchObject({ setter: g1, stage: 'write' });
    expect(scarecrow.getTableView(s).last).toMatchObject({ text: 'teapot', setter });
  });

  it('pays nothing for a phrase nobody finds', () => {
    let s = begin(['a', 'b']);
    const [setter, g] = s.run.players as [string, string];
    s = act(s, setter, { type: 'set', board: 0, text: 'teapot' });
    s = say(s, g, 'xzqwyjk');
    expect(s.run.done[setter]![0]!.points).toBe(0);
    expect(s.run.done[g]![0]).toMatchObject({ won: false, points: 0 });
  });

  it('never waits forever: the list steps in, and a slow guesser runs out of time', () => {
    let s = begin();
    const [, g1] = s.run.players as [string, string];
    let t = scarecrow.nextTimer!(s)!;
    expect(t.at).toBe(T0 + WRITE_MS);
    s = scarecrow.onTimer!(s, t.id, rng, t.at);
    expect(s.setting!.stage).toBe('guess');
    expect(s.phrases).toHaveLength(1);
    t = scarecrow.nextTimer!(s)!;
    expect(t.at).toBe(T0 + WRITE_MS + GUESS_MS);
    const letters = [...new Set(s.phrases[0]!.text.replaceAll(' ', ''))].join('');
    s = say(s, g1, letters, t.at - GUESS_MS + 1000);
    t = scarecrow.nextTimer!(s)!;
    expect(t.at).toBe(T0 + WRITE_MS + 1000 + HURRY_MS);
    s = scarecrow.onTimer!(s, t.id, rng, t.at);
    expect(s.setting).toMatchObject({ setter: g1, stage: 'write' });
  });

  it('checks what was typed', () => {
    expect(phraseProblem(tidy(' Snowy  Owl '))).toBeNull();
    expect(phraseProblem('it’s')).toMatch(/Letters/);
    expect(phraseProblem('ab')).toMatch(/three/);
    expect(phraseProblem('abcdefghijklmn')).toMatch(/each word/);
    expect(phraseProblem('one two three four five six')).toMatch(/24/);
  });

  it('bots play whole games, and ending early still scores', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const r = createRng(seed);
      let s = begin(['a', 'b', 'c', 'd'], 2);
      let now = T0;
      let early: unknown = null;
      for (let i = 0; i < 6000 && !s.run.over; i++) {
        now += 1500;
        const t = scarecrow.nextTimer!(s);
        if (t && now >= t.at) s = scarecrow.onTimer!(s, t.id, r, now);
        for (const id of s.run.players) {
          if (s.run.over) break;
          const view = scarecrow.getPlayerView(s, id);
          const a = scarecrow.bot!({ view, playerId: id, now, level: 'normal', rng: r } as never);
          if (a) s = scarecrow.applyAction(s, id, a, r, now);
        }
        if (i === 300) early = scarecrow.partialResult!(s);
      }
      expect(s.run.over).toBe(true);
      expect(early).not.toBeNull();
      const result = scarecrow.getResult(s)!;
      expect(result.stats!.columns).toEqual(['Points', 'Found', 'For their phrases']);
      const { phrases } = result.reveal as { phrases: { setter: string; crows: object }[] };
      expect(phrases).toHaveLength(8);
      for (const p of phrases) expect(Object.keys(p.crows)).not.toContain(p.setter);
    }
  });
});
