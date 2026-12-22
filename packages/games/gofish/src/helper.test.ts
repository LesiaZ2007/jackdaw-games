import { createRng } from '@jackdaw/engine';
import { describe, expect, it } from 'vitest';
import { gofish, type GoFishState } from './rules';
import { helper } from './ui/helper';

const setup = () =>
  gofish.setup({
    playerIds: ['a', 'b'],
    options: {},
    rng: createRng('676f66697368676f66697368676f6669'),
    now: 0,
  } as Parameters<typeof gofish.setup>[0]);
const now = (s: GoFishState, id: string) =>
  helper.now!(gofish.getPlayerView(s, id), id, gofish.getTableView(s));

describe('first-time hints', () => {
  it('helps the player to move and says nothing to the rest', () => {
    const s = setup();
    const other = s.turn === 'a' ? 'b' : 'a';
    expect(now(s, s.turn)).toBeTruthy();
    expect(now(s, other)).toBeNull();
    const with_ = (hand: string[]) =>
      now({ ...s, hands: { ...s.hands, [s.turn]: hand } } as GoFishState, s.turn);
    expect(with_(['7c', '7d', '7h', '2c'])).toMatch(/three of a rank/);
    expect(with_(['7c', '7d', '2c'])).toMatch(/two of/);
    expect(with_(['7c', '2c'])).toMatch(/Pick a card/);
    expect(now({ ...s, over: true }, s.turn)).toBeNull();
  });
});
