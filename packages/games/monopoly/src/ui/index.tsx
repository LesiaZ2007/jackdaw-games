'use client';

import { helper } from './helper';
import type { GameUi } from '@jackdaw/ui';
import { PlayerScreen } from './player';
import { Reveal } from './reveal';
import { TvReveal } from './tv-reveal';
import { TvScreen } from './tv';
import { WatchScreen } from './watch';

/** Monopoly: the classic board, printed. It uses Jackdaw's lobby. */
export const monopolyUi: GameUi = {
  helper,
  art: { band: 'vert', field: 'fretty', glyph: 'house' },
  about: {
    description:
      'Go around the board buying streets, railroads and utilities. Own a whole color group and you can build houses and hotels, and the rent climbs fast. Trade to finish your sets, mortgage when money runs short, and keep going until everyone else is bankrupt.',
    steps: [
      'Roll the dice and move. Pass GO and collect $200.',
      'Land on a deed nobody owns and buy it, or let it go to auction, where anyone can bid.',
      'Land on someone else’s deed and pay rent. A full color group doubles it, and houses raise it far more.',
      'Own a whole group and build on it evenly, one house at a time, up to a hotel.',
      'Trade deeds and mortgage to stay afloat. Last player not bankrupt wins, or the richest after the set rounds.',
    ],
    credit:
      'Monopoly is a trademark of Hasbro. Played here by the classic rules on the classic board. The town in the middle is London in 1572, by Braun and Hogenberg (public domain).',
    pictures: [
      {
        src: '/games/monopoly/phone.webp',
        alt: 'Monopoly on a phone: the printed board with its color bands and tokens, everyone’s cash and bank notes below, and the Roll the dice plaque.',
      },
      {
        src: '/games/monopoly/desktop.webp',
        alt: 'Monopoly on a laptop: the whole board with every street named, and each player’s cash, your deeds and your bank notes beside it.',
        desktop: true,
      },
    ],
  },
  optionHelp: {
    board: {
      Classic:
        'The classic board: Mediterranean Avenue to Boardwalk, the four railroads and the utilities.',
      'Market town':
        'The same game on a board of our own: the streets of a market town, coaching inns for railroads and guilds for utilities.',
    },
    ends: {
      'Last one standing':
        'Play until everyone but one is bankrupt. The classic game, and a long one.',
      'After 30 rounds': 'When every player has had 30 turns, the richest wins.',
      'After 20 rounds': 'When every player has had 20 turns, the richest wins.',
    },
    unbought: {
      'Goes to auction':
        'A deed the player declines goes to auction for everyone. The printed rule.',
      'Stays with the bank': 'A declined deed stays unsold until someone else lands on it.',
    },
    parking: {
      Nothing: 'Free Parking is just a rest. The printed rule.',
      'Collects the taxes': 'Taxes and fines go in a pot that whoever lands on Free Parking takes.',
    },
    turnTimer:
      'Out of time, the table moves for you: it rolls, lets a deed go, ends your turn, or raises what you owe.',
  },
  fit: true,
  roomy: true,
  upright: true,
  PlayerScreen,
  TvScreen,
  WatchScreen,
  Reveal,
  TvReveal,
};
