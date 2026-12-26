import { createRng } from '@jackdaw/engine';
import { describe, expect, it } from 'vitest';
import { blocks4, type Blocks4State } from './rules';
import { helper } from './ui/helper';

const now = (s: Blocks4State, id: string) =>
  helper.now!(blocks4.getPlayerView(s, id), id, blocks4.getTableView(s));

describe('first-time hints', () => {
  it('starts on the mark, then moves to corners', () => {
    const s = blocks4.setup({
      playerIds: ['a', 'b'],
      options: {},
      rng: createRng('626c6f636b7334626c6f636b7334626c'),
      now: 0,
    } as Parameters<typeof blocks4.setup>[0]);
    const other = s.turn === 'a' ? 'b' : 'a';
    expect(now(s, s.turn)).toMatch(/starting mark/);
    expect(now(s, other)).toBeNull();
    const later = { ...s, placedFirst: { ...s.placedFirst, [s.turn]: true } };
    expect(now(later, s.turn)).toMatch(/big pieces/);
    expect(
      now({ ...later, remaining: { ...s.remaining, [s.turn]: ['I1', 'I2'] } }, s.turn),
    ).toMatch(/diamonds show/);
  });
});
