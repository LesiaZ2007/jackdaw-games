'use client';

import type { GameUi } from '@jackdaw/ui';
import { helper } from './helper';
import { PlayerScreen, Reveal, TvReveal, TvScreen, WatchScreen } from './screens';

/** Go Fish: Japanese gyotaku fish prints on muted washi paper. */
export const gofishUi: GameUi = {
  art: { band: 'azure', field: 'wavy', glyph: 'gyotaku' },
  about: {
    description:
      'Plays like the classic family card game: collect four of a kind to press a fish print into your book. Ask another player for a rank you hold: if they have it, they hand them all over and you go again. Otherwise, go fish from the pond. All thirteen books complete the catch, and the most books wins.',
    steps: [
      'Two or three players are dealt seven cards each; four to six players get five each. The rest wait in the pond.',
      'On your turn, pick a rank from your hand, tap another player, and ask them for that rank.',
      'If they hold any of that rank, they hand them all over and you go again.',
      'If not, you draw one card from the pond. Draw the rank you asked for and you go again; otherwise play passes.',
      'Four of a kind is a book, stamped and laid down right away. If your hand empties while the pond has cards, you draw one.',
      'The game ends when all thirteen books are stamped. Most books wins, ties shared.',
    ],
    credit: 'Traditional card game. Inspired by traditional Japanese gyotaku fish prints.',
    pictures: [
      { src: '/games/gofish/phone.webp', alt: 'Go Fish played on a phone' },
      { src: '/games/gofish/desktop.webp', alt: 'Go Fish played on a laptop', desktop: true },
    ],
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
