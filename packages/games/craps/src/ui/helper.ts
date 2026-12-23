import type { GameHelper } from '@jackdaw/ui';
import type { CrapsView } from '../rules';

export const helper: GameHelper = {
  goal: 'Win the most chips by betting on the dice. No real money is used.',
  steps: [
    {
      text: 'One player throws for everyone. The rest bet on how the roll will go.',
      at: '.crp-hall',
    },
    {
      text: 'Start with the pass line. A first roll of 7 or 11 wins it, and 2, 3 or 12 loses.',
      at: '.crp-lines',
    },
    {
      text: 'Any other total becomes the point. Roll it again before a 7 and the pass line wins.',
      at: '.crp-point',
    },
    {
      text: 'With a point set, a number you bet on pays each time it comes up, until a 7 clears the table.',
      at: '.crp-numbers',
    },
    { text: 'These three are settled by the very next roll.', at: '.crp-once' },
  ],
  now(v: CrapsView, me: string) {
    if (v.phase !== 'bet' || v.ready.includes(me) || !(v.bank.chips[me]! > 0)) return null;
    const go = v.shooter === me ? 'throw the dice' : 'say your bets are set';
    if (!v.point) return `Bet on the pass line to back the shooter, then ${go}.`;
    return `The point is ${v.point}. Back a number if you like, then ${go}.`;
  },
};
