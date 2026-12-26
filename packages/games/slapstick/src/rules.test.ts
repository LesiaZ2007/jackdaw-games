import { createRng } from '@jackdaw/engine';
import { describe, expect, it } from 'vitest';
import { ABOUT, FINALS, GENERAL } from './bank';
import { slapstickBot } from './bot';
import {
  LINE_MAX,
  slapstick as game,
  type SlapstickAction,
  type SlapstickOptions,
  type SlapstickState,
} from './rules';

const birds = 'wren rook magpie robin finch heron swift kite crow jay tit owl'.split(' ');
const start = (n = 5, o: Partial<SlapstickOptions> = {}, seed = 1) =>
  game.setup({
    playerIds: birds.slice(0, n),
    options: { ...game.defaultOptions(n), ...o },
    rng: createRng(seed),
    now: 0,
  });
const act = (s: SlapstickState, id: string, a: SlapstickAction, now = 1) =>
  game.applyAction(s, id, a, createRng(9), now);
/** Everyone writes; `line` names each one (null: leaves it blank, and the timer closes writing). */
function write(
  s: SlapstickState,
  line = (id: string, card: string): string | null => `${id} ${card}`,
) {
  for (const c of s.cards)
    for (const id of c.by) {
      const text = line(id, c.id);
      if (text) s = act(s, id, { type: 'write', id: c.id, text });
    }
  return s.phase === 'write' ? game.onTimer!(s, 'act', createRng(3), 2) : s;
}
const voters = (s: SlapstickState) =>
  s.players.filter((id) => game.getPlayerView(s, id).votesDue > 0);

describe('dealing', () => {
  it.each([3, 4, 7, 12])('gives each of %i players two prompts, each prompt two players', (n) => {
    const s = start(n, {}, n);
    expect(s.cards).toHaveLength(n);
    for (const c of s.cards) expect(new Set(c.by).size).toBe(2);
    for (const id of s.players) expect(s.cards.filter((c) => c.by.includes(id))).toHaveLength(2);
  });
  it('never asks anyone about themselves', () => {
    for (let seed = 1; seed < 30; seed++)
      for (const c of start(4, { prompts: 'About us' }, seed).cards) {
        expect(c.text).toMatch(/\{\w+\}/);
        expect(c.text).not.toContain('@');
        for (const id of c.by) expect(c.text).not.toContain(`{${id}}`);
      }
  });
});

describe('scoring', () => {
  it('splits a matchup by its votes', () => {
    let s = write(start(5));
    const [a, b] = s.entries;
    const v = voters(s);
    expect(v).toHaveLength(3);
    s = act(s, v[0]!, { type: 'vote', ids: [a!.id] });
    s = act(s, v[1]!, { type: 'vote', ids: [a!.id] });
    s = act(s, v[2]!, { type: 'vote', ids: [b!.id] });
    expect(s.phase).toBe('reveal');
    expect(s.scores[a!.by[0]!]).toBe(670);
    expect(s.scores[b!.by[0]!]).toBe(330);
  });
  it('pays a clean sweep extra', () => {
    let s = write(start(5));
    const a = s.entries[0]!;
    for (const id of voters(s)) s = act(s, id, { type: 'vote', ids: [a.id] });
    expect(s.scores[a.by[0]!]).toBe(1250);
    expect(s.history[0]!.sweep).toBe(a.id);
  });
  it('halves a house line used as it came', () => {
    let s = start(5);
    const card = s.cards[0]!;
    const id = card.by[0]!;
    s = act(s, id, { type: 'help', id: card.id });
    const house = game.getPlayerView(s, id).tasks.find((t) => t.id === card.id)!.house;
    expect(house).toHaveLength(2);
    s = write(s, (p, c) => (p === id && c === card.id ? house[0]! : `${p} ${c}`));
    const mine = s.entries.find((e) => e.by.includes(id))!;
    for (const v of voters(s)) s = act(s, v, { type: 'vote', ids: [mine.id] });
    expect(s.scores[id]).toBe(630);
  });
  it('gives nothing for a jinx, and all of it to the only one who wrote', () => {
    const jinx = write(start(4), () => 'Same, again!');
    expect(jinx.history[0]!.how).toBe('jinx');
    expect(Object.values(jinx.scores).every((x) => x === 0)).toBe(true);
    const s0 = start(4);
    const lazy = s0.cards[0]!.by[0]!;
    const walk = write(s0, (id, c) => (id === lazy ? null : `${id} ${c}`));
    expect(walk.history[0]!.how).toBe('walkover');
    expect(walk.scores[s0.cards[0]!.by[1]!]).toBe(1000);
  });
  it('scores nobody when nobody votes', () => {
    const s = game.onTimer!(write(start(4)), 'act', createRng(1), 99_999);
    expect(s.phase).toBe('reveal');
    expect(Object.values(s.scores).every((x) => x === 0)).toBe(true);
  });
});

