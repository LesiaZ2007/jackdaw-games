'use client';

import type { GameUi } from '@jackdaw/ui';
import { helper } from './helper';
import { PlayerScreen, Reveal, TvReveal, TvScreen, WatchScreen } from './screens';

/** Landlord: Song dynasty blue-green landscape (qinglu shanshui) silk palette. */
export const landlordUi: GameUi = {
  art: { band: 'azure', field: 'wavy', glyph: 'handscroll' },
  about: {
    description:
      'Plays like Dou Dizhu: a sharp three-player climbing card game. Bid for three hidden kitty cards to become the landlord, then race to shed all twenty cards while two farmers work together to stop you. Bombs, rockets, and springs double the stake every time.',
    steps: [
      'Each of the three players gets 17 cards, with 3 held back in the kitty.',
      'Bid 1, 2, or 3, or pass. The highest bidder becomes the landlord, reveals and takes the kitty, and leads first.',
      'If everyone passes, redeal. After two redeals the first bidder must take it for 1.',
      'Play a valid combination (single, pair, triple, straight, pair straight, airplane, four with wings, bomb, or rocket) that beats the last play, or pass.',
      'Two consecutive passes clears the table so the last player leads fresh. Each bomb, rocket, or spring doubles the stake.',
      'First player to empty their hand wins the hand for their side. Scores carry across 3, 6, or 9 hands.',
    ],
    credit:
      'Traditional Chinese climbing card game. Styled after Song dynasty blue-green landscape scrolls.',
    pictures: [
      { src: '/games/landlord/phone.webp', alt: 'Landlord played on a phone' },
      { src: '/games/landlord/desktop.webp', alt: 'Landlord played on a laptop', desktop: true },
    ],
  },
  optionHelp: {
    hands: 'Scores carry across every hand; highest total wins.',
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
