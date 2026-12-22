import { createRng } from '@jackdaw/engine';
import { expect, it } from 'vitest';
import { choices, poker, type PokerState } from './rules';
import { helper } from './ui/helper';

const now = (s: PokerState, id: string) =>
  helper.now!(poker.getPlayerView(s, id), id, poker.getTableView(s));

it('hints only to the player to move, on every round of betting', () => {
  let s = poker.setup({
    playerIds: ['a', 'b', 'c'],
    options: poker.defaultOptions(3),
    rng: createRng(1),
    now: 0,
  });
  const rounds = new Set<string>();
  for (let i = 0; i < 30 && s.toAct; i++) {
    const me = s.toAct;
    rounds.add(s.phase);
    const line = now(s, me)!;
    expect(line.length).toBeLessThanOrEqual(100);
    if (s.board.length) expect(line).toMatch(/^You have: /);
    for (const id of s.players.filter((x) => x !== me)) expect(now(s, id)).toBeNull();
    const free = choices(poker.getTableView(s), me).canCheck;
    expect(/check/i.test(line) || !free || /pair already/.test(line)).toBe(true);
    s = poker.applyAction(s, me, { type: free ? 'check' : 'call' }, createRng(i), 0);
  }
  expect([...rounds]).toEqual(['preflop', 'flop', 'turn', 'river']);
  const pair = {
    ...s,
    phase: 'preflop',
    toAct: 'a',
    board: [],
    hole: { ...s.hole, a: ['8s', '8h'] },
  };
  expect(now(pair as PokerState, 'a')).toMatch(/pair already/);
});
