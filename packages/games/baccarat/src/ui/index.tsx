'use client';

import type { GameUi } from '@jackdaw/ui';
import { helper } from './helper';
import { PlayerScreen, Reveal, TvScreen, WatchScreen } from './screens';

/** Baccarat: dealt from a 15th-century hunting deck (play chips only). */
export const baccaratUi: GameUi = {
  art: { band: 'vert', field: 'semee', glyph: 'stag' },
  about: {
    description:
      'Two hands, one question: which comes closer to nine? Everyone bets at once on the Player, the Banker or a tie, with play chips and no real money, and then the cards decide. There is nothing to learn beyond that, so it suits a full room. It is dealt here from the oldest full deck of playing cards that survives, over a medieval stag hunt.',
    steps: [
      'Everyone starts with 200 play chips and bets at the same time on the Player, the Banker or a tie.',
      'Both hands get two cards. Aces count 1, tens and pictures nothing, and only the last digit of the total matters.',
      'An 8 or 9 on two cards ends the hand. Otherwise each side may draw a third card by fixed rules.',
      'The closer hand to nine wins and pays even money. A Banker win with a 6 pays half. A tie pays 8 to 1 and gives back bets on either side.',
      'You can also bet that a side’s first two cards are a pair, which pays 11 to 1.',
      'After the last hand, whoever won the most chips wins. If nobody is ahead, the house does.',
    ],
    credit:
      'The cards are the Cloisters Playing Cards (South Netherlands, about 1475–80; The Metropolitan Museum of Art, public domain). The hunt is from a 15th-century copy of Gaston Phébus’s Book of the Hunt (public domain).',
    pictures: [
      { src: '/games/baccarat/phone.webp', alt: 'Baccarat played on a phone' },
      { src: '/games/baccarat/desktop.webp', alt: 'Baccarat played on a laptop', desktop: true },
    ],
  },
  optionHelp: {
    hands: {
      '10': 'A short shoe.',
      '20': 'The usual length.',
      '30': 'A long shoe.',
    },
    betTime: {
      off: 'No clock. The cards come out once everyone has bet.',
      '30': '30 seconds to bet on each hand.',
      '60': '60 seconds to bet on each hand.',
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
