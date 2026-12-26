'use client';

import type { GameUi } from '@jackdaw/ui';
import { VOTES_MS } from './scene';
import { helper } from './helper';
import { optionHelp } from './help';
import { SlapstickLobby, SlapstickTvLobby } from './lobby';
import { PlayerScreen } from './player';
import { Reveal, TvReveal } from './reveal';
import { TvScreen, WatchScreen } from './tv';

/** Slapstick: catalog art, detail page, its own lobby (the book's title page) and screens. */
export const slapstickUi: GameUi = {
  helper,
  art: { band: 'gules', field: 'bendy', glyph: 'popup' },
  about: {
    description:
      'Two players get the same silly prompt and each finish it with one line. Both lines go up on a pop-up stage with no names on them, everyone else votes for the funnier one, and the loser falls flat. Some prompts are about people at your table.',
    steps: [
      'Everyone gets two prompts, each shared with one other player. Finish them with something short and funny.',
      'Stuck? Ask the house for a line. Change it and it’s yours; use it as it is and it earns half.',
      'Both lines go up on stage. Everyone who didn’t write them votes for the funnier one.',
      'The votes land, the winner hops and the loser keels over. More votes, more points, with a bonus for taking them all.',
      'Each round is worth more than the last. In the final everybody answers the same prompt, and you give out up to three votes.',
    ],
    pictures: [
      {
        src: '/games/slapstick/phone.webp',
        alt: 'Slapstick on a phone: a prompt in the sky of a paper pop-up book, and two animals holding up two answers to vote on.',
      },
      {
        src: '/games/slapstick/desktop.webp',
        alt: 'Slapstick on a laptop: the winning animal stands by its sign while the other lies flat on the paper stage.',
        desktop: true,
      },
    ],
    credit:
      'Slapstick plays like Quiplash by Jackbox Games. Every prompt and house line is Jackdaw’s own. The animals are by J. J. Grandville, from Scènes de la vie privée et publique des animaux, 1842 (public domain).',
  },
  optionHelp,
  fit: true,
  edge: true,
  upright: true,
  // Table talk waits for the votes to land.
  talkLag: VOTES_MS + 400,
  Lobby: SlapstickLobby,
  TvLobby: SlapstickTvLobby,
  PlayerScreen,
  TvScreen,
  WatchScreen,
  Reveal,
  TvReveal,
};
