'use client';

import type { GameUi } from '@jackdaw/ui';
import { PlayerScreen } from './player';
import { Reveal, TvReveal } from './reveal';
import { TvScreen, WatchScreen } from './tv';

/** Four of a Kind: an apothecary cabinet of sixteen drawers. It uses Jackdaw's lobby. */
export const foursUi: GameUi = {
  art: { band: 'tenne', field: 'checky', glyph: 'drawers' },
  about: {
    description:
      'Sixteen words, each on its own drawer, and four hidden groups of four. Some words look like they belong in two places. Sort the whole cabinet before you run out of keys, alone or against the table.',
    steps: [
      'Tap four drawers you think go together, then press Sort.',
      'A right four moves to the top and shows what they had in common.',
      'A wrong four costs a key. You have four keys for each cabinet.',
      'Every group is worth a point, and so is every key left once all four are sorted.',
      'Most points wins, and speed breaks a tie. Once someone finishes, the rest have three minutes.',
    ],
    credit:
      'After Connections by The New York Times and the connecting wall on Only Connect. Every puzzle here was written for Jackdaw.',
  },
  optionHelp: {
    boards: 'Everyone gets the same cabinets, in the same order.',
    hints: {
      true: 'A wrong four with three that belong together says “One away”.',
      false: 'A wrong four is just wrong.',
    },
  },
  fit: true,
  PlayerScreen,
  TvScreen,
  WatchScreen,
  Reveal,
  TvReveal,
};
