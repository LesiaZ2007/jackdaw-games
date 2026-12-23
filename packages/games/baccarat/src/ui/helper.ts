import type { GameHelper } from '@jackdaw/ui';
import type { BaccaratView } from '../rules';

export const helper: GameHelper = {
  goal: 'Win the most chips by guessing which hand comes closer to nine. No real money is used.',
  steps: [
    {
      text: 'Two hands are dealt, called Player and Banker. Neither is yours: you only bet on them.',
      at: '.bac-hunt',
    },
    {
      text: 'Cards count what they show, aces 1, and tens and pictures nothing. Only the last digit of a total matters, so 7 and 8 make 5.',
    },
    {
      text: 'Bet on a side, on a tie, or on a side’s first two cards matching.',
      at: '.bac-layout',
    },
    {
      text: 'Third cards are drawn by fixed rules, so there is nothing to decide once bets are in.',
      at: '.bac-deal',
    },
  ],
  now: (v: BaccaratView, me: string) =>
    v.phase === 'bet' && !v.mine && v.bank.chips[me]! > 0
      ? 'Tap Player or Banker to bet, then send it. Or sit this one out.'
      : null,
};
