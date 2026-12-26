'use client';

import type { GameUi } from '@jackdaw/ui';
import { helper } from './helper';
import { PlayerScreen, Reveal, TvReveal, TvScreen, WatchScreen } from './screens';

/** Go Fish: out at sea, with a fish for every rank. */
export const gofishUi: GameUi = {
  art: { band: 'azure', field: 'wavy', glyph: 'gyotaku' },
  about: {
    description:
      'Plays like the classic family card game: collect four of a kind to catch its fish. Ask another player for a rank you hold: if they have it, they hand them all over and you go again. Otherwise, go fish: draw a card from the sea. The game ends when all thirteen fish are caught, and the most fish wins.',
    steps: [
      'Two or three players are dealt seven cards each; four to six players get five each. The rest are in the sea.',
      'On your turn, pick a rank from your hand, tap another player, and ask them for that rank.',
      'If they hold any of that rank, they hand them all over and you go again.',
      'If not, you draw one card from the sea. Draw the rank you asked for and you go again; otherwise play passes.',
      'Four of a kind catches that fish right away, and it hangs on your line. If your hand empties while there are cards in the sea, you draw one.',
      'The game ends when all thirteen fish are caught. Most fish wins, ties shared.',
    ],
    credit:
      'Traditional card game. Fish from Marcus Elieser Bloch’s Allgemeine Naturgeschichte der Fische (1782–1795), public domain, scanned by the New York Public Library.',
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
