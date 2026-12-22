'use client';

import { helper } from './helper';
import type { GameUi } from '@jackdaw/ui';
import { PlayerScreen, Reveal, TvReveal, TvScreen } from './screens';

/** Dominoes: carved bone and ebony on the felt lid of an Italian marquetry casket. */
export const dominoesUi: GameUi = {
  helper,
  art: { band: 'vert', field: 'lozengy', glyph: 'domino' },
  about: {
    description:
      'Take turns adding to the line, matching the number at either end. Empty your hand first and score every pip the others are left holding.',
    pictures: [
      {
        src: '/games/dominoes/phone.webp',
        alt: 'Dominoes on a phone: a line of bone tiles on green felt, with your own tiles below.',
      },
      {
        src: '/games/dominoes/desktop.webp',
        alt: 'Dominoes on a laptop: a long line of bone tiles on green felt inside an inlaid border.',
        desktop: true,
      },
    ],
    steps: [
      'The highest double leads. After that, whoever won the last hand does.',
      'Add a tile to either end of the line, matching numbers. Doubles lie across it.',
      'Nothing fits? Draw from the boneyard until something does. When it is empty, your turn is skipped.',
      'First to run out scores all the pips left in other hands.',
      'If nobody can move, the lightest hand scores the difference.',
    ],
  },
  optionHelp: {
    rules: {
      draw: 'Can’t go? Draw until you can.',
      block: 'No drawing. Can’t go? You’re skipped.',
      fives: 'Draw, and score whenever the two ends add up to a multiple of five.',
    },
    target: 'Points from every hand add up.',
    partners: 'Four players, in pairs across the table.',
  },
  fit: true,
  edge: true,
  PlayerScreen,
  TvScreen,
  Reveal,
  TvReveal,
};
