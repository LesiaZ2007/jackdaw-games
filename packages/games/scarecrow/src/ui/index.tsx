'use client';

import type { GameUi } from '@jackdaw/ui';
import { PlayerScreen } from './player';
import { Reveal, TvReveal } from './reveal';
import { TvScreen, WatchScreen } from './tv';

/** Scarecrow: heavy type on rules across a mustard field, and the crows. It uses Jackdaw's lobby. */
export const scarecrowUi: GameUi = {
  art: { band: 'sable', field: 'semee', glyph: 'crow' },
  about: {
    description:
      'A phrase is hidden behind blanks. Call letters one at a time: a right one fills every place it goes, and a wrong one brings a crow. Finish the phrase before the seventh crow lands, alone or against the table.',
    pictures: [
      {
        src: '/games/scarecrow/phone.webp',
        alt: 'Scarecrow on a phone: a phrase in heavy black type on a mustard field, with the letters below.',
      },
      {
        src: '/games/scarecrow/desktop.webp',
        alt: 'Scarecrow on a laptop: a phrase in heavy black type on a mustard field, with the letters below.',
        desktop: true,
      },
    ],
    steps: [
      'The host picks how many phrases to play and what they’re about.',
      'Tap a letter. If it’s in the phrase, it goes in everywhere it belongs.',
      'If it isn’t, a crow lands on the fence. Seven crows and the phrase is theirs.',
      'A phrase found with no crows is worth 7 points, and one less for each crow.',
      'Most points wins, and speed breaks a tie. Once someone finishes, the rest have a minute and a half.',
    ],
    credit:
      'After the old pencil game Hangman. The crow is from an 18th-century plate by François-Nicolas Martinet. Lettering drawn from Alfa Slab One by JM Solé.',
  },
  optionHelp: {
    phrases: 'Everyone gets the same phrases, in the same order.',
    kind: {
      any: 'A bit of everything.',
      animals: 'Fur, fins and feathers.',
      food: 'Things to eat and drink.',
      places: 'Cities, landmarks and wild places.',
      home: 'Things around the house.',
      sayings: 'Things people say.',
    },
  },
  fit: true,
  edge: true,
  PlayerScreen,
  TvScreen,
  WatchScreen,
  Reveal,
  TvReveal,
};
