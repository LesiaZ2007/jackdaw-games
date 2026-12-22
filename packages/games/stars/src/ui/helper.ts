import type { GameHelper } from '@jackdaw/ui';
import type { stars } from '../rules';

type View = ReturnType<typeof stars.getPlayerView>;

export const helper: GameHelper = {
  goal: 'Fill the ten holes in the opposite tip of the star first, with at least one stone of your own there.',
  steps: [
    {
      text: 'Tap one of your stones to see where it can land. You can move to an empty neighboring hole.',
    },
    {
      text: 'You can also hop over a stone of any color into the empty hole beyond it. Join several hops in one move.',
    },
    {
      text: 'Tap a lit hole to preview the path, then press Move it. Stones you hop over stay in place.',
      at: '.strmq-btn--go',
    },
  ],
  now(v: View, me: string) {
    if (!v.canMove || v.turn !== me || v.winners.length) return null;
    return 'Select a stone and compare the lit holes. A chain of hops can carry you farther than one step.';
  },
};
