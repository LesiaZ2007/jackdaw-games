'use client';

import { helper } from './helper';
import type { GameUi } from '@jackdaw/ui';
import { Reveal, TvReveal } from './reveal';
import { PlayerScreen, TvScreen } from './screens';

/** Chinese Checkers: a marble star set in a six-sided board on a tiled floor, and six kinds of polished stone. */
export const starsUi: GameUi = {
  helper,
  art: { band: 'vert', field: 'lozengy', glyph: 'star' },
  about: {
    description:
      'Race your ten polished stones across a 121-hole marble star into the opposite point. Step to an adjacent hole or chain jumps over any neighboring stones. First to fill their target triangle with at least one stone of their own wins.',
    pictures: [
      {
        src: '/games/stars/phone.webp',
        alt: 'Chinese Checkers on a phone: a marble star set in a six-sided board with moons and stars, and red, blue and yellow stones.',
      },
      {
        src: '/games/stars/desktop.webp',
        alt: 'Chinese Checkers on a laptop: a marble star on a tiled floor, each player’s name beside their point.',
        desktop: true,
      },
    ],
    steps: [
      'Tap one of your stones to light every hole it can reach by a single step or chained hops.',
      'Tap a lit destination hole to preview the path, then confirm with Move it.',
      'You may hop over your own stones or opponents’ stones, never removing them.',
      'The standard anti-blocking rule applies: fill all ten holes of your target point with at least one of your own stones to win.',
    ],
    credit: 'Traditional six-pointed star race game (Sternhalma) adapted for Jackdaw.',
  },
  optionHelp: {},
  fit: true,
  edge: true,
  PlayerScreen,
  TvScreen,
  Reveal,
  TvReveal,
};
