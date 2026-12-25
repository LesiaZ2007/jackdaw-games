'use client';

import { helper } from './helper';
import type { GameUi } from '@jackdaw/ui';
import { PlayerScreen } from './player';
import { Reveal, TvReveal } from './reveal';
import { TvScreen, WatchScreen } from './tv';

/** Inkling: wood type in two inks. It uses Jackdaw's lobby. */
export const inklingUi: GameUi = {
  helper,
  art: { band: 'azure', field: 'semee', glyph: 'letter' },
  about: {
    description:
      'There is a hidden word, and you get six guesses. Every guess is printed back to you with the letters marked, so each one narrows it down. Play alone, or race the table through the same words.',
    pictures: [
      {
        src: '/games/inkling/phone.webp',
        alt: 'Inkling on a phone: guesses printed in wood type, red and blue where letters are right, with the keys below.',
      },
      {
        src: '/games/inkling/desktop.webp',
        alt: 'Inkling on a laptop: guesses printed in wood type, red and blue where letters are right, with the keys below.',
        desktop: true,
      },
    ],
    steps: [
      'The host picks 4, 5 or 6 letters and how many words to play.',
      'Type a word and press Print.',
      'Two inks tell you how you did. Blue means the letter is in the word, but somewhere else. When red lands on top it turns black: right letter, right place. A letter that stays pale isn’t in the word.',
      'The fewer guesses you need, the more points: 6 for the first try down to 1 for the sixth.',
      'Most points wins, and speed breaks a tie. Once someone finishes, the rest have two and a half minutes.',
    ],
    credit:
      'After Wordle by Josh Wardle and the older pencil game Jotto. The words here are Jackdaw’s own pick. Lettering drawn from Alfa Slab One by JM Solé.',
  },
  optionHelp: {
    letters: {
      '4': 'Short and slippery.',
      '5': 'The classic length.',
      '6': 'More room to be wrong.',
    },
    words: 'Everyone gets the same words, in the same order.',
    strict: {
      true: 'Every clue you’ve found has to be used in your next guess.',
      false: 'Guess anything you like.',
    },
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
