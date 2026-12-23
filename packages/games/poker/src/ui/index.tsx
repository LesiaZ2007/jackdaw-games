'use client';

import type { GameUi } from '@jackdaw/ui';
import { helper } from './helper';
import { LobbySeats } from './lobby';
import { PlayerScreen } from './player';
import { TvScreen } from './tv';
import { WatchScreen } from './watch';

/** Poker: catalog art, detail page and screens. It uses Jackdaw's own lobby. */
export const pokerUi: GameUi = {
  art: { band: 'vert', field: 'lozengy', glyph: 'cards' },
  helper,
  about: {
    description:
      'No-limit Texas Hold’em, played for chips instead of money. You get two cards only you can see, and five more go face up in the middle for everyone. Bet big when you have it, bluff when you don’t, and win the pot with the best hand or by making everyone else fold.',
    steps: [
      'Everyone starts with the same stack. The two players after the dealer put in the blinds.',
      'You get two cards. Starting after the big blind, fold, call or raise.',
      'Three cards go in the middle (the flop), then one (the turn), then one more (the river), with betting after each.',
      'The best five cards from your two and the middle five take the pot. Side pots are sorted out for you.',
      'Run out of chips and you’re out. When the hands run out, the biggest stack wins.',
    ],
    credit:
      'Texas Hold’em is a traditional card game. The carpet is a Turkish one of 1600 to 1650 (Cleveland Museum of Art, CC0).',
    pictures: [
      {
        src: '/games/poker/phone.webp',
        alt: 'Poker on a phone: the table from your seat, the pot in the middle, your two cards and the betting buttons.',
      },
      {
        src: '/games/poker/desktop.webp',
        alt: 'Poker on a laptop: the whole table with every seat, the cards in the middle and the pot.',
        desktop: true,
      },
    ],
  },
  optionHelp: {
    stack: 'Everyone starts with the same stack.',
    blinds: 'The small and big blind at the start.',
    blindsDouble: {
      Never: 'The blinds stay as they start.',
      'Every 5 hands': 'The blinds double every 5 hands, so the stacks get short fast.',
      'Every 10 hands': 'The blinds double every 10 hands, so the game keeps moving.',
    },
    length: {
      '15 hands': 'Most chips after 15 hands wins, or the last player with chips.',
      '30 hands': 'Most chips after 30 hands wins, or the last player with chips.',
      'Last one standing': 'Play until one player has every chip.',
    },
    turnTimer: 'Out of time, you check if that’s free, otherwise you fold.',
    buyBack: {
      No: 'Out of chips means out of the game.',
      'Once each':
        'Out of chips? Buy back in once for a fresh stack, in the first half of the game (the first 10 hands for Last one standing).',
      'Any time':
        'Out of chips? Buy back in for a fresh stack as often as you like, in the first half of the game (the first 10 hands for Last one standing).',
    },
  },
  fit: true,
  edge: true,
  LobbySeats,
  PlayerScreen,
  TvScreen,
  WatchScreen,
};
