'use client';

import type { GameUi } from '@jackdaw/ui';
import { PlayerScreen } from './player';
import { Reveal, TvReveal } from './reveal';
import { TvScreen, WatchScreen } from './tv';

/** Soundings: a sea chart whose coast draws back as you open the water. It uses Jackdaw's lobby. */
export const soundingsUi: GameUi = {
  art: { band: 'azure', field: 'semee', glyph: 'sounding' },
  about: {
    description:
      'The bay is mined and nobody has charted it. Open the water one square at a time: each number tells you how many mines are around it. Work out where they are, mark them, and keep your ship afloat. No chart ever needs a guess.',
    pictures: [
      {
        src: '/games/soundings/phone.webp',
        alt: 'Soundings on a phone: a sea chart being filled in, open water in blue with the numbers on it and sand still to sound.',
      },
      {
        src: '/games/soundings/desktop.webp',
        alt: 'Soundings on a laptop: a sea chart being filled in, open water in blue with the numbers on it and sand still to sound.',
        desktop: true,
      },
    ],
    steps: [
      'Everyone gets the same charts, with some water already open.',
      'Tap a square to open it. A number counts the mines in the eight squares around it.',
      'Sure there’s a mine? Hold the square, or switch to Mark, to ring it.',
      'Tap a number whose mines are all marked to open the rest around it.',
      'You have three hulls. A chart with none lost is worth 5 points, and 2 less for each mine you hit. The third sinks you.',
      'Most points wins, and speed breaks a tie. Once someone finishes, the rest have two minutes.',
    ],
    credit: 'After Minesweeper. Lettering set in Jost by indestructible type*.',
  },
  optionHelp: {
    charts: 'Everyone gets the same charts, in the same order.',
    size: {
      cove: '7 by 9, with 9 mines. Good for a first go.',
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
