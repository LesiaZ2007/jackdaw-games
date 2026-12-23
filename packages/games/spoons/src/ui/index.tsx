'use client';

import type { GameUi } from '@jackdaw/ui';
import type { SpoonsTableView } from '../rules';
import { helper } from './helper';
import { PlayerScreen, Reveal, TvReveal, TvScreen, WatchScreen } from './screens';

/** Spoons: simultaneous-beat card race over a banquet table of carved Welsh love spoons. */
export const spoonsUi: GameUi = {
  art: { band: 'azure', field: 'paly', glyph: 'lovespoon' },
  about: {
    description:
      'Plays like Spoons in fair simultaneous beats. Every beat, all players pick one card to pass left at once. Get four of a kind and grab a carved wooden spoon from the center ring. Once anyone grabs, everyone races for the remaining spoons, and the slowest takes a letter of S-P-O-O-N.',
    steps: [
      'Each active player holds 4 cards. One fewer spoon than players sits on the oak banquet table.',
      'Each beat, pick one card to pass left. When everyone picks or the beat timer ends, hands shift together.',
      'When you hold four of a kind, grab any carved spoon to kick off the race.',
      'As soon as a spoon is grabbed, every other player grabs too. Reactions are measured fairly from when each screen shows the grab.',
      'The slowest player or anyone who misses takes a letter. False grabs also take a letter. Last player left wins.',
    ],
    credit: 'Carved spoon motifs inspired by 17th to 19th century Welsh wooden love spoons.',
    pictures: [
      { src: '/games/spoons/phone.webp', alt: 'Spoons played on a phone' },
      { src: '/games/spoons/desktop.webp', alt: 'Spoons played on a laptop', desktop: true },
    ],
  },
  optionHelp: {
    beatSec: {
      '5': 'Fast 5-second beats.',
      '8': 'Standard 8-second beats.',
      '12': 'Relaxed 12-second beats.',
    },
    letters: {
      '3': 'Shorter game: S-P-O and you are out.',
      '5': 'Classic length: S-P-O-O-N and you are out.',
    },
  },
  helper,
  fit: true,
  edge: true,
  // Each phone times its own grab, so a second's delay costs nobody anything.
  livePoll: (table) => {
    const { phase } = table as SpoonsTableView;
    return phase === 'beat' || phase === 'grab' ? 1000 : null;
  },
  PlayerScreen,
  TvScreen,
  WatchScreen,
  Reveal,
  TvReveal,
};
