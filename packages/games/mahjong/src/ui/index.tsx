'use client';

import type { GameUi } from '@jackdaw/ui';
import { coachLine } from './coach-text';
import { PlayerScreen, Reveal, TvReveal, TvScreen, WatchScreen } from './screens';

/** Mahjong: beginner-friendly four-player simplified Hong Kong style on an inlaid lacquer table. */
export const mahjongUi: GameUi = {
  art: { band: 'vert', field: 'fretty', glyph: 'mjtile' },
  about: {
    description:
      'Plays like Hong Kong Mahjong, taught in plain words as you go. Four players draw and discard from a square wall of 136 tiles, aiming to build four sets (three or four of a kind, or a run of three in one suit) and a pair — or seven pairs, or thirteen orphans. No minimum points are required to win.',
    steps: [
      'Each player holds 13 tiles; East starts with 14. On your turn, draw one tile and throw one away.',
      'Your hand groups itself into finished sets, almost-sets, and loose tiles so patterns stand out immediately.',
      'When someone throws away a tile you need, you can claim it to win, make a three or four of a kind (Pung or Kong), or make a run (Chow) from the player right before you.',
      'Wins come first, then three or four of a kind, then runs. Tap Suggest anytime to mark a recommended discard.',
      'No minimum points to win: plain hands win too. Each scoring pattern doubles the base payment up to a cap of 6 points.',
      'Win off a discard and the discarder pays double while the others pay single; self-draw and all three others pay double. Scores stay zero-sum.',
    ],
    credit:
      'Simplified Hong Kong style Mahjong. Tile artwork from the public-domain (CC0) riichi-mahjong-tiles set by FluffyStuff.',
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
    goal: 'Build four sets (three or four of a kind, or a run of three in one suit) and a pair to call Mahjong first.',
    steps: [
      {
        text: 'The square wall shrinks as tiles are drawn. Each player’s discards lie inside on their side, with the newest tile raised.',
        at: '.mjong-table',
      },
      {
        text: 'Your tiles sort themselves into finished sets, almost-sets, and loose tiles. Tap a tile once to lift it, and again to throw it away.',
        at: '.mjong-hand',
      },
      {
        text: 'When you can claim a discard or declare a win, clear buttons appear here with plain advice on whether it helps.',
        at: '.mjong-actions',
      },
      {
        text: 'Tap Suggest to highlight one recommended tile to throw away whenever it is your turn.',
        at: '.mjong-suggest-btn',
      },
      {
        text: 'Other players’ winds, scores, tile counts, and open sets appear here.',
        at: '.mjong-seats',
      },
    ],
    now: (view, me) => coachLine(view, me),
  },
  optionHelp: {
    length: {
      one: 'A quick single hand.',
      east: 'Play until all four players have dealt and lost the deal once.',
    },
    claimSeconds: {
      '8': '8 s to claim or pass on a discard.',
      '15': '15 s to claim or pass on a discard (default).',
      '0': 'No time limit for claiming discards.',
    },
    westernNumbers: {
      on: 'Shows small corner numbers and letters (E, S, W, N, R, G, W) on every tile.',
      off: 'Shows the traditional tile faces with no corner labels.',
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
