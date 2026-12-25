'use client';

import { helper } from './helper';
import type { GameUi } from '@jackdaw/ui';
import { LobbySeats } from './lobby';
import { PlayerScreen } from './player';
import { Reveal, TvReveal } from './reveal';
import { TvScreen } from './tv';
import { WatchScreen } from './watch';

/** Wavelength: catalog art, detail page and screens. It uses Jackdaw's lobby. */
export const wavelengthUi: GameUi = {
  helper,
  art: { band: 'purpure', field: 'bendy', glyph: 'dial' },
  about: {
    description:
      'One of you can see where a target sits on a dial between two opposites, like Cold and Hot. You give a clue that lands right there, and your team turns the dial to where they think you mean. The closer it lands, the more you score, and arguing over the needle is half the fun.',
    steps: [
      'The psychic sees a hidden target and picks one of two cards, like Underrated to Overrated.',
      'They give a clue that fits the target, such as “Pineapple on pizza”.',
      'Their team drags the dial to where they think the clue points and locks it in.',
      'In Teams, the other team calls whether the target is left or right of the needle, for a point.',
      'The shutter opens: 4 for the bullseye, 3 or 2 nearby. First to the goal wins, or play set rounds together.',
    ],
    credit:
      'Wavelength is by Alex Hague, Justin Vickers and Wolfgang Warsch. Played here by its rules, with Jackdaw’s own spectrum cards.',
    pictures: [
      {
        src: '/games/wavelength/phone.webp',
        alt: 'Wavelength on a phone: you’re the psychic, with the scoring wedge open on an engraved half dial, two cards to choose from and a box for your clue.',
      },
      {
        src: '/games/wavelength/desktop.webp',
        alt: 'Wavelength on a laptop: the engraved dial fills the table with its scoring wedge open, and your clue goes below.',
        desktop: true,
      },
    ],
  },
  optionHelp: {
    mode: {
      Teams: 'Two teams take turns, and the other team can steal a point. Needs 4 or more.',
      Together: 'Everyone on one team, playing for the best score.',
    },
    teams: {
      Random: 'Teams are dealt at random when the game starts.',
      Chosen: 'The host puts everyone on Sun or Moon above. They stay for Play again.',
    },
    guessing: {
      'Shared dial': 'One dial anyone on the team can drag. It locks when most of the team agrees.',
      'Everyone guesses':
        'Everyone sets their own dial in secret. The team’s guess is the average.',
    },
    length: {
      Short: 'Teams play to 7. Together plays 5 rounds.',
      Standard: 'Teams play to 10. Together plays 7 rounds.',
      Long: 'Teams play to 15. Together plays 10 rounds.',
    },
    timer: 'When time runs out, the dial locks where it is.',
  },
  fit: true,
  edge: true,
  roomy: false,
  TvReveal,
  LobbySeats,
  PlayerScreen,
  TvScreen,
  WatchScreen,
  Reveal,
};
