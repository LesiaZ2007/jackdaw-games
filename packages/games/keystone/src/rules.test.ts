import { createRng } from '@jackdaw/engine';
import { describe, expect, it } from 'vitest';
import { puzzles } from './bank';
import { finalPoints, GRACE_MS, hash, keystone, pointsFor, type KeystoneState } from './rules';

const rng = () => createRng('0123456789abcdef0123456789abcdef');
const start = (players = ['a', 'b']) =>
  keystone.setup({
    playerIds: players,
    options: { minutes: 4, double: true },
    rng: rng(),
    now: 0,
  } as Parameters<typeof keystone.setup>[0]);
const put = (s: KeystoneState, id: string, words: string[], now = 1000) =>
  keystone.applyAction(s, id, { type: 'words', words }, rng(), now);

describe('the bank', () => {
  it('has seven different letters each time, and words that keep to them', () => {
    expect(puzzles().length).toBeGreaterThan(200);
    for (const { letters, common, rare } of puzzles()) {
      expect(new Set(letters).size).toBe(7);
      expect(common.length).toBeGreaterThanOrEqual(20);
      expect(common.some((w) => new Set(w).size === 7)).toBe(true);
      for (const w of [...common, ...rare]) {
        expect(w.length).toBeGreaterThanOrEqual(4);
        expect(w).toContain(letters[0]);
        expect([...w].every((c) => letters.includes(c))).toBe(true);
      }
    }
  });
});

describe('Keystone', () => {
  it('scores by length, with seven more for all seven letters', () => {
    expect(pointsFor('bane')).toBe(1);
    expect(pointsFor('banes')).toBe(5);
    expect(pointsFor('abcdefg')).toBe(14);
  });

  it('counts a word once, and drops ones that are not in the list', () => {
    let s = start();
    const [w, x] = s.common as [string, string];
    s = put(s, 'a', [w, w, 'zzzz']);
    s = put(s, 'a', [w, x]);
    expect(s.found.a).toEqual([w, x]);
    expect(put(s, 'a', [w])).toBe(s);
  });

  it('doubles only the words nobody else found', () => {
    let s = start();
    const [w, x] = s.common as [string, string];
    s = put(put(s, 'a', [w, x]), 'b', [x]);
    expect(finalPoints(s)).toEqual({ a: 2 * pointsFor(w) + pointsFor(x), b: pointsFor(x) });
  });

  it('takes words a little late, then ends', () => {
    const s = start();
    expect(put(s, 'a', [s.common[0]!], s.until + 1000).found.a).toHaveLength(1);
    expect(() => put(s, 'a', [s.common[0]!], s.until + GRACE_MS + 1)).toThrow();
    const t = keystone.nextTimer!(s)!;
    const over = keystone.onTimer!(s, t.id, rng(), t.at);
    expect(over.phase).toBe('over');
    expect(keystone.getResult(over)!.winners).toEqual([]);
  });

  it('tells phones hashes and lengths, never a word', () => {
    let s = start();
    s = put(s, 'a', [s.common[0]!]);
    const b = keystone.getPlayerView(s, 'b');
    expect(b.hashes).toContain(hash(b.salt, s.common[1]!));
    const text = JSON.stringify(b) + JSON.stringify(keystone.getTableView(s));
    for (const w of [...s.common, ...s.rare]) expect(text).not.toContain(`"${w}"`);
  });

  it('has bots that find more the better they are', () => {
    const found = (['easy', 'normal', 'hard'] as const).map((level) => {
      let s = start(['a']);
      for (let now = 0; now < s.until; now += 5000) {
        const action = keystone.bot!({
          view: keystone.getPlayerView(s, 'a'),
          playerId: 'a',
          now,
          level,
          rng: rng(),
        } as Parameters<NonNullable<typeof keystone.bot>>[0]);
        if (action) s = put(s, 'a', action.words, now);
      }
      return s.found.a!.length;
    });
    expect(found[0]).toBeGreaterThan(2);
    expect(found[1]).toBeGreaterThan(found[0]!);
    expect(found[2]).toBeGreaterThan(found[1]!);
  });
});
