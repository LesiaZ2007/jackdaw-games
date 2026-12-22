import type { GameHelper } from '@jackdaw/ui';
import type { zap } from '../rules';

type View = ReturnType<typeof zap.getPlayerView>;

export const helper: GameHelper = {
  goal: 'Solve the most grids by drawing a single path through every square, with speed breaking ties.',
  steps: [
    {
      text: 'Press on 1 and drag up, down, left or right. Visit the numbers in order and finish on the last one.',
    },
    {
      text: 'Use each square exactly once. Stay on your side of walls and leave a way to reach empty corners.',
    },
    {
      text: 'Drag back along your line to undo a turn, or use Clear to start over.',
      at: '.zp-tools',
    },
  ],
  now(v: View, me: string) {
    if (v.over || !v.puzzle || !v.players.includes(me)) return null;
    return v.mine.length
      ? 'Continue to the next number in order. Check that your line leaves a way into every corner.'
      : 'Start at 1 and drag toward 2. Leave room to visit every square before the last number.';
  },
};
