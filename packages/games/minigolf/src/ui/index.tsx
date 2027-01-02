'use client';

import type { GameUi } from '@jackdaw/ui';
import { helper } from './helper';
import { PlayerScreen, Reveal, TvReveal, TvScreen, WatchScreen } from './screens';

export const minigolfUi: GameUi = {
  art: { band: 'tenne', field: 'lozengy', glyph: 'putt' },
  about: {
    description:
      'Play together on the lawn, out on the pier and up in the snow. Everyone putts at once. Other balls pass right through yours. The fewest strokes wins.',
    steps: [
      'Choose 3, 6, 9 or 18 holes. Mixed visits all three places. A named course continues to the next place after six holes.',
      'Drag back anywhere to aim and set power. More dots means a harder putt. Release to putt or slide back to cancel.',
      'You can also tap the arrows, set power and press Putt. On a keyboard, use left and right to aim, up and down for power and Space to putt.',
      'Flowers slow you down. Ice carries you farther. Follow the gold arrows for a boost. Enter a pipe at the arrow inside the ring.',
      'Time the gates and paddles. Water costs one extra stroke and sends you back to your last spot.',
      'Each hole ends at seven strokes per player, or eight on par 5. Once a person finishes, others have 60 seconds left.',
    ],
    credit: 'Ground textures from Poly Haven, CC0',
    pictures: [
      {
        src: '/games/minigolf/phone.webp',
        alt: 'Mini Golf on a phone: a lawn with two bushes and two flower beds, dots leading from the ball, and the flag at the far end.',
      },
      {
        src: '/games/minigolf/desktop.webp',
        alt: 'Mini Golf on a laptop: the hole turned sideways, dots showing the way the putt will go, and everyone’s score beside it.',
        desktop: true,
      },
    ],
  },
  optionHelp: {
    holes: {
      '3': 'A quick round.',
      '6': 'Six holes, one full place or a mix.',
      '9': 'Half the full course.',
      '18': 'Play every hole.',
    },
    course: {
      Mixed: 'Visit all three places, even in a short round.',
      Lawn: 'Start among hedges, flowers and a windmill. Pier comes next.',
      Pier: 'Start on the docks with bridges and bouncing buoys. Snow comes next.',
      Snow: 'Start on icy slopes among the pines. Lawn comes next.',
    },
  },
  helper,
  fit: true,
  upright: true,
  edge: true,
  livePollMs: 1000,
  PlayerScreen,
  TvScreen,
  WatchScreen,
  Reveal,
  TvReveal,
};
