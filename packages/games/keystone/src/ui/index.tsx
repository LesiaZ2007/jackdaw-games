'use client';

import { helper } from './helper';
import type { GameUi } from '@jackdaw/ui';
import { PlayerScreen } from './player';
import { Reveal, TvReveal } from './reveal';
import { TvScreen, WatchScreen } from './tv';

/** Keystone: letters cut in an arch, and a wall built of the words. It uses Jackdaw's lobby. */
export const keystoneUi: GameUi = {
  helper,
  art: { band: 'gules', field: 'semee', glyph: 'arch' },
  about: {
    description:
      'Seven letters stand in an arch. Find as many words in them as you can before the time is up, and put the keystone, the letter at the top, in every one. Each word you find is a brick in your wall. Play alone or with up to 15.',
    pictures: [
      {
        src: '/games/keystone/phone.webp',
        alt: 'Keystone on a phone: seven letters on the stones of an arch, with the keystone in red and a wall of found words below, against a flowered tapestry.',
      },
      {
        src: '/games/keystone/desktop.webp',
        alt: 'Keystone on a laptop: seven letters on the stones of an arch, with the keystone in red and a wall of found words below, against a flowered tapestry.',
        desktop: true,
      },
    ],
    steps: [
      'Everyone gets the same seven letters at the same time.',
      'Tap letters to spell a word of four or more. You can use a letter as often as you like.',
      'Every word needs the red letter at the top.',
      'Four letters score 1. Longer words score a point a letter.',
      'A word with all seven letters scores 7 more. There’s always at least one.',
      'At the end, words that only you found count double.',
    ],
    credit:
      'Words from ENABLE, public domain. SCOWL, copyright Kevin Atkinson, says which are common.',
  },
  optionHelp: {
    minutes: 'Everyone plays at once.',
    double: 'Counted at the end. It makes no difference if you play alone.',
  },
  fit: true,
  upright: true,
  edge: true,
  PlayerScreen,
  TvScreen,
  WatchScreen,
  Reveal,
  TvReveal,
};
