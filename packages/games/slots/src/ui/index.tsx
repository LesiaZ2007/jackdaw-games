'use client';

import type { GameUi } from '@jackdaw/ui';
import { helper } from './helper';
import { PlayerScreen, Reveal, TvScreen, WatchScreen } from './screens';

/** Slots: al-Jazari's elephant clock with reels behind its arches (play chips only). */
export const slotsUi: GameUi = {
  art: { band: 'azure', field: 'semee', glyph: 'howdah' },
  about: {
    description:
      'A slot machine built into a medieval elephant clock. Everyone has the same number of pulls at their own pace, with play chips and no real money. Line up three alike, let an elephant stand in for anything, and race your friends to the shared pot. Whoever won the most at the end takes the game.',
    steps: [
      'Everyone starts with 200 play chips. Pick a stake, then drag the falcon lever down or press Pull.',
      'Three alike on the middle row pay from 2 to 80 times your stake. Two alike from the left give it back.',
      'An elephant stands for any symbol.',
      'One pull in ten the clock strikes, and that pull pays double.',
      'Part of every stake goes into a pot everyone shares. Two elephants on your line take it all.',
      'When everyone has used their pulls, the player who won the most chips wins. If nobody is ahead, the house does.',
    ],
    credit:
      'The machine, the elephant and every symbol are from al-Jazari’s Book of the Knowledge of Ingenious Mechanical Devices (1206), in the copy painted in 1315 (The Metropolitan Museum of Art, public domain).',
    pictures: [
      { src: '/games/slots/phone.webp', alt: 'Slots played on a phone' },
      { src: '/games/slots/desktop.webp', alt: 'Slots played on a laptop', desktop: true },
    ],
  },
  optionHelp: {
    pulls: {
      '15': 'A few minutes.',
      '30': 'The usual length.',
      '50': 'A long sitting.',
    },
  },
  helper,
  fit: true,
  edge: true,
  PlayerScreen,
  TvScreen,
  WatchScreen,
  Reveal,
};
