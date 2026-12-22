import type { GameHelper } from '@jackdaw/ui';
import type { keystone } from '../rules';

type View = ReturnType<typeof keystone.getPlayerView>;

export const helper: GameHelper = {
  goal: 'Score as many points as you can by making words from seven letters before time runs out.',
  steps: [
    {
      text: 'Tap letters to make a word of at least four letters. Include the red letter every time.',
    },
    { text: 'You can reuse letters. Submit each new word with Enter.', at: '.kst-keys' },
    {
      text: 'Four letters earn one point. Longer words earn one per letter, plus seven more if you use all seven letters.',
    },
  ],
  now(v: View, me: string) {
    if (v.phase !== 'play' || !v.players.includes(me)) return null;
    return v.mine.length
      ? 'Try a longer word. You can use the same letter more than once.'
      : `Make a word of four or more letters with ${v.letters[0]!.toUpperCase()}. You can repeat letters.`;
  },
};
