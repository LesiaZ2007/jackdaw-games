'use client';

import { helper } from './helper';
import type { GameUi } from '@jackdaw/ui';
import { PlayerScreen } from './player';
import { Reveal, TvReveal } from './reveal';
import { TvScreen, WatchScreen } from './tv';

/** Hangman: heavy type on rules across a misty field, and the crows. It uses Jackdaw's lobby. */
export const scarecrowUi: GameUi = {
  helper,
  art: { band: 'sable', field: 'semee', glyph: 'crow' },
  about: {
    description:
      'A phrase is hidden behind blanks. Call letters one at a time: a right one fills every place it goes, and a wrong one brings a crow. Finish the phrase before the seventh crow lands, alone or against the table.',
    pictures: [
      {
        src: '/games/scarecrow/phone.webp',
        alt: 'Hangman on a phone: a phrase in heavy type over a misty field, with the letters below.',
      },
      {
        src: '/games/scarecrow/desktop.webp',
        alt: 'Hangman on a laptop: a phrase in heavy type over a misty field, with the letters below.',
        desktop: true,
      },
    ],
    steps: [
      'The host picks where phrases come from: the list, one player at a time, or everyone writing one for somebody else.',
      'Tap a letter. If it’s in the phrase, it goes in everywhere it belongs.',
      'If it isn’t, a crow lands on the fence. Seven crows and the phrase is theirs.',
      'A phrase found with no crows is worth 7 points, and one less for each crow.',
      'Taking turns, whoever chose the phrase scores the crows an average guesser drew, but nothing if nobody finds it.',
      'Writing for each other, everyone writes at once and gets a different phrase. You score a point for each crow yours drew, if it was found.',
      'Most points wins. With the list, speed breaks a tie, and once someone finishes the rest have a minute and a half.',
    ],
    credit:
      'After the old pencil game Hangman. The crow is from an 18th-century plate by François-Nicolas Martinet. Lettering drawn from Alfa Slab One by JM Solé.',
  },
  optionHelp: {
    from: {
      list: 'Everyone races through the same phrases.',
      players: 'One player puts in a phrase and everyone else guesses it.',
      eachOther: 'Everyone writes a phrase for somebody else, all at once, then guesses their own.',
    },
    turns: 'How many phrases each player writes, when players write them.',
    phrases: 'From the list: everyone gets the same ones, in the same order.',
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
