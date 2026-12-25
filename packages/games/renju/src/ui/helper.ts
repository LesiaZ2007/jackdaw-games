import { seat } from '@jackdaw/boards';
import type { GameHelper } from '@jackdaw/ui';
import type { renju } from '../rules';

type View = ReturnType<typeof renju.getPlayerView>;

export const helper: GameHelper = {
  goal: 'Connect five pearls in a line before the other player does.',
  steps: [
    {
      text: 'Tap an empty crossing once to preview, then tap again or confirm to drop a pearl.',
      at: '.jdduel-note',
    },
    {
      text: 'Black wins only with an exact five. Overlines, double-fours, and double-threes are forbidden for Black.',
    },
    {
      text: 'White wins with five or more in a row and has no forbidden moves.',
    },
    {
      text: 'Pass when needed. Two passes in a row or a full board ends the game in a draw.',
    },
  ],
  now(v: View, me: string) {
    if (v.pauseUntil || v.ids[seat(v.offer ? -v.offer.side : v.p.turn)] !== me) return null;
    if (v.offer) {
      return v.offer.type === 'undo'
        ? 'Accept to take the last move back, or decline to keep the board.'
        : 'Accept to end in a draw, or decline to keep playing.';
    }
    if (v.p.swapStage === 'place3') {
      return 'Place the three opening pearls on empty crossings.';
    }
    if (v.p.swapStage === 'choose1') {
      return 'Pick Black or White, or tap a crossing to add two more pearls.';
    }
    if (v.p.swapStage === 'place2b') {
      return 'Place the extra Black pearl on an empty crossing.';
    }
    if (v.p.swapStage === 'choose2') {
      return 'Choose whether you want to play Black or White.';
    }
    if (v.p.passes) {
      return 'Place a pearl to keep playing, or pass to agree on a draw.';
    }
    if (v.p.opening === 'Pro' && v.p.moves < 3) {
      if (v.p.moves === 0) return 'Open by placing Black at H8 in the center.';
      if (v.p.moves === 1) return 'Place White inside the G7 to I9 center square.';
      return 'Place Black outside the F6 to J10 square.';
    }
    return 'Place a pearl on an empty crossing to build a line of five.';
  },
};
