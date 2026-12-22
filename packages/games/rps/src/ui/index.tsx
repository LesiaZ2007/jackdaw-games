'use client';

import { helper } from './helper';
import type { GameUi } from '@jackdaw/ui';
import { PlayerScreen } from './player';
import { TvScreen } from './tv';
import { WatchScreen } from './watch';

/** Rock Paper Scissors: catalog art, detail page and screens. */
export const rpsUi: GameUi = {
  helper,
  art: { band: 'purpure', field: 'paly', glyph: 'rps' },
  about: {
    description:
      'Everyone throws at the same time. You score a point for every player your throw beats, so it pays to guess what the rest of the table will pick. Most points after the last round wins.',
    steps: [
      'Pick rock, paper or scissors. Nobody sees it yet.',
      'Once everyone has picked, all the throws are revealed at once.',
      'You score a point for each player you beat.',
      'Most points after the last round wins. Ties share the win.',
    ],
    credit: 'The playground classic. It’s also the game we test Jackdaw with.',
    pictures: [
      {
        src: '/games/rps/phone.webp',
        alt: 'Rock Paper Scissors on a phone: everyone around a measuring mat with their throws face down, the scores, and a rock, a sheet of paper and scissors to pick from.',
      },
      {
        src: '/games/rps/desktop.webp',
        alt: 'Rock Paper Scissors on a laptop: the measuring mat on the left, with the round-by-round scores and the three throws beside it.',
        desktop: true,
      },
    ],
  },
  fit: true,
  edge: true,
  optionHelp: {
    rounds: 'How many throws before the scores are added up. Each round takes a few seconds.',
  },
  PlayerScreen,
  TvScreen,
  WatchScreen,
};
