import type { GameHelper } from '@jackdaw/ui';
import type { PyramidPlayerView } from '../rules';

export const helper: GameHelper = {
  goal: 'Clear the whole pyramid by taking away pairs of cards that add up to 13.',
  steps: [
    {
      text: 'You can only use a card when no other card is lying on top of it. The bottom row starts free.',
    },
    {
      text: 'Tap two free cards that add up to 13, like 9 and 4. An ace is 1, a jack is 11 and a queen is 12.',
    },
    { text: 'A king is 13 by itself, so one tap takes it away.' },
    {
      text: 'No pair? Tap the face-down pile to turn a card over. You can pair that card with one in the pyramid.',
      at: '.pyrmd-piles',
    },
  ],
  now(view: PyramidPlayerView) {
    if (!view.current) return null;
    return view.current.moves.length === 0
      ? 'Tap two free cards that add up to 13. A king goes by itself.'
      : 'Look for pairs that uncover new cards. If you’re stuck, turn over a card from the pile.';
  },
};
