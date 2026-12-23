'use client';

import type { GameUi } from '@jackdaw/ui';
import { helper } from './helper';
import { PlayerScreen, Reveal, TvReveal, TvScreen, WatchScreen } from './screens';

/** War: classic card battle across a six-panel Edo-period folding screen. */
export const warUi: GameUi = {
  art: { band: 'azure', field: 'checky', glyph: 'byobu' },
  about: {
    description:
      'Plays like the classic card game War, staged across a six-panel Japanese folding screen. Each clash everyone flips their top card at once. Highest card wins the pile, aces high. A tie launches War with three face-down stakes and a deciding card.',
    steps: [
      'The 52-card deck is dealt evenly among 2 to 4 armies. Nobody sees any deck order.',
      'Each army holds a share of the six-panel screen matching its share of the 52 cards.',
      'Tap March to play one clash, or March 5 to play five clashes in a row quickly.',
      'When two or more top cards tie, War breaks out: three face-down cards and one face-up card.',
      'Quick games end after 26 clashes. Full games end when one army captures all 52 cards or at 300 clashes.',
    ],
    credit:
      'Folding screen layout inspired by Edo-period battle screens in ink and mineral pigment.',
    pictures: [
      { src: '/games/war/phone.webp', alt: 'War played on a phone' },
      { src: '/games/war/desktop.webp', alt: 'War played on a laptop', desktop: true },
    ],
  },
  optionHelp: {
    length: {
      quick: 'Most cards after 26 clashes.',
      full: 'Play until one army holds all 52 cards (capped at 300 clashes).',
    },
  },
  helper,
  fit: true,
  edge: true,
  PlayerScreen,
  TvScreen,
  WatchScreen,
  Reveal,
  TvReveal,
};
