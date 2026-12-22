import type { GameHelper } from '@jackdaw/ui';
import type { chess } from '../rules';
import { seat } from '@jackdaw/boards';
type View = ReturnType<typeof chess.getPlayerView>;

export const helper: GameHelper = {
  goal: 'Win by attacking the other king so it has no way to escape.',
  steps: [
    {
      text: 'White goes first. When it is your move, select a piece to see where it can go, then pick a marked square.',
      at: '.jdduel-note',
    },
    {
      text: 'Pawns move forward but take enemy pieces diagonally. Most other pieces take by moving onto an enemy piece.',
    },
    {
      text: 'An attack on your king is called check. Move the king, block the attack or take the attacker to get out of check.',
    },
  ],
  now(v: View, me: string) {
    if (v.pauseUntil || v.ids[seat(v.offer ? -v.offer.side : v.p.turn)] !== me) return null;
    if (v.offer)
      return v.offer.type === 'undo'
        ? 'Accept to take the last move back, or decline to keep the board as it is.'
        : 'Accept to tie this game, or decline to keep playing.';
    return v.p.check
      ? 'Your king is under attack. Look for a safe square, a block or a way to take the attacker.'
      : 'Choose a piece to see its moves. Look for a way to control the center.';
  },
};
