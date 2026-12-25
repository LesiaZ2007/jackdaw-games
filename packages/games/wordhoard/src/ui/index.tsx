'use client';

import { helper } from './helper';
import type { GameUi } from '@jackdaw/ui';
import { LobbySeats } from './lobby';
import { PlayerScreen } from './player';
import { Reveal, TvReveal } from './reveal';
import { TvScreen } from './tv';
import { WatchScreen } from './watch';

/** Letterhoard: catalog art, detail page and screens. */
export const wordhoardUi: GameUi = {
  helper,
  art: { band: 'azure', field: 'semee', glyph: 'tiles' },
  about: {
    description:
      'A crossword game with letter tiles. Build off the words already on the board, land your big letters on bonus squares, and watch what you leave open for the next player. Every word has to be real, and the game checks for you.',
    steps: [
      'Everyone draws seven tiles. The first word has to cover the star in the middle.',
      'On your turn, lay tiles in a single line that connects to the board. Every new word you make scores.',
      'Each letter has a value, and bonus squares double or triple a letter or word. Play all seven tiles for 50 extra.',
      'You can also swap tiles or pass. With five or more players, partners share a rack and a score.',
      'Once the bag is empty and someone plays their last tile, they collect the points left on every rack. Highest score wins.',
    ],
    credit:
      'A classic crossword tile game, with our own board and tile mix. Words come from ENABLE (public domain).',
    pictures: [
      {
        src: '/games/wordhoard/phone.webp',
        alt: 'Scrabble on a phone: the pouch of tiles and the Ledger button, the scores with the player to move marked, the board with its bonus squares marked 2L, 3W and so on and their key, and your rack of seven tiles.',
      },
      {
        src: '/games/wordhoard/desktop.webp',
        alt: 'Scrabble on a laptop: the board, the scores, the ledger of words played with their meanings, and your rack and buttons.',
        desktop: true,
      },
    ],
  },
  optionHelp: {
    pairs: {
      'Past four players':
        'With five or more players you play in pairs, sharing a rack and a score. Up to four, everyone plays alone.',
      Always: 'Everyone plays in pairs, sharing a rack and a score. Needs at least three players.',
    },
    turnTimer: 'Out of time, your turn passes.',
  },
  fit: true,
  upright: true,
  edge: true,
  LobbySeats,
  PlayerScreen,
  TvScreen,
  WatchScreen,
  Reveal,
  TvReveal,
};
