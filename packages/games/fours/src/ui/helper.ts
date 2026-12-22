import type { GameHelper } from '@jackdaw/ui';
import type { fours } from '../rules';

type View = ReturnType<typeof fours.getPlayerView>;

export const helper: GameHelper = {
  goal: 'Score the most points by finding groups of four words with as few mistakes as possible.',
  steps: [
    {
      text: 'Read all sixteen words. Look for four that share a meaning, a sound or a common phrase.',
    },
    {
      text: 'Select four words and press Match. A correct group shows its connection.',
      at: '.fok-tools',
    },
    {
      text: 'Four mistakes end the puzzle. Find all four groups to earn an extra point for each unused try.',
    },
  ],
  now(v: View, me: string) {
    const c = v.cabinet;
    if (v.run.over || !c || !v.run.players.includes(me)) return null;
    return c.miss?.near
      ? 'Three of your last four belong together. Try changing just one word.'
      : `You have ${4 - c.mistakes} ${c.mistakes === 3 ? 'try' : 'tries'} left. Name the link between four words before pressing Match.`;
  },
};
