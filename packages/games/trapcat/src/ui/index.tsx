'use client';

import { helper } from './helper';
import type { GameUi } from '@jackdaw/ui';
import { PlayerScreen, Reveal, TvReveal, TvScreen } from './screens';

export const trapcatUi: GameUi = {
  helper,
  art: { band: 'vert', field: 'semee', glyph: 'tabby' },
  about: {
    description:
      'Wall off the courtyard tiles before the tabby slips to the garden wall. Play together against the garden cat, or take turns playing the cat yourselves.',
    steps: [
      'Each turn, block one open courtyard tile with a garden stone.',
      'Then the cat moves one step to a neighboring open tile, trying to reach any edge.',
      'Cut off every path to the edge to trap the cat. The round ends as soon as no way out remains.',
      'In Someone is the cat, players rotate as the cat each round. Escapes score for the cat; traps score for everyone else.',
    ],
    pictures: [
      { src: '/games/trapcat/phone.webp', alt: 'Trap the Cat played on a phone' },
      { src: '/games/trapcat/desktop.webp', alt: 'Trap the Cat played on a laptop', desktop: true },
    ],
  },
  optionHelp: {
    mode: {
      together: 'Everyone works together placing stones against the garden cat.',
      'someone is the cat': 'One player plays the cat each round, rotating through the table.',
    },
    difficulty: {
      easy: 'The garden cat sometimes wanders off the shortest path.',
      normal: 'The garden cat takes a shortest path toward the edge.',
      hard: 'The garden cat chooses the shortest path with the most open alternatives.',
    },
  },
  fit: true,
  edge: true,
  PlayerScreen,
  TvScreen,
  Reveal,
  TvReveal,
};
