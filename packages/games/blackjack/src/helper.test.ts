import type { Code } from '@jackdaw/cards';
import { createRng } from '@jackdaw/engine';
import { expect, it } from 'vitest';
import { blackjack, type BlackjackState } from './rules';
import { helper } from './ui/helper';

const start = blackjack.setup({
  playerIds: ['a', 'b'],
  options: { rounds: '5' },
  rng: createRng(1),
  now: 0,
});
const now = (s: BlackjackState, id = 'a') =>
  helper.now!(blackjack.getPlayerView(s, id), id, blackjack.getTableView(s));
const holding = (cards: string, dealer: string) =>
  now({
    ...start,
    phase: 'play',
    dealer: [dealer as Code],
    hands: { a: [{ cards: cards.split(' ') as Code[], bet: 5, done: false }], b: [] },
  });

it('hints at a bet, then at the usual best play', () => {
  expect(now(start)).toMatch(/how much to bet/);
  expect(now({ ...start, bets: { a: 5 } })).toBeNull();
  expect(holding('5c 6d', 'Kc')).toMatch(/hitting is safe/);
  expect(holding('Ac 6d', '7c')).toMatch(/hitting is safe/);
  expect(holding('Tc 8d', 'Kc')).toMatch(/high/);
  expect(holding('Tc 4d', '5c')).toMatch(/weak/);
  expect(holding('Tc 5d', 'Tc')).toMatch(/best to hit/);
  expect(holding('Tc 2d', '2c')).toMatch(/best to hit/);
});
