'use client';

import { helper } from './helper';
import type { GameUi } from '@jackdaw/ui';
import { LobbySeats } from './lobby';
import { PlayerScreen } from './player';
import { Reveal, TvReveal } from './reveal';
import { TvScreen } from './tv';
import { WatchScreen } from './watch';

/** Cambio: catalog art, detail page and screens. It is played on the beach. */
export const cambioUi: GameUi = {
  helper,
  art: { band: 'azure', field: 'wavy', glyph: 'peek' },
  about: {
    description:
      'The memory and swap card game. Everyone has four cards face down and knows only two of them. Draw, swap and spy to bring your total down, and call Cambio when you think yours is the lowest. Everyone else gets one last turn, and call it too soon and it costs you.',
    steps: [
      'Everyone gets four cards face down in a square and peeks at the nearest ones once, then play begins.',
      'On your turn draw from the stock, take the top discard into your grid, or call Cambio.',
      'Have the same number or face card as the top of the pile? Throw it at any time, even out of turn, and you have one card fewer. Get rid of them all and the round ends and you win it. Get it wrong and you get an extra card.',
      'A drawn card can replace one of yours or be thrown on the pile. Some cards do something when you throw them: 7 and 8 look at one of yours, 9 and 10 at someone else’s, Jack and Queen look and swap, and a black King looks at two. The host can change which.',
      'After Cambio is called everyone else plays one last turn, then every hand is turned face up and counted, with Kings and face cards worth what the table says.',
      'The caller scores nothing with the lowest hand and takes a penalty if not, everyone else scores their total, and the lowest score wins.',
    ],
    credit:
      'Cambio is a traditional card game, also played as Cactus or Pablo, with many house rules. Played here with a standard deck (two from six players), and cards drawn for Jackdaw. The sand is a photograph from Poly Haven (CC0).',
    pictures: [
      {
        src: '/games/cambio/phone.webp',
        alt: 'Cambio on a phone: three other players across the top of a sandy beach, each with four cards face down, the stock and the discard pile in the middle, and your own four cards below.',
      },
      {
        src: '/games/cambio/desktop.webp',
        alt: 'Cambio on a laptop: everyone’s cards across the sand, with the piles, your own cards and your buttons along the bottom.',
        desktop: true,
      },
    ],
  },
  optionHelp: {
    goal: {
      'First to 100': 'Rounds until someone reaches 100 points, and the lowest score wins.',
      'First to 50': 'A shorter game: rounds until someone reaches 50, and the lowest score wins.',
      '3 rounds': 'Three rounds, and the lowest total wins.',
      '5 rounds': 'Five rounds, and the lowest total wins.',
    },
    turnTimer: 'Out of time, you draw and discard, and play moves on.',
    memory: {
      'Remember it yourself':
        'The real game: cards show face down, and a card you learn turns up for a few seconds and back.',
      'Keep notes':
        'The cards you know carry a small note on their backs, yours and other players’, so you can’t forget.',
    },
    powers: {
      'Any card you throw':
        'A card works when it lands on the pile, whether you just drew it or traded it out of your grid.',
      'Only a drawn card': 'A card only works when you draw it and throw it straight away.',
    },
    match: {
      On: 'Anyone can throw a card of the same rank as the pile’s top card, at any time. It’s gone for good, and throwing your last card wins the round. A wrong one comes back with an extra card.',
      Off: 'No throwing out of turn. Everyone keeps four cards.',
    },
    swapLook: {
      'Look first': 'A Jack or Queen shows you their card, then you choose whether to swap.',
      Blind: 'A Jack or Queen swaps two cards, and nobody looks.',
    },
    peekCards: 'Throwing one of these lets you look at one of your own cards.',
    spyCards: 'Throwing one of these lets you look at one card of another player.',
    swapCards:
      'Throwing one of these lets you swap one of your cards with another player’s. Two powers can’t share the same cards.',
    kingPower:
      'Throwing a King lets you look at one of yours and one of theirs, then swap or not. Black Kings only, every King, or none.',
    redKings: 'What a red King counts. Black Kings are always 13.',
    callerPenalty:
      'A caller who doesn’t have the lowest hand adds this to their total. Double doubles it, and leaves a total of 0 or less alone.',
    callerBonus:
      'What a caller with the lowest hand scores: nothing, their own total (no bonus), or −5.',
    openingPeek:
      'Cards you look at when a round starts. Two: your bottom cards. One: the bottom left. None: the round starts at once.',
    exactly100:
      'In a game to 100: land on exactly 100 after a round and you drop to 50, and the game goes on.',
    jokers: 'Two jokers in each deck, worth 0, with no power.',
  },
  fit: true,
  upright: true,
  edge: true,
  LobbySeats,
  PlayerScreen,
  TvScreen,
  WatchScreen,
  Reveal,
  TvReveal,
};
