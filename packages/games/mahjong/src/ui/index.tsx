'use client';

import type { GameUi } from '@jackdaw/ui';
import { coachLine } from './coach-text';
import { PlayerScreen, Reveal, TvReveal, TvScreen, WatchScreen } from './screens';

/** Mahjong: simplified Hong Kong rules, taught as you play, with solid tiles on a table of old lacquer or silk. */
export const mahjongUi: GameUi = {
  art: { band: 'vert', field: 'fretty', glyph: 'mjtile' },
  about: {
    description:
      'The real four-player game, made for people who have never played. Draw a tile, throw one away, and be first to turn your hand into four sets and a pair. It sorts your tiles, says what each choice makes, and explains the points at the end.',
    steps: [
      'Everyone has 13 tiles. On your turn you draw one and throw one away.',
      'A set is three of the same tile, or a run like 4-5-6 in one suit. You need four sets and a pair.',
      'If someone throws away a tile that finishes a set, you can take it. Runs can only be taken from the player before you.',
      'With Wild tile on, the next tile after the one turned up is wild. Keep it for a hidden set or pair. Nobody can take a discarded wild.',
      'A tile can also be taken to win, and winning comes before anything else.',
      'When you win, everyone pays you. Rarer hands are worth more, and whoever throws you the winning tile pays double.',
    ],
    credit:
      'Simplified Hong Kong style Mahjong. Tile artwork from the public-domain (CC0) riichi-mahjong-tiles set by FluffyStuff. The tabletops are a Ryukyuan lacquer tray and a Chinese silk sutra cover from The Metropolitan Museum of Art, both public domain.',
    pictures: [
      { src: '/games/mahjong/phone.webp', alt: 'Mahjong played on a phone' },
      {
        src: '/games/mahjong/desktop.webp',
        alt: 'Mahjong played on a laptop',
        desktop: true,
      },
    ],
  },
  helper: {
    goal: 'Be first to turn your tiles into four sets and a pair.',
    steps: [
      {
        text: 'These are your tiles, sorted for you. A set is three of the same, or a run like 4-5-6 in one suit.',
        at: '.mjong-hand',
      },
      {
        text: 'On your turn you get a new tile. Tap one you don’t need, then throw it away.',
        at: '.mjong-hand',
      },
      {
        text: 'Whatever was thrown away last shows in the middle. The wall around it is what’s left to draw.',
        at: '.mjong-table-wrap',
      },
      {
        text: 'If you can use that tile, buttons appear here. Each one says what it makes and if it’s a good idea.',
        at: '.mjong-actions',
      },
      {
        text: 'If Wild tile is on, keep marked tiles to fill gaps. You can’t use them in a claimed set.',
        at: '.mjong-hand',
      },
      { text: 'Not sure what to throw? Suggest marks one and says why.', at: '.mjong-suggest-btn' },
    ],
    now: (view, me) => coachLine(view, me),
  },
  optionHelp: {
    length: {
      one: 'One quick hand.',
      east: 'Everyone gets a turn as dealer. Highest score wins.',
    },
    claimSeconds: {
      '8': '8 seconds to take a thrown tile.',
      '15': '15 seconds to take a thrown tile.',
      '0': 'Wait for everyone to decide.',
    },
    wildTile: {
      off: 'Play without wild tiles.',
      on: 'Turn up a tile. The next kind is wild in your hand. Discarded wilds stay out.',
    },
    westernNumbers: {
      on: 'A small number or letter in each corner.',
      off: 'Traditional tiles only.',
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
