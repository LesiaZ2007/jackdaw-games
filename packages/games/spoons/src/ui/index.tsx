'use client';

import type { GameUi } from '@jackdaw/ui';
import type { SpoonsTableView } from '../rules';
import { helper } from './helper';
import { PlayerScreen, Reveal, TvReveal, TvScreen, WatchScreen } from './screens';

/** Spoons: simultaneous-beat card race over a plain cloth and a fan of silver spoons. */
export const spoonsUi: GameUi = {
  art: { band: 'azure', field: 'paly', glyph: 'lovespoon' },
  about: {
    description:
      'Everyone passes a card left at the same moment. Get four of a kind and grab a silver spoon from the table. Once anyone grabs, everyone races for the remaining spoons, and the slowest takes a letter of S-P-O-O-N.',
    steps: [
      'Each active player holds 4 cards. One fewer spoon than players lies on the table.',
      'Each beat, pick one card to pass left. When everyone picks or the beat timer ends, hands shift together.',
      'When you hold four of a kind, grab any spoon to kick off the race.',
      'As soon as a spoon is grabbed, every other player grabs too. Reactions are measured fairly from when each screen shows the grab.',
      'The slowest player or anyone who misses takes a letter. False grabs also take a letter. Last player left wins.',
    ],
    credit:
      'Traditional card game. The spoon is a silver teaspoon in The Metropolitan Museum of Art, released to the public domain.',
    pictures: [
      {
        src: '/games/spoons/phone.webp',
        alt: 'Spoons on a phone, with silver spoons fanned out on a blue cloth and four cards below',
      },
      {
        src: '/games/spoons/desktop.webp',
        alt: 'Spoons on a laptop, with players down both sides of the cloth',
        desktop: true,
      },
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
