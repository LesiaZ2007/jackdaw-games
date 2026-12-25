'use client';

import { helper } from './helper';
import type { GameUi } from '@jackdaw/ui';
import { LobbySeats, RiskTvLobby } from './lobby';
import { PlayerScreen } from './player';
import { Reveal, TvReveal } from './reveal';
import { TvScreen } from './tv';
import { WatchScreen } from './watch';

/** What happens when the turn clock runs out (rules.ts `timeUp`). */
const LATE = 'When time runs out, any armies left are placed for you and your turn ends.';

/**
 * Risk: catalog art, detail page and screens. It uses Jackdaw's lobby with its own seats (the war
 * council's banners) and its own TV lobby.
 */
export const riskUi: GameUi = {
  helper,
  art: { band: 'tenne', field: 'checky', glyph: 'banners' },
  about: {
    description:
      'Build up armies, attack your neighbors and take over the map. Play the classic world map or one of our own. With secret missions, the first player to finish theirs wins, which keeps a game to about an hour. World domination goes on until one player owns everything.',
    steps: [
      'Territories are dealt at random and armies spread across them (or everyone places theirs at once).',
      'Each turn starts with new armies: a third of your territories (at least 3), plus continent and card bonuses.',
      'Attack a neighbor. Roll one round at a time, or Blitz to fight it out. The defender wins ties.',
      'Take at least one territory and you earn a card. Three of a kind, or one of each, trade in for armies.',
      'End with one move between connected territories. Complete your mission, or take everything, to win.',
    ],
    credit:
      'Based on Risk by Albert Lamorisse, with our own maps and pieces. The sea and the ship come from Abraham Ortelius’s chart of the Pacific, 1589 (public domain). The soldiers are from Jacob de Gheyn’s The Exercise of Arms, 1607 (The Met, CC0), and the sea monsters from Olaus Magnus’s Carta Marina, 1539 (public domain).',
    pictures: [
      {
        src: '/games/risk/phone.webp',
        alt: 'Risk on a phone: the map zoomed in on a few territories with their armies, and whose turn it is.',
      },
      {
        src: '/games/risk/desktop.webp',
        alt: 'Risk on a laptop: the whole map with every army, and whose turn it is beside it.',
        desktop: true,
      },
    ],
  },
  optionHelp: {
    map: {
      World: 'The classic board: 42 territories over six continents.',
      Realm: 'Jackdaw’s own island kingdom: 42 provinces, six regions, a few sea crossings.',
      Skerries: 'An archipelago: 42 territories on fifteen islands, every group reached by sea.',
      'Twin Crowns':
        'Two kingdoms facing each other across a strait, joined only by four stepping stones.',
    },
    goal: {
      'Secret missions':
        'Everyone gets a hidden goal; the first to finish theirs wins. About an hour.',
      'World domination': 'Take every territory on the map. The long game: two hours or more.',
    },
    setup: {
      Quick: 'Territories are dealt at random and armies spread out for you.',
      Draft: 'Territories are dealt, then everyone places their starting armies at once, unseen.',
    },
    cardSets: {
      Rising: 'Each set traded is worth more than the last (4, 6, 8, 10, 12, 15…).',
      Fixed: 'A set’s worth depends on its symbols: 4, 6 or 8 for three alike, 10 for one of each.',
    },
    turnTimer: {
      Off: 'Take as long as you like.',
      '1 minute': LATE,
      '2 minutes': LATE,
      '3 minutes': LATE,
    },
    fog: {
      false: 'Everyone sees the whole map.',
      true: 'You see only your own territories and the ones next door. The rest stays hidden until the end.',
    },
  },
  fit: true,
  edge: 'watch',
  roomy: true,
  simple: true,
  LobbySeats,
  TvLobby: RiskTvLobby,
  PlayerScreen,
  TvScreen,
  WatchScreen,
  Reveal,
  TvReveal,
};
