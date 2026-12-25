'use client';

import type { GameUi } from '@jackdaw/ui';
import { helper } from './helper';
import { LobbySeats } from './lobby';
import { PlayerScreen, Reveal, TvReveal, TvScreen, WatchScreen } from './screens';

/** Fish (Literature): the Roman fish mosaic from Pompeii, octopus against lobster. */
export const fishUi: GameUi = {
  art: { band: 'azure', field: 'wavy', glyph: 'octopus' },
  about: {
    description:
      'Also known as Literature or Canadian Fish. Two teams try to collect nine sets of six cards by asking the other team for exactly the card they need. Nothing is written down, so you win by remembering who asked for what.',
    steps: [
      'All 54 cards are dealt out. The sets are 2 to 7 and 9 to ace in each suit, plus the four 8s with both jokers.',
      'On your turn, ask someone on the other team for one card, from a set you already have a card of.',
      'If they have it, they tap to hand it over and you ask again. If not, it’s their turn.',
      'When your team has a whole set, declare it by saying who holds each card.',
      'Get it right and your team wins the set. Get any card wrong and the other team does. First to five sets wins.',
    ],
    credit:
      'Traditional card game. The mosaic is from Pompeii, about 100 BC, now in the National Archaeological Museum, Naples. Photo by Carole Raddato.',
    pictures: [
      { src: '/games/fish/phone.webp', alt: 'Fish played on a phone' },
      { src: '/games/fish/desktop.webp', alt: 'Fish played on a laptop', desktop: true },
    ],
  },
  optionHelp: {
    declare: {
      'Any time': 'Declare a set whenever you’re sure, even on someone else’s turn.',
      'On your turn': 'Wait for your own turn to declare a set.',
    },
    teams: {
      Random: 'Teams are dealt at random when the game starts.',
      Chosen: 'The host puts everyone on Octopus or Lobster above. They stay for Play again.',
    },
  },
  helper,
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
