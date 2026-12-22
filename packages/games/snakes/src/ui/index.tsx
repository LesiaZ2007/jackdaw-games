'use client';

import { helper } from './helper';
import type { GameUi } from '@jackdaw/ui';
import { Reveal, TvReveal } from './reveal';
import { PlayerScreen, TvScreen } from './screens';

/** Snakes and Ladders: a Kangra-style ruled board with bamboo ladders and red cobras. */
export const snakesUi: GameUi = {
  helper,
  art: { band: 'vert', field: 'checky', glyph: 'ladder' },
  about: {
    description:
      'Race across a hundred-square boustrophedon board of bamboo ladders and red cobras. Each ascent is named for a virtue and each fall for a vice. First to square 100 wins.',
    pictures: [
      {
        src: '/games/snakes/phone.webp',
        alt: 'Snakes and Ladders on a phone: a ruled 10×10 board with red cobras, bamboo ladders, lac counters, and the die roller below.',
      },
      {
        src: '/games/snakes/desktop.webp',
        alt: 'Snakes and Ladders on a laptop: the full 10×10 board beside the players list, latest journey, and die.',
        desktop: true,
      },
    ],
    steps: [
      'On your turn, tap Roll die. The server rolls through a fair seeded die.',
      'Your lac counter walks square by square, then climbs any ladder or slides down any cobra.',
      'With Exact finish on, overshooting 100 bounces you back by the extra pips.',
      'With Six rolls again on, rolling a six earns another turn unless you just won.',
    ],
    credit: 'Traditional Indian moral board game adapted for Jackdaw.',
  },
  optionHelp: {
    exactFinish: {
      true: 'You must land exactly on 100; extra pips bounce you back.',
      false: 'Reaching or passing 100 wins immediately.',
    },
    sixAgain: {
      true: 'Rolling a six gives you another roll.',
      false: 'Turns always pass to the next player after one roll.',
    },
  },
  fit: true,
  edge: true,
  PlayerScreen,
  TvScreen,
  Reveal,
  TvReveal,
};
