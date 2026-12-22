import {
  countVisibleFromPublic,
  evaluateClaim,
  shanten,
  suggestDiscardTile,
  tilesAwayPhrase,
} from '../coach';
import type { MahjongPlayerView } from '../rules';
import { countsFromTiles, tileKind, tileName } from '../tiles';

/**
 * Plain beginner guidance derived strictly from the player's own view and public table data.
 * Shared by the platform's `helper.now` line and optional in-game prompts.
 */
export function coachLine(view: MahjongPlayerView | null | undefined, me: string): string | null {
  if (!view || view.phase === 'over') return null;

  if (view.phase === 'handEnd') {
    const last = view.lastHand;
    if (!last) return 'Hand finished.';
    return last.draw
      ? 'The wall ran out. Go on to the next hand.'
      : 'See how the winning hand scored, then go on.';
  }

  if (view.phase === 'claim' && view.claim) {
    if (view.myClaimAnswered) {
      return 'Waiting for the others to decide.';
    }
    if (view.myClaims.length === 0) {
      return 'Someone may want that tile.';
    }
    const handKinds = view.hand.map(tileKind);
    const visible = countVisibleFromPublic(view.discards, view.melds);
    const discardKind = tileKind(view.claim.tile);
    const hasWin = view.myClaims.some((c) => c.kind === 'win');
    if (hasWin) {
      return 'That tile wins you the hand. Take it.';
    }
    const all = view.myClaims.map((c) =>
      evaluateClaim(
        handKinds,
        view.myMelds.length,
        { kind: c.kind, tileKind: discardKind, chowKinds: c.chowKinds },
        visible,
      ),
    );
    const advice = all.find((a) => a.worthIt) ?? all[0]!;
    return advice.worthIt
      ? `${advice.label}. ${advice.reason}`
      : `You can take the ${tileName(discardKind)}, but it won’t bring you closer. Pass is fine.`;
  }

  // Own turn in play
  if (view.turn === me) {
    if (view.canSelfWin) {
      return 'You’ve won. Press the Mahjong button.';
    }
    const visible = countVisibleFromPublic(view.discards, view.melds);
    const best = suggestDiscardTile(view.hand, view.myMelds.length, visible);
    if (!best) return 'Choose a tile to throw away.';
    const away = tilesAwayPhrase(best.shantenAfter);
    return `${away} Throw away the ${tileName(best.kind)}: ${best.reason}.`;
  }

  // Someone else's turn: only worth a line when one tile would win.
  return shanten(countsFromTiles(view.hand), view.myMelds.length) === 0
    ? 'You’re one tile from winning. Watch what the others throw away.'
    : null;
}
