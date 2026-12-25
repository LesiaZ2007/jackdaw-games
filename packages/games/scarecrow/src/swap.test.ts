import { createRng } from '@jackdaw/engine';
import { describe, expect, it } from 'vitest';
import { scarecrow, type ScarecrowAction, type ScarecrowState } from './rules';
import { writerFor, writesFor } from './swap';
import { WRITE_MS } from './turns';

const T0 = 1_000_000;
const rng = createRng(5);
const begin = (ids = ['a', 'b', 'c'], turns = 1) =>
  scarecrow.setup({
    playerIds: ids,
    options: { from: 'eachOther', turns, phrases: 3, kind: 'any' },
    rng: createRng(3),
    now: T0,
  });
const act = (s: ScarecrowState, id: string, a: ScarecrowAction, at = T0 + 1000) =>
  scarecrow.applyAction(s, id, a, rng, at);
const say = (s: ScarecrowState, id: string, letters: string) =>
  [...letters].reduce((n, letter) => act(n, id, { type: 'letter', board: 0, letter }), s);

describe('writing for each other', () => {
  it('pairs everyone with somebody else, and somebody new each round', () => {
    const ids = ['a', 'b', 'c', 'd'];
    for (let n = 0; n < 3; n++) {
      expect(new Set(ids.map((id) => writesFor(ids, id, n))).size).toBe(4);
      for (const id of ids) expect(writesFor(ids, id, n)).not.toBe(id);
      for (const id of ids) expect(writesFor(ids, writerFor(ids, id, n), n)).toBe(id);
    }
    expect(new Set([0, 1, 2].map((n) => writesFor(ids, 'a', n))).size).toBe(3);
  });

  it('keeps each phrase with its writer', () => {
    let s = begin();
    const words = ['teapot', 'gazebo', 'hammock'];
    s.run.players.forEach((id, i) => {
      s = act(s, id, { type: 'set', board: 0, text: words[i], clue: 'Home' });
      if (i < 2) {
        expect(s.swap!.stage).toBe('write');
        // Not even the length, while somebody is still writing.
        for (const p of Object.values(scarecrow.getTableView(s).progress))
          expect(p.filled).toEqual([]);
        expect(() => act(s, id, { type: 'set', board: 0, text: 'again' })).toThrow(/already/);
      }
    });
    expect(s.swap!.stage).toBe('guess');
    const table = JSON.stringify(scarecrow.getTableView(s));
    for (const w of words) expect(table).not.toContain(w);
    s.run.players.forEach((id, i) => {
      const view = JSON.stringify(scarecrow.getPlayerView(s, id));
      words.forEach((w, j) => expect(view.includes(w)).toBe(i === j));
    });
  });

  it('pays the guesser for a clean find and the writer for the crows', () => {
    let s = begin(['a', 'b']);
    const [x, y] = s.run.players as [string, string];
    s = act(s, x, { type: 'set', board: 0, text: 'teapot' });
    s = act(s, y, { type: 'set', board: 0, text: 'gazebo' });
    s = say(s, y, 'xzteapo');
    expect(scarecrow.waitingOn!(s)).toEqual([x]);
    s = say(s, x, 'qwrtyui');
    expect(s.run.over).toBe(true);
    // y found it with two crows: 5 for y, and 2 for x, whose own phrase was lost.
    expect(s.run.done[y]![0]).toMatchObject({ won: true, points: 5 });
    expect(s.run.done[x]![0]).toMatchObject({ won: false, points: 2 });
    const result = scarecrow.getResult(s)!;
    expect(result.winners).toEqual([y]);
    expect(result.stats!.rows.find((r) => r.playerId === x)!.values).toEqual(['2', '0', '2']);
  });

  it('gives a slow writer one from the list', () => {
    let s = begin();
    s = act(s, s.run.players[0]!, { type: 'set', board: 0, text: 'teapot' });
    const t = scarecrow.nextTimer!(s)!;
    expect(t.at).toBe(T0 + WRITE_MS);
    s = scarecrow.onTimer!(s, t.id, rng, t.at);
    expect(s.swap!.stage).toBe('guess');
    for (const id of s.run.players) expect(s.given![id]).toHaveLength(1);
  });

  it('bots play whole games, and ending early still scores', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const r = createRng(seed);
      let s = begin(['a', 'b', 'c', 'd'], 3);
      let now = T0;
      let early = false;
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
        scarecrow.partialResult!(s);
        early ||= s.run.done.a!.length === 1;
      }
      expect(early && s.run.over).toBe(true);
      const { phrases } = scarecrow.getResult(s)!.reveal as {
        phrases: { setter: string; crows: object }[];
      };
      expect(phrases).toHaveLength(12);
      for (const p of phrases) expect(Object.keys(p.crows)).not.toContain(p.setter);
    }
  });
});
