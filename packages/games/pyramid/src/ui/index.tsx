'use client';

import type { GameUi } from '@jackdaw/ui';
import { helper } from './helper';
import { PlayerScreen } from './player';
import { Reveal, TvReveal } from './reveal';
import { TvScreen, WatchScreen } from './tv';

/** Pyramid: Egyptian blue faience tiles and carved limestone, about 1300 BC. */
export const pyramidUi: GameUi = {
  art: { band: 'azure', field: 'lozengy', glyph: 'pyramid' },
  about: {
    description:
      'Plays like classic Pyramid solitaire: twenty-eight cards stand in a limestone pyramid, framed with Egyptian faience. Remove uncovered pairs that add to 13, or clear Kings alone. Play solo with Undo and Hint, or race friends through the same deals.',
    steps: [
      'A card is free when neither card beneath it remains on the pyramid.',
      'Tap two free cards that add to 13 to remove them (Ace is 1, Jack 11, Queen 12). Kings (13) come off alone with a single tap.',
      'You can also pair a free pyramid card with the top card of the waste pile, or remove a King from the waste.',
      'Tap the stock pile to turn the next card onto the waste. When the stock runs out, you can turn the waste back over up to the chosen pass limit.',
      'Clear all twenty-eight pyramid cards to win. If no moves remain after the final pass, the board ends honestly with your count left.',
    ],
    credit:
      'Traditional solitaire. Surface inspired by New Kingdom faience tiles and limestone relief.',
    pictures: [
      { src: '/games/pyramid/phone.webp', alt: 'Pyramid played on a phone' },
      { src: '/games/pyramid/desktop.webp', alt: 'Pyramid played on a laptop', desktop: true },
    ],
  },
  optionHelp: {
    boards: 'Everyone gets the same deals, in the same order.',
    passes: {
      '1': 'One pass through the stock only. Tightest challenge.',
      '2': 'Two passes through the stock.',
      '3': 'Three passes through the stock. Most forgiving.',
    },
  },
  helper,
  fit: true,
  edge: true,
  PlayerScreen,
  TvScreen,
  WatchScreen,
  Reveal,
  TvReveal,
};
