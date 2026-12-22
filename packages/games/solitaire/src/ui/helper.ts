import type { GameHelper } from '@jackdaw/ui';
import type { solitaire } from '../rules';

type View = ReturnType<typeof solitaire.getPlayerView>;

export const helper: GameHelper = {
  goal: 'Clear your cards first or have the fewest left when nobody can play.',
  steps: [
    {
      text: 'Each ace starts a pile in the middle. Add cards in order from two to king with the same symbol, called the suit.',
      at: '.sol-middle__label',
    },
    {
      text: 'In the columns, put a card on one just above it in value and of the opposite color. Only a king can start an empty column.',
    },
    {
      text: 'Turn cards from your face-down pile when you need more choices. Look for moves that uncover hidden cards.',
    },
    {
      text: 'Anyone can build on the middle piles, so check them again after another player moves.',
    },
  ],
  now(v: View, me: string) {
    const seat = v.seats[me];
    if (v.over || !seat || seat.stuck || !seat.left) return null;
    if (!seat.stock && !seat.wasteCount)
      return 'Check the columns for a card you can move to a middle pile. Look for the next value in its suit.';
    return seat.stock
      ? `You have ${seat.left} left. Try to uncover a hidden card before turning more from the pile.`
      : 'Check the middle piles for a match. You can turn the used pile over again if needed.';
  },
};
