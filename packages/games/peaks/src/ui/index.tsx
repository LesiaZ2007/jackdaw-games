'use client';

import { helper } from './helper';
import type { GameUi } from '@jackdaw/ui';
import { PlayerScreen } from './player';
import { Reveal, TvReveal } from './reveal';
import { TvScreen, WatchScreen } from './tv';

/** TriPeaks: peaks of cards in front of misty mountains at sunset. It uses Jackdaw's lobby. */
export const peaksUi: GameUi = {
  helper,
  art: { band: 'azure', field: 'semee', glyph: 'summit' },
  about: {
    description:
      'Twenty-eight cards stand as three mountains, and you have one day to take them down. The card in the sun is the one to match: take any free card one higher or one lower. Stuck? Let an hour go by. Every day can be cleared before dark.',
    pictures: [
      {
        src: '/games/peaks/phone.webp',
        alt: 'TriPeaks on a phone: three peaks of cards, partly cleared, in front of misty mountains at sunset, with the card to match below.',
      },
      {
        src: '/games/peaks/desktop.webp',
        alt: 'TriPeaks on a laptop: three peaks of cards, partly cleared, in front of misty mountains at sunset, with the card to match below.',
        desktop: true,
      },
    ],
    steps: [
      'Everyone gets the same days. Every card is face up, but one with others in front of it is stuck until they’re gone.',
      'Take a card one higher or one lower than the one in the sun. Kings and aces go together, and suits don’t matter.',
      'Your card becomes the new one in the sun, so keep going: the first card of a run is worth 1, the next 2, and so on.',
      'When nothing fits, turn the next hour. That ends the run.',
      'Reaching a summit is worth 10, then 15, then 25. Clear all three and each hour of light left adds 5.',
      'Most points wins. Once someone finishes, the rest have two minutes.',
    ],
    credit:
      'After TriPeaks, by Robert Hogue. The mountains are from Wang Ximeng’s A Thousand Li of Rivers and Mountains (1113, Palace Museum, public domain).',
  },
  optionHelp: {
    days: 'Everyone gets the same days, in the same order.',
    season: {
      summer: 'Long days: 24 hours of light.',
      autumn: '20 hours of light.',
      winter: 'Short days: 17 hours. Every one still counts.',
    },
  },
  fit: true,
  upright: true,
  edge: true,
  PlayerScreen,
  TvScreen,
  WatchScreen,
  Reveal,
  TvReveal,
};
