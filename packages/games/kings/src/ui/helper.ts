import type { GameHelper } from '@jackdaw/ui';
import type { kings } from '../rules';

type View = ReturnType<typeof kings.getPlayerView>;

export const helper: GameHelper = {
  goal: 'Solve the most boards by placing one king in each row, column and color, with speed breaking ties.',
  steps: [
    { text: 'Look for a small patch of one color. Exactly one of its squares must hold a king.' },
    { text: 'Tap once to cross out a square, twice to place a king and again to clear it.' },
    {
      text: 'Keep kings apart, even diagonally. After placing one, rule out its neighbors and the rest of its row, column and color.',
    },
    { text: 'Use Undo to take back a move or Clear to start the board again.', at: '.kg-tools' },
  ],
  now(v: View, me: string) {
    if (v.over || !v.puzzle || !v.players.includes(me)) return null;
    return v.mine.length
      ? 'Check around each king, including the corners. Cross out spots another king cannot use.'
      : 'Start with a color that covers very few squares. Compare the rows it can use.';
  },
};
