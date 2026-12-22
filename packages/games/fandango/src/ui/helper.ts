import type { GameHelper } from '@jackdaw/ui';
import type { fandango } from '../rules';

type View = ReturnType<typeof fandango.getPlayerView>;

export const helper: GameHelper = {
  goal: 'Solve the most grids of suns and moons, with faster times breaking ties.',
  steps: [
    { text: 'Tap an empty square once for a sun, twice for a moon and again to clear it.' },
    {
      text: 'Give every row and column equal numbers of suns and moons. Never put three alike in a row or column.',
    },
    { text: 'An equals sign joins matching symbols. A multiplication sign joins opposites.' },
    {
      text: 'Use Undo to take back one change or Clear to remove all your entries.',
      at: '.fd-tools',
    },
  ],
  now(v: View, me: string) {
    if (v.over || !v.puzzle || !v.players.includes(me)) return null;
    return v.mine.some(Boolean)
      ? 'Check rows and columns for three alike, then compare the symbols on each side of a sign.'
      : 'Start near a pair of matching symbols. A third in a row would break the rule.';
  },
};
