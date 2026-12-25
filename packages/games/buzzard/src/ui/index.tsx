'use client';

import type { GameUi } from '@jackdaw/ui';
import type { BuzzardTableView } from '../rules';
import { helper } from './helper';
import { PlayerScreen, TvScreen } from './screen';

export const buzzardUi: GameUi = {
  art: { field: 'semee', glyph: 'egg', band: 'gules' },
  fit: true,
  upright: true,
  edge: true,
  PlayerScreen,
  TvScreen,
  helper,
  // Buzzing is a race: everyone should hear about it quickly, and nothing else needs to be.
  livePoll: (t) => {
    const { phase } = t as BuzzardTableView;
    return phase === 'clue' || phase === 'answer' ? 1_000 : null;
  },
  about: {
    description:
      'A quiz board laid out as a drawer of birds’ eggs. Pick a category and an egg, read the clue, and be the first to buzz with the answer. Bigger eggs hold harder clues and more points.',
    pictures: [
      {
        src: '/games/buzzard/phone.webp',
        alt: 'Buzzard on a phone: a clue on a cream card, “The still center of a hurricane”, and below it a big speckled egg lit up as the buzzer, with four players’ scores along the bottom.',
      },
      {
        src: '/games/buzzard/desktop.webp',
        alt: 'Buzzard on a laptop: a drawer of birds’ eggs in five categories, from 100 points at the top to 500 at the bottom, with three eggs already taken and the scores below.',
        desktop: true,
      },
    ],
    steps: [
      'Whoever was right last picks an egg: a category, and how much it’s worth.',
      'Everyone reads the clue. The buzzers open for everyone at the same moment, and the quickest thumb answers.',
      'Type the answer. Small spelling slips are forgiven, and the table can count an answer that was refused.',
      'Right, and you take the points. Wrong, and you lose them while the others get a go.',
      'A cuckoo’s egg hides in the drawer. Whoever finds it stakes points and answers alone.',
      'When the drawer is empty, everyone stakes points on one last clue.',
    ],
    credit:
      'Every clue is Jackdaw’s own. The eggs are from Henry Seebohm’s Coloured Figures of the Eggs of British Birds, 1896 (public domain).',
  },
  optionHelp: {
    length: {
      Quick: '15 eggs and a last clue. About 8 minutes.',
      'One board': '25 eggs and a last clue. About 15 minutes.',
      'Two boards': '50 eggs, the second board worth double, then a last clue. About 30 minutes.',
    },
    time: {
      Quick: '6 seconds to buzz, 12 to type.',
      Normal: '10 seconds to buzz, 20 to type.',
      Relaxed: '15 seconds to buzz, 35 to type.',
    },
    penalty: 'A wrong answer takes away what the egg was worth.',
  },
};
