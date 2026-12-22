import type { GameHelper } from '@jackdaw/ui';
import type { yacht } from '../rules';

type View = ReturnType<typeof yacht.getPlayerView>;

export const helper: GameHelper = {
  goal: 'Score the most points by choosing where to record each set of five dice.',
  steps: [
    {
      text: 'Roll five dice. Tap any you want to keep, then roll the rest. You get up to three rolls per turn.',
      at: '.ychsl-acts',
    },
    {
      text: 'Pick an unused box to see its score. For example, the Sixes box adds up just the sixes.',
    },
    { text: 'Record one score each turn, even if it is zero. Each box can be used only once.' },
    { text: 'Reach 63 points across Ones through Sixes for a 35 point bonus.' },
  ],
  now(v: View, me: string) {
    if (!v.up.includes(me)) return null;
    const rolls = v.cups[me]!.rolls;
    if (!rolls)
      return 'Roll all five dice. Then compare them with the boxes you still need to fill.';
    if (rolls === 3)
      return 'Choose an open box to score. Preview the points before you write them in.';
    return 'Tap dice to keep them and roll the others, or score now if a box fits well.';
  },
};
