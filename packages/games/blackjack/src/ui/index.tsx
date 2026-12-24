'use client';

import type { GameUi } from '@jackdaw/ui';
import { helper } from './helper';
import { PlayerScreen, Reveal, TvReveal, TvScreen } from './screens';

/** Blackjack: a half-round marquetry table and mother-of-pearl counters. */
export const blackjackUi: GameUi = {
  art: { band: 'sable', field: 'lozengy', glyph: 'twentyone' },
  helper,
  about: {
    description:
      'Bet your counters, then try to get closer to 21 than the dealer without going over. Everyone plays their hand at the same time, so nobody waits for a turn. The most counters at the end wins.',
    credit:
      'Playing cards from an 18th-century Paris-pattern woodcut deck by G. de Paris, Bibliothèque nationale de France (Gallica), public domain.',
    pictures: [
      {
        src: '/games/blackjack/phone.webp',
        alt: 'Blackjack on a phone: an inlaid half-round table with the dealer’s card, and your hand below it.',
      },
      {
        src: '/games/blackjack/desktop.webp',
        alt: 'Blackjack on a laptop: players around an inlaid half-round table, with cards and pearl counters.',
        desktop: true,
      },
    ],
    steps: [
      'Bet some counters. Everyone starts with 100.',
      'Number cards count their number, face cards 10, and an ace 1 or 11.',
      'Hit for another card or stand to stop. Over 21 loses at once.',
      'Double your bet for exactly one more card, or split a pair into two hands.',
      'The dealer draws to 17. Beat that total to win your bet. An ace with a ten is a blackjack and pays half as much again.',
      'Run out and the house lends you 40, which counts against you at the end.',
    ],
  },
  optionHelp: { rounds: 'About a minute each.' },
  fit: true,
  edge: true,
  PlayerScreen,
  TvScreen,
  Reveal,
  TvReveal,
};
