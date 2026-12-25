'use client';

import { helper } from './helper';
import type { GameUi } from '@jackdaw/ui';
import { PlayerScreen, Reveal, TvReveal, TvScreen } from './screens';

/** Yacht: an 1860s regatta print, a ship's log and five boxwood dice. */
export const yachtUi: GameUi = {
  helper,
  art: { band: 'azure', field: 'wavy', glyph: 'cutter' },
  about: {
    description:
      'Roll five dice up to three times, holding the ones you like, then fill one box on your card. Your boat sails as far as your score. Thirteen rounds, and the biggest total wins.',
    pictures: [
      {
        src: '/games/yacht/phone.webp',
        alt: 'Yacht on a phone: boats racing across a bay, the scorecard, and five wooden dice with two held.',
      },
      {
        src: '/games/yacht/desktop.webp',
        alt: 'Yacht on a laptop: boats racing across a bay, everyone’s scores in a log, and the dice.',
        desktop: true,
      },
    ],
    steps: [
      'Roll all five. Tap the dice you want to hold and roll the rest, up to three rolls.',
      'Tap a box to see what your dice are worth there, then write it. Each box is used once.',
      'If nothing fits, some box gets a zero.',
      'Sixty-three or more in Ones to Sixes adds 35. Three of each gets you there.',
      'Five of a kind is a yacht, worth 50.',
    ],
  },
  optionHelp: {
    pace: {
      turns: 'One at a time. Everyone watches the dice.',
      together: 'Everyone rolls at once, much quicker with a crowd.',
    },
    extra: 'After a 50 in the Yacht box, each further yacht adds 100.',
  },
  fit: true,
  upright: true,
  edge: true,
  PlayerScreen,
  TvScreen,
  Reveal,
  TvReveal,
};
