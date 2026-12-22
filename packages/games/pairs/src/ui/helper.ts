import type { GameHelper } from '@jackdaw/ui';
import type { pairs } from '../rules';

type View = ReturnType<typeof pairs.getPlayerView>;

export const helper: GameHelper = {
  goal: 'Collect the most matching pairs, or clear the table in as few tries as possible alone.',
  steps: [
    {
      text: 'On your turn, flip a face-down card. Remember the picture and its position.',
      at: '.cncbs-say',
    },
    { text: 'Choose a second card. If the pictures match, you keep the pair and play again.' },
    { text: 'If they differ, remember both positions before the cards turn back over.' },
  ],
  now(v: View, me: string) {
    if (v.done || v.until !== null || v.turn !== me) return null;
    return v.ply % 2
      ? 'Turn over a second card. Think back to where you saw this picture.'
      : 'Turn over a card. Try a spot you have not seen yet.';
  },
};
