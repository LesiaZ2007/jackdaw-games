import type { GameHelper } from '@jackdaw/ui';
import type { backgammon } from '../rules';

type View = ReturnType<typeof backgammon.getPlayerView>;

export const helper: GameHelper = {
  goal: 'Take all 15 pieces off the board first to score points and reach the match target.',
  steps: [
    {
      text: 'Check whose turn it is. The higher opening roll goes first and uses both numbers.',
      at: '.bgm-status',
    },
    {
      text: 'Move one piece by each number, using the same piece twice if you like. Matching dice give you four moves of that size.',
    },
    {
      text: 'Two enemy pieces block a space. Land on one alone to send it to the middle, where it must start over.',
    },
    {
      text: 'Once all your pieces are in your last six spaces, use the dice to move them off the board.',
    },
  ],
  now(v: View, me: string) {
    if (v.toAct !== me) return null;
    if (v.phase === 'double')
      return 'Take to play for double points or drop to give up this game at its current value.';
    if (v.phase === 'roll')
      return v.canDouble
        ? 'Roll the dice, or offer to double the points first if you feel ahead.'
        : 'Roll the dice. Try to keep your pieces in pairs.';
    if (v.side !== null && v.pos.bar[v.side])
      return 'Bring your pieces back from the middle first. Each die gives a possible entry space.';
    return 'Move by one die at a time. Try to leave pairs so your pieces are safe.';
  },
};
