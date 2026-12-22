import type { GameHelper } from '@jackdaw/ui';
import { bestHand, handName } from '../cards';
import { choices, type PokerPlayerView } from '../rules';

export const helper: GameHelper = {
  goal: 'Win the most chips, by having the best hand or by getting everyone else to give up.',
  steps: [
    {
      text: 'You get two cards that only you can see. Up to five more go in the middle for everyone.',
    },
    {
      text: 'Your hand is the best five cards out of those seven. Pairs are good and three of a kind is better.',
    },
    {
      text: 'On your turn, call to match the biggest bet, raise to bet more, or fold to give up this hand.',
    },
    { text: 'If nobody has bet, you can check. That means you stay in for free.' },
    { text: 'The chips in the middle are the pot. The best hand at the end takes it.' },
  ],
  now(view: PokerPlayerView, me: string) {
    if (view.toAct !== me) return null;
    const free = choices(view, me).canCheck;
    if (!view.board.length) {
      const [a, b] = view.hole.map((c) => c[0]!);
      const high = [a, b].filter((r) => 'TJQKA'.includes(r!)).length;
      if (a === b) return 'You have a pair already. That’s a strong start, so raising is good.';
      if (free) return 'You can check to see the next cards for free.';
      return high === 2
        ? 'Two high cards are a good start. Call to see what comes next.'
        : 'Call if you like these cards. Folding weak ones early saves chips.';
    }
    const hand = handName(bestHand([...view.hole, ...view.board]).score);
    return free
      ? `You have: ${hand}. Check for free, or bet if it’s strong.`
      : `You have: ${hand}. Call or raise if it’s strong. If not, fold.`;
  },
};
