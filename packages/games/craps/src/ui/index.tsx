'use client';

import type { GameUi } from '@jackdaw/ui';
import { helper } from './helper';
import { PlayerScreen, Reveal, TvScreen, WatchScreen } from './screens';

/** Craps: thrown on the dicers' table from a 13th-century book of games (play chips only). */
export const crapsUi: GameUi = {
  art: { band: 'azure', field: 'lozengy', glyph: 'bonedice' },
  about: {
    description:
      'One player has the dice and everyone bets on them at once, with play chips and no real money. Back the shooter on the pass line or bet against, take a number and hope it keeps coming up, and groan together when the 7 arrives. Craps grew out of Hazard, a dice game played since the Middle Ages, so the table here is a medieval one.',
    steps: [
      'Everyone starts with 200 play chips and sets their bets before each roll. Then the shooter throws.',
      'On the first roll of a round, 7 or 11 wins the pass line, and 2, 3 or 12 loses it. Any other total becomes the point.',
      'With a point set, the pass line wins if the point comes up again before a 7. Don’t pass is the other way round, except that a first-roll 12 gives the bet back.',
      'Bets on 4, 5, 6, 8, 9 and 10 pay every time that number comes up while there is a point. A 7 loses them all.',
      'The field, any 7 and any craps are settled by the next roll. The field pays even money, or double on 2 and 12.',
      'A 7 with a point set ends the round and passes the dice on. When the rolls run out the last round is finished, and whoever won the most chips wins. If nobody is ahead, the house does.',
    ],
    credit:
      'The hall, the table and the dicers are from the Book of Dice in Alfonso X’s Book of Games (Seville, 1283; public domain).',
    pictures: [
      { src: '/games/craps/phone.webp', alt: 'Craps played on a phone' },
      { src: '/games/craps/desktop.webp', alt: 'Craps played on a laptop', desktop: true },
    ],
  },
  optionHelp: {
    rolls: {
      '15': 'A short table. The last round is always finished.',
      '25': 'The usual length. The last round is always finished.',
      '40': 'A long table. The last round is always finished.',
    },
    betTime: {
      off: 'No clock. The dice go once everyone has set their bets.',
      '30': '30 seconds to bet before each roll.',
      '60': '60 seconds to bet before each roll.',
    },
  },
  helper,
  fit: true,
  edge: true,
  PlayerScreen,
  TvScreen,
  WatchScreen,
  Reveal,
};
