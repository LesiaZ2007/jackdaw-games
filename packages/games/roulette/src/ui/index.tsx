'use client';

import type { GameUi } from '@jackdaw/ui';
import { helper } from './helper';
import { PlayerScreen, Reveal, TvReveal, TvScreen, WatchScreen } from './screens';

/** Roulette: medieval Wheel of Fortune single-zero table game (play chips only). */
export const rouletteUi: GameUi = {
  art: { band: 'tenne', field: 'lozengy', glyph: 'fortune' },
  about: {
    description:
      'Plays like European single-zero Roulette using play chips only, with no real money anywhere. Everyone starts with 100 play chips and bets at the same time on a medieval Wheel of Fortune. Once all players lock in their bets or pass, the wheel spins. Most play chips after the last spin wins.',
    steps: [
      'Everyone starts with 100 play chips. Select a chip value (1, 5, 10, or 25) to build your bets.',
      'Wager on straight numbers (35:1), dozens or columns (2:1), or red, black, odd, even, low, and high (1:1).',
      'Tap Place bets to send all your spots together, or tap Pass to hold your chips for this spin.',
      'The wheel spins only after betting closes. If you run out of chips, you receive one 10-chip loan from the house.',
      'The player with the most play chips after the final spin wins.',
    ],
    credit:
      'The wheel, its riders and Fortune come from the 12th-century Hortus Deliciarum, in the 19th-century copy of its paintings (public domain).',
    pictures: [
      { src: '/games/roulette/phone.webp', alt: 'Roulette played on a phone' },
      { src: '/games/roulette/desktop.webp', alt: 'Roulette played on a laptop', desktop: true },
    ],
  },
  optionHelp: {
    spins: {
      '5': 'Short table of 5 spins.',
      '10': 'Standard table of 10 spins.',
      '15': 'Long table of 15 spins.',
    },
    betTime: {
      off: 'No clock. The wheel spins once everyone bets or passes.',
      '30': '30 seconds to place bets each spin.',
      '60': '60 seconds to place bets each spin.',
    },
  },
  helper,
  fit: true,
  upright: true,
  edge: true,
  PlayerScreen,
  TvScreen,
  WatchScreen,
  Reveal,
  TvReveal,
};
