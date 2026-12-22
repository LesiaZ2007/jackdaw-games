import type { GameHelper } from '@jackdaw/ui';
import type { inkling } from '../rules';

type View = ReturnType<typeof inkling.getPlayerView>;

export const helper: GameHelper = {
  goal: 'Score the most points by finding each hidden word in as few guesses as possible.',
  steps: [
    {
      text: 'Type a real word that fills the row and press Print. You get six guesses per word.',
      at: '.ikl-key--print',
    },
    { text: 'Black means the letter is in the right spot. Blue means it belongs somewhere else.' },
    {
      text: 'A pale letter has no matches left. If you used a letter twice, check how many copies got color.',
    },
    { text: 'Keep the black letters in place and try the blue ones in new spots.' },
  ],
  now(v: View, me: string) {
    if (v.run.over || v.board >= v.run.count || !v.run.players.includes(me)) return null;
    return v.guesses.length
      ? `${v.tries - v.guesses.length} left. Keep black letters in place and move blue letters to new spots.`
      : `Try a ${v.letters}-letter word with several different letters, then press Print.`;
  },
};
