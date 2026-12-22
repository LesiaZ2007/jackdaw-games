import type { GameHelper } from '@jackdaw/ui';
import type { wordhoard } from '../rules';

type View = ReturnType<typeof wordhoard.getPlayerView>;

export const helper: GameHelper = {
  goal: 'Score the most points by using your letter tiles to build connected words.',
  steps: [
    {
      text: 'These are your tiles. Choose letters for a word that reads across or down.',
      at: '.wh-rack',
    },
    {
      text: 'Cover the center star with the first word. After that, connect each play to a word already on the board.',
    },
    {
      text: 'Check every new word, including short ones formed across your play. Each must be valid and adds to your score.',
    },
    {
      text: 'Bonus squares multiply the value of a letter or word. If you cannot play, you can pass.',
    },
  ],
  now(v: View, me: string) {
    if (v.over || !v.sides.some((side) => side[0] === v.turn && side.includes(me))) return null;
    return v.moves.some((m) => m.kind === 'play')
      ? 'Connect a word to the board. Check every new word that crosses it before playing.'
      : 'Build a word across or down through the center star. Try a short word to get started.';
  },
};
