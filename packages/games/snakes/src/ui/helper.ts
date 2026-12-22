import type { GameHelper } from '@jackdaw/ui';
import type { snakes } from '../rules';

type View = ReturnType<typeof snakes.getPlayerView>;

export const helper: GameHelper = {
  goal: 'Be the first to reach square 100.',
  steps: [
    {
      text: 'Tap Roll die on your turn. Your piece moves forward by the number you roll.',
      at: '.snkpt-roll',
    },
    {
      text: 'Land at the foot of a ladder to climb it. Land on a snake’s head to slide down to its tail.',
    },
    { text: 'If the game requires an exact finish, each step past 100 takes you back a square.' },
  ],
  now(v: View, me: string) {
    if (!v.canRoll || v.turn !== me || v.winners.length) return null;
    if (v.options.exactFinish && v.positions[me]! > 94)
      return 'Roll the die. You need to land exactly on 100 or the extra steps take you back.';
    return v.options.sixAgain
      ? 'Roll the die. A six earns another roll if you are still playing.'
      : 'Roll the die. Watch where you land for a ladder or a snake.';
  },
};
