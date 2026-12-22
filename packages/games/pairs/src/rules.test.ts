import { createRng, GameError, type BotLevel } from '@jackdaw/engine';
import { describe, expect, it } from 'vitest';
import { Recall } from './bot';
import { matching, names, pairs, tries, type PairsOptions, type PairsState } from './rules';

const IDS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const start = (n: number, size: PairsOptions['size'] = 'medium', seed = 1) =>
  pairs.setup({
    playerIds: IDS.slice(0, n),
    options: { size },
    rng: createRng(seed),
    now: 1000,
  });

const flip = (s: PairsState, id: string, at: number, now = 1000) =>
  pairs.applyAction(s, id, { type: 'flip', at, ply: s.ply }, createRng(7), now);

const settle = (s: PairsState, now = s.until!) =>
  pairs.onTimer!(s, pairs.nextTimer!(s)!.id, createRng(7), now);

describe('setup and sizes', () => {
  it.each([
    ['small', 12],
    ['medium', 20],
    ['large', 32],
  ] as const)('%s deals %i cards in exact pairs', (size, count) => {
    const s = start(2, size, 3);
    expect(s.deck).toHaveLength(count);
    expect(s.cards).toHaveLength(count);
    expect(s.cards.every((c) => c === 'down')).toBe(true);
    const counts = new Map<number, number>();
    for (const face of s.deck) counts.set(face, (counts.get(face) ?? 0) + 1);
    expect(counts.size).toBe(count / 2);
    for (const c of counts.values()) expect(c).toBe(2);
    for (const face of counts.keys()) expect(names[face]).toBeTruthy();
  });
});

describe('hidden information', () => {
  it('never leaks deck, memory, or face-down card identities in any view', () => {
    let s = start(3, 'medium', 11);
    const check = (state: PairsState) => {
      const table = pairs.getTableView(state) as unknown as Record<string, unknown>;
      expect(table.deck).toBeUndefined();
      expect(table.memory).toBeUndefined();
      for (const id of state.ids) {
        const view = pairs.getPlayerView(state, id) as unknown as Record<string, unknown>;
        expect(view.deck).toBeUndefined();
        expect(view.memory).toBeUndefined();
        expect(view).toEqual(table);
        const cards = view.cards as ('down' | 'gone' | number)[];
        cards.forEach((c, i) => {
          if (state.cards[i] === 'down') expect(c).toBe('down');
        });
      }
      // Pick a face whose pair is still completely face-down and ensure it never appears in JSON.
      const faceCounts = new Map<number, number[]>();
      state.deck.forEach((face, i) => {
        faceCounts.set(face, [...(faceCounts.get(face) ?? []), i]);
      });
      for (const [face, [i, j]] of faceCounts) {
        if (state.cards[i!] === 'down' && state.cards[j!] === 'down') {
          expect(table.cards).not.toContain(face);
          expect((table.captures as { face: number }[]).some((c) => c.face === face)).toBe(false);
        }
      }
    };

    check(s);
    s = flip(s, 'a', 0, 1000);
    check(s);
    const second = s.deck.findIndex((f, i) => i !== 0 && f !== s.deck[0]);
    s = flip(s, 'a', second, 1500);
    check(s);
    s = settle(s);
    check(s);
  });

  it('rejects forged bot Recall payloads over JSON', () => {
    expect(pairs.actionSchema.safeParse({ ply: 0, level: 'hard' }).success).toBe(false);
    expect(pairs.actionSchema.safeParse(new Recall(0, 'hard')).success).toBe(true);
  });
});

