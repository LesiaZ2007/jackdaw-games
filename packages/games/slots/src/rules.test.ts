import { createRng } from '@jackdaw/engine';
import { describe, expect, it } from 'vitest';
import { REEL, potOf, score, slots, takesPot, type SlotsState, type Symbol } from './rules';

const setup = (n = 2, purse?: Record<string, number>): SlotsState =>
  slots.setup({
    playerIds: ['wren', 'rook', 'magpie'].slice(0, n),
    options: { pulls: '15' },
    rng: createRng(1),
    now: 0,
    purse,
  });
const pull = (s: SlotsState, id: string, stake = 5, seed = 3) =>
  slots.applyAction(s, id, { type: 'pull', pull: s.done[id]!, stake }, createRng(seed), 0);

describe('Slots', () => {
  it('pays three alike, two from the left, and lets an elephant stand for anything', () => {
    const at = (...l: Symbol[]) => score(l as [Symbol, Symbol, Symbol]);
    expect(at('dragon', 'dragon', 'dragon')).toEqual({ times: 40, as: 'dragon', alike: 3 });
    expect(at('elephant', 'bird', 'bird')).toEqual({ times: 16, as: 'bird', alike: 3 });
    expect(at('elephant', 'elephant', 'tassel').as).toBe('tassel');
    expect(at('elephant', 'elephant', 'elephant').times).toBe(100);
    expect(at('lotus', 'lotus', 'fruit')).toEqual({ times: 1, as: 'lotus', alike: 2 });
    expect(at('lotus', 'elephant', 'fruit')).toEqual({ times: 1, as: 'lotus', alike: 2 });
    expect(at('elephant', 'fruit', 'lotus').as).toBe('fruit');
    expect(at('fruit', 'lotus', 'lotus').times).toBe(0);
  });

  it('pays back a little less than it takes, the pot included', () => {
    let back = 0;
    let pots = 0;
    for (const a of REEL)
      for (const b of REEL)
        for (const c of REEL) {
          back += score([a, b, c]).times;
          if (takesPot([a, b, c])) pots++;
        }
    const all = REEL.length ** 3;
    expect(back / all + 1 / 20).toBeGreaterThan(0.9);
    expect(back / all + 1 / 20).toBeLessThan(0.98);
    expect(pots / all).toBeGreaterThan(0.02);
  });

  it('feeds the shared pot from everyone, and hands it over whole', () => {
    let s = setup();
    const before = potOf(s);
    for (let i = 0; i < 400 && s.done.wren! < 15; i++) {
      const pot = potOf({ ...s, fed: s.fed + 10 });
      const next = pull(
        { ...s, bank: { ...s.bank, chips: { wren: 1000, rook: 1000 } } },
        'wren',
        10,
        i,
      );
      const got = next.last.wren!;
      if (takesPot(got.line)) {
        expect(got.pot).toBe(pot);
        expect(next.fed).toBe(0);
      } else expect(potOf(next)).toBe(pot);
      s = { ...next, done: { ...next.done, wren: 0 } };
    }
    expect(before).toBe(10);
  });

  it('refuses a pull twice, one that costs too much, and one after the last', () => {
    const s = pull(setup(), 'wren');
    expect(() =>
      slots.applyAction(s, 'wren', { type: 'pull', pull: 0, stake: 5 }, createRng(1), 0),
    ).toThrow('done');
    expect(() => pull(s, 'rook', 201)).toThrow('that many');
    expect(() => pull({ ...s, done: { ...s.done, wren: 15 } }, 'wren')).toThrow('no pulls');
    expect(() => pull(s, 'heron')).toThrow();
  });

  it('ends a few seconds after the last pull, unless the host hands out more', () => {
    let s = setup(1, { wren: 5 });
    for (let i = 0; s.bank.chips.wren; i++) s = pull(s, 'wren', s.bank.chips.wren, i);
    expect(slots.waitingOn!(s)).toEqual([]);
    expect(slots.nextTimer!(s)).toEqual({ id: 'end', at: 5000 });
    const more = slots.casino!.give(s, 100);
    expect(slots.nextTimer!(more)).toBeNull();
    expect(slots.waitingOn!(more)).toEqual(['wren']);
    expect(slots.getResult(slots.onTimer!(s, 'end', createRng(1), 5000))?.winners).toEqual([]);
  });
});
