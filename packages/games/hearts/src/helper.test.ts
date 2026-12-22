import { describe, expect, it } from 'vitest';
import { hearts, type State } from './rules';
import { helper } from './ui/helper';

const ids = ['a', 'b', 'c', 'd'];
const rng = {
  next: () => 0.5,
  int: (n: number) => n - 1,
  shuffle: <T>(x: readonly T[]) => [...x],
  pick: <T>(x: readonly T[]) => x[0]!,
};
const now = (s: State, id: string) =>
  helper.now!(hearts.getPlayerView(s, id), id, hearts.getTableView(s));

describe('first-time hints', () => {
  it('says to pass, then to follow the suit that was led', () => {
    const s = hearts.setup({ playerIds: ids, options: hearts.defaultOptions(4), rng } as never);
    expect(now(s, 'a')).toMatch(/Pick three cards to pass left/);
    const turn = {
      ...s,
      turn: 'a',
      hands: { ...s.hands, a: ['3c', 'Kh'] },
      trick: [{ id: 'd', card: '2c' }],
    } as unknown as State;
    expect(now(turn, 'a')).toMatch(/Play one of your clubs/);
    expect(now(turn, 'b')).toBeNull();
    const none = { ...turn, hands: { ...turn.hands, a: ['Kh'] } } as unknown as State;
    expect(now(none, 'a')).toMatch(/You have no clubs/);
  });
});
