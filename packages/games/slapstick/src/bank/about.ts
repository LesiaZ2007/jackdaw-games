import type { Prompt } from './types';

/** Prompts about someone at the table: @ becomes a player who isn't answering. Teasing, never mean. */
export const ABOUT: Prompt[] = [
  {
    q: 'What will @ be arrested for?',
    lines: [
      'Impersonating a goose',
      'Crimes against soup',
      'Loitering with a trombone',
      'Knowing too much about cheese',
    ],
  },
  {
    q: 'What’s hidden under @’s bed?',
    lines: [
      'A second, better bed',
      'All our missing spoons',
      'The understudy',
      'A very patient crab',
    ],
  },
  {
    q: 'What’s written on @’s statue?',
    lines: [
      'It seemed like a good idea',
      'Please stop climbing this',
      'Not to scale',
      'Paid for by a proud mum',
    ],
  },
  {
    q: '@ opens a restaurant. What’s it called?',
    lines: ['You’ll Eat It', 'The Second Smoke Alarm', 'Toast, Probably', 'Bring Your Own Food'],
  },
  {
    q: 'What does @ do when nobody’s watching?',
    lines: ['Bows', 'Rehearses winning', 'Argues with the kettle', 'The other dance'],
  },
  {
    q: 'What’s @’s wrestling name?',
    lines: ['The Mild Inconvenience', 'Doctor Elbows', 'The Polite Avalanche', 'Kevin'],
  },
];
