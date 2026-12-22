'use client';

import type { GameUi } from '@jackdaw/ui';
import { PlayerScreen } from './player';
import { Reveal, TvReveal } from './reveal';
import { TvScreen, WatchScreen } from './tv';

/** Inkling: a printer's proof sheet. It uses Jackdaw's lobby. */
export const inklingUi: GameUi = {
  art: { band: 'azure', field: 'semee', glyph: 'letter' },
  about: {
    description:
      'There is a hidden word, and you get six guesses. Every guess is printed back to you with the letters marked, so each one narrows it down. Play alone, or race the table through the same words.',
    steps: [
      'The host picks 4, 5 or 6 letters and how many words to play.',
      'Type a word and press Print.',
      'A solid blue block is the right letter in the right place. A half-inked block is in the word, somewhere else. A faint letter isn’t in it.',
      'The fewer guesses you need, the more points: 6 for the first try down to 1 for the sixth.',
      'Most points wins, and speed breaks a tie. Once someone finishes, the rest have two and a half minutes.',
    ],
    credit:
      'After Wordle by Josh Wardle and the older pencil game Jotto. The words here are Jackdaw’s own pick.',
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
  PlayerScreen,
  TvScreen,
  WatchScreen,
  Reveal,
  TvReveal,
};
