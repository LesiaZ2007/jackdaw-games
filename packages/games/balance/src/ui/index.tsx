'use client';

import type { GameUi } from '@jackdaw/ui';
import { helper } from './helper';
import { PlayerScreen, Reveal, TvReveal, TvScreen, WatchScreen } from './screens';

/** On Balance: medieval brass balance scale word-matching party game. */
export const balanceUi: GameUi = {
  art: { band: 'purpure', field: 'semee', glyph: 'scales' },
  about: {
    description:
      'Plays like Apples to Apples: each round one describing word sits as a lead weight on one pan of a medieval balance scale. Everyone else lays a thing card from their hand of seven. All cards are shuffled anonymously onto the other pan, and the judge (or a group vote) tips the beam toward the best match.',
    steps: [
      'A describing card sits on the left pan with two short synonyms under it.',
      'Play one card from your hand of seven that best fits: clever, literal, or absurd.',
      'Played cards are shuffled without names so nobody can tell who laid what.',
      'In judge mode, the rotating judge picks the winner. In vote mode, everyone votes except for their own card.',
      'The winning card drops the right pan and scores one round point. First to the target wins.',
    ],
    credit:
      'Every describing card and thing card is original. Styled after a medieval painted book of trades.',
    pictures: [
      { src: '/games/balance/phone.webp', alt: 'On Balance played on a phone' },
      { src: '/games/balance/desktop.webp', alt: 'On Balance played on a laptop', desktop: true },
    ],
  },
  optionHelp: {
    target: {
      '3': 'Quick game to 3 round wins.',
      '5': 'Standard game to 5 round wins.',
      '7': 'Longer game to 7 round wins.',
    },
    mode: {
      judge: 'A rotating judge picks the winning card each round.',
      vote: 'Everyone votes except for their own card. Ties share points.',
    },
    timer: {
      off: 'No clock. Play at your own pace.',
      '60': '60 seconds per phase. Late players lay a random card.',
    },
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
