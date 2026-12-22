'use client';
import { helper } from './helper';
import type { GameUi } from '@jackdaw/ui';
import { PlayerScreen, TvScreen, Reveal, TvReveal } from './screens';
export const pairsUi: GameUi = {
  helper,
  art: { band: 'azure', field: 'fretty', glyph: 'twins' },
  about: {
    description:
      'Find the twins in a medieval bestiary, from the whale to the tiny hedgehog. Play alone for a quick time or collect more pairs than your friends.',
    steps: [
      'Choose two face-down cards. Everyone sees what you turn up.',
      'Keep a match and play again. Otherwise both cards turn back and the next player goes.',
      'When the table is clear, the most pairs wins. Playing solo? Try to finish in as few tries as you can.',
    ],
    pictures: [
      { src: '/games/pairs/phone.webp', alt: 'Concentration played on a phone' },
      { src: '/games/pairs/desktop.webp', alt: 'Concentration played on a laptop', desktop: true },
    ],
  },
  optionHelp: {
    size: {
      small: '12 cards, 6 pairs.',
      medium: '20 cards, 10 pairs.',
      large: '32 cards, 16 pairs.',
    },
  },
  fit: true,
  edge: true,
  PlayerScreen,
  TvScreen,
  Reveal,
  TvReveal,
};
