'use client';

import type { GameUi } from '@jackdaw/ui';
import { PlayerScreen } from './player';
import { Reveal, TvReveal } from './reveal';
import { TvScreen, WatchScreen } from './tv';

/** Whereabouts: the world in two inks, and every guess flown home. It uses Jackdaw's lobby. */
export const whereaboutsUi: GameUi = {
  art: { band: 'gules', field: 'semee', glyph: 'route' },
  about: {
    description:
      'A place comes up and everyone puts a pin where they think it is: cities, capitals, landmarks and natural wonders. Then every pin flies to the right spot, and the closest scores the most. Play alone or with up to 15.',
    pictures: [
      {
        src: '/games/whereabouts/phone.webp',
        alt: 'Whereabouts on a phone: a map of the world in vermilion and paper, with a line from each pin to the right place.',
      },
      {
        src: '/games/whereabouts/desktop.webp',
        alt: 'Whereabouts on a laptop: a map of the world in vermilion and paper, with a line from each pin to the right place.',
        desktop: true,
      },
    ],
    steps: [
      'Everyone gets the same place at the same time.',
      'Drag and pinch the map, tap to put your pin down, and move it as often as you like.',
      'Press “Pin it here” when you’re sure. If the time runs out, your pin goes in where it is.',
      'A pin within about 15 miles scores 1,000, and further ones less and less.',
      'Most points after the last place wins.',
    ],
    credit:
      'Map and cities from Natural Earth, landmark positions from Wikidata, both public domain.',
  },
  optionHelp: {
    places: 'About half a minute each.',
    kind: {
      mix: 'A bit of everything.',
      cities: 'Big and well-known cities that aren’t capitals.',
      capitals: 'All around the world, small ones too.',
      landmarks: 'Buildings, ruins, mountains and islands. You aren’t told the country.',
    },
    seconds: 'If everyone’s in, nobody waits.',
  },
  fit: true,
  edge: true,
  PlayerScreen,
  TvScreen,
  WatchScreen,
  Reveal,
  TvReveal,
};
