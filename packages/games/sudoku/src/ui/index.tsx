'use client';

import { helper } from './helper';
import type { GameUi } from '@jackdaw/ui';
import { PlayerScreen } from './player';
import { Reveal, TvReveal } from './reveal';
import { TvScreen, WatchScreen } from './tv';

/** Sudoku: an Edo print of a bridge, crossed as the grid fills. It uses Jackdaw's lobby. */
export const sudokuUi: GameUi = {
  helper,
  art: { band: 'azure', field: 'lozengy', glyph: 'digits' },
  about: {
    description:
      'Fill the grid so every row, column and box holds each digit once. Everyone gets the same grid, and each digit you place takes you further over the bridge. First to the far bank wins.',
    pictures: [
      {
        src: '/games/sudoku/phone.webp',
        alt: 'Sudoku on a phone: a wooden bridge with players walking over it, the grid below, and the digits to place.',
      },
      {
        src: '/games/sudoku/desktop.webp',
        alt: 'Sudoku on a laptop: the grid on the left, and the bridge, digits and race on the right.',
        desktop: true,
      },
    ],
    steps: [
      'Tap a square, then a digit. The small number under each digit is how many are still to place.',
      'Turn on Notes to pencil in maybes. Placing a digit clears the same note from its row, column and box.',
      'Two of the same digit in a row, column or box turn red.',
      'Others see how full your grid is, never what’s in it.',
      'Once someone is across, the rest have three minutes. Playing alone, you can ask for hints.',
    ],
    credit: 'Lettering set in Shippori Mincho by FONTDASU.',
  },
  optionHelp: {
    size: { full: 'Nine by nine.', quick: 'Six by six, a few minutes.' },
    level: {
      easy: 'Plenty of clues.',
      medium: 'Fewer clues, no guessing.',
      hard: 'You’ll want notes.',
    },
    boards: 'Everyone gets the same puzzles, in the same order.',
  },
  fit: true,
  edge: true,
  PlayerScreen,
  TvScreen,
  WatchScreen,
  Reveal,
  TvReveal,
};
