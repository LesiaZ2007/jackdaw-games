import { createRng } from '@jackdaw/engine';
import { describe, expect, it } from 'vitest';
import { classify } from './combos';
import type { CardCode } from './cards';
import { landlord, type LandlordState } from './rules';
import { helper } from './ui/helper';

const setup = () =>
  landlord.setup({
    playerIds: ['a', 'b', 'c'],
    options: { hands: '3' },
    rng: createRng('6c616e646c6f72646c616e646c6f7264'),
    now: 0,
  } as Parameters<typeof landlord.setup>[0]);
const now = (s: LandlordState, id: string) =>
  helper.now!(landlord.getPlayerView(s, id), id, landlord.getTableView(s));

describe('first-time hints', () => {
  it('covers bidding, including the bid you cannot skip', () => {
    const s = setup();
    expect(now(s, s.turn)).toMatch(/Bid if/);
    for (const id of s.ids.filter((x) => x !== s.turn)) expect(now(s, id)).toBeNull();
    expect(now({ ...s, highBid: 2 }, s.turn)).toMatch(/more than 2/);
    const forced = { ...s, redeals: 2, turn: s.ids[s.firstBidder]! };
    expect(now(forced, forced.turn)).toMatch(/have to bid/);
  });

  it('covers leading, beating, helping a teammate and passing', () => {
    const cards: CardCode[] = ['5c', '5d'];
    const play = (by: string, hand: CardCode[], me = 'b') => {
      const s = setup();
      return now(
        {
          ...s,
          phase: 'play',
          landlord: 'a',
          turn: me,
          hands: { ...s.hands, [me]: hand },
          lastPlay: by ? { by, cards, combo: classify(cards)! } : null,
        } as LandlordState,
        me,
      );
    };
    expect(play('', ['3c'])).toMatch(/You start/);
    expect(play('a', ['7c', '7d'])).toBe(
      'Beat this or pass: Pair of 5s. Hint shows a play that works.',
    );
    expect(play('c', ['7c', '7d'])).toMatch(/teammate/);
    expect(play('b', ['7c', '7d'], 'a')).toMatch(/Beat this/);
    expect(play('a', ['3c', '4d'])).toMatch(/can’t beat/);
  });
});
