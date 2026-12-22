'use client';

import { helper } from './helper';
import type { GameUi } from '@jackdaw/ui';
import { PlayerScreen } from './player';
import { Reveal, TvReveal } from './reveal';
import { TvScreen, WatchScreen } from './tv';

/** Minesweeper: an antique sea chart with raised sand squares and flat water. */
export const soundingsUi: GameUi = {
  helper,
  art: { band: 'azure', field: 'semee', glyph: 'sounding' },
  about: {
    description:
      'Open every safe square without hitting a mine. A number tells you how many mines touch that square. Flag the mines you find, and every board can be solved by logic with no guessing.',
    pictures: [
      {
        src: '/games/soundings/phone.webp',
        alt: 'Minesweeper on a phone: raised sand squares over pale water with numbers showing nearby mines.',
      },
      {
        src: '/games/soundings/desktop.webp',
        alt: 'Minesweeper on a laptop: raised sand squares over pale water with numbers showing nearby mines.',
        desktop: true,
      },
    ],
    steps: [
      'Everyone gets the same boards, with a safe opening already cleared.',
      'Tap a square to open it. A number says how many mines touch that square.',
      'Long-press a square, right-click it, or switch to Flag to place a flag on a mine.',
      'Tap a number once its matching flags are placed to open the remaining squares around it.',
      'You have three lives. A clean board is worth 5 points, minus 2 per mine hit. The third mine ends the board.',
      'Most points wins, with time breaking ties. Once someone finishes, others have two minutes.',
    ],
    credit: 'After Minesweeper. Lettering set in Jost by indestructible type*.',
  },
  optionHelp: {
    charts: 'Everyone gets the same boards, in the same order.',
    size: {
      cove: '7 by 9, with 9 mines. Good for a first game.',
      bay: '8 by 12, with 16 mines.',
      strait: '9 by 14, with 25 mines.',
    },
  },
  fit: true,
  edge: true,
  PlayerScreen,
  TvScreen,
  WatchScreen,
  Reveal,
  TvReveal,
};
