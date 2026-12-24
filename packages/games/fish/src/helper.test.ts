import { createRng } from '@jackdaw/engine';
import { describe, expect, it } from 'vitest';
import { SETS } from './cards';
import { fish, type FishState } from './rules';
import { helper } from './ui/helper';

const setup = () =>
  fish.setup({
    playerIds: ['a', 'b', 'c', 'd'],
    options: fish.defaultOptions(4),
    rng: createRng('66697368666973686669736866697368'),
    now: 0,
  } as Parameters<typeof fish.setup>[0]);
const now = (s: FishState, id: string) =>
  helper.now!(fish.getPlayerView(s, id), id, fish.getTableView(s));
const holding = (s: FishState, id: string, hand: readonly string[]) =>
  ({ ...s, hands: { ...s.hands, [id]: hand } }) as FishState;

describe('first-time hints', () => {
  const s = setup();
  const waiting = s.ids.find((id) => id !== s.turn)!;
  const [one, two] = [SETS[0]!.cards, SETS[1]!.cards];

  it('helps whoever is asking and leaves the rest alone', () => {
    expect(now(holding(s, s.turn, [one[0]!, two[0]!]), s.turn)).toMatch(/Pick a dashed card/);
    expect(now(holding(s, s.turn, one.slice(0, 4)), s.turn)).toMatch(/close to a whole set/);
    expect(now(holding(s, waiting, [one[0]!, two[0]!]), waiting)).toBeNull();
  });

  it('points out a whole set, out of turn only where that is allowed', () => {
    const whole = holding(s, waiting, one);
    expect(now(whole, waiting)).toMatch(/Declare it/);
    expect(now({ ...whole, anyTime: false }, waiting)).toBeNull();
  });

  it('tells whoever was asked to hand the card over', () => {
    const owed = { by: s.turn, to: waiting, card: one[0]!, hit: true, seq: 1, owed: true };
    const asked = { ...holding(s, waiting, one), ask: owed };
    expect(now(asked, waiting)).toMatch(/Give/);
    expect(now(asked, s.turn)).toBeNull();
  });

  it('says nothing to someone out of cards', () => {
    expect(now(holding(s, s.turn, []), s.turn)).toBeNull();
  });
});
