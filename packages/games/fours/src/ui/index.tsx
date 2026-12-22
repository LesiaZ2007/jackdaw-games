'use client';

import { helper } from './helper';
import type { GameUi } from '@jackdaw/ui';
import { PlayerScreen } from './player';
import { Reveal, TvReveal } from './reveal';
import { TvScreen, WatchScreen } from './tv';

/** Four of a Kind: sixteen wooden picture blocks. It uses Jackdaw's lobby. */
export const foursUi: GameUi = {
  helper,
  art: { band: 'tenne', field: 'checky', glyph: 'drawers' },
  about: {
    description:
      'Sixteen wooden blocks, a word on each, and four hidden groups of four. Some words look like they belong in two places. Find all four before you run out of tries, alone or against the table.',
    pictures: [
      {
        src: '/games/fours/phone.webp',
        alt: 'Four of a Kind on a phone: sixteen words on blocks that together carry a bird engraving, with the players and the choices.',
      },
      {
        src: '/games/fours/desktop.webp',
        alt: 'Four of a Kind on a laptop: sixteen words on blocks that together carry a bird engraving, with the players and the choices.',
        desktop: true,
      },
    ],
    steps: [
      'Tap four words you think go together, then press Match.',
      'A right four turns over: the backs join into a picture and show what the words had in common.',
      'A wrong four costs a try. You have four for each puzzle.',
      'Every group is worth a point, and so is every try left once you’ve found all four.',
      'Most points wins, and speed breaks a tie. Once someone finishes, the rest have three minutes.',
    ],
    credit:
      'After Connections by The New York Times and the connecting wall on Only Connect. Every puzzle here was written for Jackdaw. The birds are from John Gould’s Birds of Europe (1837).',
  },
  optionHelp: {
    boards: 'Everyone gets the same puzzles, in the same order.',
    hints: {
      true: 'A wrong four with three that belong together says “One away”.',
      false: 'A wrong four is just wrong.',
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
