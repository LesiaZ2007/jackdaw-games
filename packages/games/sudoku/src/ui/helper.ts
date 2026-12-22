import type { GameHelper } from '@jackdaw/ui';
import type { sudoku } from '../rules';

type View = ReturnType<typeof sudoku.getPlayerView>;

export const helper: GameHelper = {
  goal: 'Finish the most grids correctly, with faster times breaking ties.',
  steps: [
    {
      text: 'Select an empty square and tap a digit to fill it. The starting numbers stay in place.',
      at: '.sdkbr-pad',
    },
    { text: 'Use each digit exactly once in every row, column and outlined box.' },
    {
      text: 'Turn on Notes to record possible digits. Check the row, column and box before entering a final choice.',
    },
  ],
  now(v: View, me: string) {
    if (v.run.over || v.board >= v.run.count || !v.run.players.includes(me)) return null;
    const left = v.grid.split('.').length - 1;
    return left
      ? `You have ${left} ${left === 1 ? 'blank' : 'blanks'}. Try a nearly full row and check which digits can fit.`
      : 'Check for repeated digits in each row, column and box.';
  },
};
