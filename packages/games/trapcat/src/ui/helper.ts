import type { GameHelper } from '@jackdaw/ui';
import type { trapcat } from '../rules';

type View = ReturnType<typeof trapcat.getPlayerView>;

export const helper: GameHelper = {
  goal: 'Block every path to the edge to trap the cat, or reach the edge if you play the cat.',
  steps: [
    { text: 'Check whether you are placing a stone or moving the cat.', at: '.trpgt-say' },
    { text: 'As a blocker, choose an open tile to close it. Try to cut off a route to the edge.' },
    {
      text: 'After each stone, the cat moves to an open neighboring tile. The round ends on escape or when no route remains.',
    },
  ],
  now(v: View, me: string) {
    if (v.done || v.until !== null || v.turn !== me) return null;
    return v.keeper === me
      ? 'Move to an open neighboring tile. Look for a route with more than one exit.'
      : 'Place a stone on an open tile. Try to cut off a short path to the edge.';
  },
};