describe('moves that are refused', () => {
  it('keeps authors from voting, and lines short', () => {
    const w = start(4);
    const card = w.cards[0]!;
    const long = 'x'.repeat(LINE_MAX + 1);
    expect(() => act(w, card.by[0]!, { type: 'write', id: card.id, text: long })).toThrow();
    const other = w.players.find((p) => !card.by.includes(p))!;
    expect(() => act(w, other, { type: 'write', id: card.id, text: 'hi' })).toThrow('isn’t yours');
    const s = write(w);
    const author = s.entries[0]!.by[0]!;
    expect(() => act(s, author, { type: 'vote', ids: [s.entries[1]!.id] })).toThrow('on stage');
    const voter = voters(s)[0]!;
    expect(() => act(s, voter, { type: 'vote', ids: ['A', 'B'] })).toThrow('Pick 1');
  });
  it('ignores a late "next"', () => {
    const s = write(start(4));
    expect(act(s, 'wren', { type: 'next', after: s.step - 1 })).toBe(s);
  });
});

describe('secrets', () => {
  it('never says who wrote a line until its reveal', () => {
    let s = write(start(5), (id, c) => `zz${id.toUpperCase()} ${c}`);
    const [a, b] = s.entries;
    const v = voters(s);
    s = act(s, v[0]!, { type: 'vote', ids: [a!.id] });
    const strip = (x: unknown) => JSON.stringify(x);
    const table = game.getTableView(s);
    // Only a count: any list of names would leave out the two authors.
    expect(game.waitingOn!(s)).toEqual([]);
    expect(table.voted).toBe(1);
    expect(table.done).toEqual([]);
    expect(Object.keys(table.stage!.entries[0]!).sort()).toEqual(['id', 'text']);
    // Two voters see exactly the same but for their own vote; lines still to come are nowhere.
    const later = s.cards.slice(1).flatMap((c) => Object.values(c.lines));
    for (const id of s.players) {
      const view = strip(game.getPlayerView(s, id));
      for (const line of later) expect(view).not.toContain(line);
      expect(view).not.toContain('"by"');
      expect(view).not.toContain('"house"');
      const mine = game.getPlayerView(s, id).mine;
      expect(mine).toEqual([a!, b!].filter((e) => e.by.includes(id)).map((e) => e.id));
    }
  });
  it('shows nobody else’s prompts, lines or help while writing', () => {
    let s = start(5);
    const card = s.cards[0]!;
    const [p, q] = card.by as [string, string];
    s = act(s, p, { type: 'help', id: card.id });
    s = act(s, p, { type: 'write', id: card.id, text: 'zz secret' });
    expect(JSON.stringify(game.getTableView(s))).not.toContain(card.text);
    for (const id of s.players.filter((x) => x !== p)) {
      const view = JSON.stringify(game.getPlayerView(s, id));
      expect(view).not.toContain('zz secret');
      if (id !== q) expect(view).not.toContain(card.text);
      expect(game.getPlayerView(s, id).tasks.every((t) => t.house.length === 0)).toBe(true);
    }
  });
});

describe('the bank', () => {
  it('has clean prompts with enough house lines', () => {
    for (const [deck, least] of [
      [GENERAL, 4],
      [ABOUT, 4],
      [FINALS, 6],
    ] as const) {
      expect(new Set(deck.map((p) => p.q)).size).toBe(deck.length);
      for (const p of deck) {
        expect(new Set(p.lines).size, p.q).toBe(p.lines.length);
        expect(p.lines.length, p.q).toBeGreaterThanOrEqual(least);
        for (const l of p.lines) expect(l.length, l).toBeLessThanOrEqual(LINE_MAX);
        expect(p.q.includes('@'), p.q).toBe(deck === ABOUT);
        for (const l of p.lines) expect(l, p.q).not.toContain('@');
      }
    }
  });
});

describe('bots', () => {
  it.each([
    [3, {}],
    [5, { length: 'Long' as const, prompts: 'About us' as const }],
    [12, { timer: 'Off' as const }],
    [4, { length: 'Short' as const, prompts: 'General' as const }],
  ])('play a whole game with %i seats', (n, o) => {
    for (const seed of [1, 2, 3]) {
      let s = start(n, o, seed);
      let now = 0;
      for (let i = 0; s.phase !== 'over'; i++) {
        if (i > 2000) throw new Error(`stuck in ${s.phase}`);
        now += 100;
        let moved = false;
        for (const id of s.players) {
          const a = slapstickBot({
            playerId: id,
            playerIds: s.players,
            view: game.getPlayerView(s, id),
            tableView: game.getTableView(s),
            rng: createRng(seed * 997 + i),
            now,
            level: 'normal',
          });
          if (!a) continue;
          s = game.applyAction(s, id, a, createRng(i + 1), now);
          moved = true;
          break;
        }
        if (moved) continue;
        const t = game.nextTimer!(s)!;
        now = Math.max(now, t.at);
        s = game.onTimer!(s, t.id, createRng(i + 1), now);
      }
      const r = game.getResult(s)!;
      expect(s.history).toHaveLength(n * s.rounds + 1);
      expect(r.winners.length).toBeGreaterThan(0);
      expect(r.stats!.rows).toHaveLength(n);
      expect(r.story).toBeTruthy();
      const total = s.history.reduce(
        (x, m) => x + Object.values(m.gains).reduce((a, b) => a + b, 0),
        0,
      );
      expect(Object.values(s.scores).reduce((a, b) => a + b, 0)).toBe(total);
    }
  });
});