describe('turns, matches, misses, and timers', () => {
  it('keeps a matching pair, pauses everyone, clears on timer, and lets the player go again', () => {
    let s = start(2, 'small', 4);
    const target = s.deck[0]!;
    const twin = s.deck.findIndex((f, i) => i !== 0 && f === target);

    s = flip(s, 'a', 0, 1000);
    expect(s.cards[0]).toBe(target);
    expect(s.until).toBeNull();
    expect(pairs.waitingOn!(s)).toEqual(['a']);

    s = flip(s, 'a', twin, 1400);
    expect(s.until).toBe(1400 + 1750);
    expect(matching(s)).toBe(true);
    expect(pairs.waitingOn!(s)).toEqual([]);
    expect(tries(s)).toBe(1);
    expect(() => flip(s, 'a', 1, 1500)).toThrow(GameError);

    // Timer before deadline does nothing.
    expect(pairs.onTimer!(s, pairs.nextTimer!(s)!.id, createRng(1), s.until! - 1)).toBe(s);
    s = settle(s);
    expect(s.cards[0]).toBe('gone');
    expect(s.cards[twin]).toBe('gone');
    expect(s.turn).toBe('a');
    expect(s.memory.every((m) => m.at !== 0 && m.at !== twin)).toBe(true);
    expect(pairs.partialResult!(s)?.winners).toEqual(['a']);
  });

  it('turns mismatched cards back face down and passes the turn', () => {
    let s = start(3, 'small', 4);
    const other = s.deck.findIndex((f) => f !== s.deck[0]);
    s = flip(s, 'a', 0, 1000);
    s = flip(s, 'a', other, 1200);
    expect(matching(s)).toBe(false);
    expect(s.until).toBe(1200 + 2300);

    s = settle(s);
    expect(s.cards[0]).toBe('down');
    expect(s.cards[other]).toBe('down');
    expect(s.turn).toBe('b');
    expect(s.attempts.a).toBe(1);
  });

  it('rejects wrong turn, stale ply, face-up card, and out-of-range index', () => {
    let s = start(2, 'small', 2);
    expect(() => flip(s, 'b', 0)).toThrow(GameError);
    expect(() => flip(s, 'a', 20)).toThrow(GameError);
    expect(() =>
      pairs.applyAction(s, 'a', { type: 'flip', at: 0, ply: 5 }, createRng(1), 0),
    ).toThrow(GameError);
    s = flip(s, 'a', 0);
    expect(() => flip(s, 'a', 0)).toThrow(GameError);
  });

  it('tracks solo tries, elapsed time, and partial result', () => {
    let s = start(1, 'small', 9);
    expect(pairs.getResult(s)).toBeNull();
    expect(pairs.partialResult!(s)).toBeNull();
    const pair1 = s.deck.findIndex((f, i) => i !== 0 && f === s.deck[0]);
    s = flip(s, 'a', 0, 1000);
    s = flip(s, 'a', pair1, 3000);
    s = settle(s);
    const partial = pairs.partialResult!(s)!;
    expect(partial.summary).toBe('1 tries in 0:02');
    expect(partial.winners).toEqual([]);
  });
});

function simulate(n: number, size: PairsOptions['size'], levels: BotLevel[], seed: number) {
  const rng = createRng(seed);
  let s = start(n, size, seed);
  let now = 1000;
  for (let step = 0; step < 800; step++) {
    const res = pairs.getResult(s);
    if (res) return { s, res };
    if (s.until !== null) {
      now = s.until;
      s = pairs.onTimer!(s, pairs.nextTimer!(s)!.id, rng, now);
      continue;
    }
    const id = s.turn;
    const action = pairs.bot!({
      playerId: id,
      playerIds: s.ids,
      view: pairs.getPlayerView(s, id),
      tableView: pairs.getTableView(s),
      level: levels[s.ids.indexOf(id) % levels.length]!,
      rng,
      now,
    });
    expect(action).not.toBeNull();
    now += 400;
    s = pairs.applyAction(s, id, action!, rng, now);
  }
  throw new Error('simulation did not finish');
}

describe('bot simulation', () => {
  it.each([
    [1, 'small'],
    [2, 'medium'],
    [4, 'large'],
    [8, 'medium'],
  ] as const)('%i players on %s finish cleanly', (n, size) => {
    const { s, res } = simulate(n, size, ['easy', 'normal', 'hard'], 10 + n);
    expect(s.done).toBe(true);
    expect(s.cards.every((c) => c === 'gone')).toBe(true);
    expect(res.standings).toHaveLength(n);
    expect(res.recap.length).toBe(s.cards.length / 2);
  });

  it('hard bot finishes solo medium games in fewer tries than easy bot on average', () => {
    let easyTries = 0;
    let hardTries = 0;
    const games = 24;
    for (let seed = 1; seed <= games; seed++) {
      easyTries += tries(simulate(1, 'medium', ['easy'], seed).s);
      hardTries += tries(simulate(1, 'medium', ['hard'], seed).s);
    }
    expect(hardTries).toBeLessThan(easyTries);
  });
});
