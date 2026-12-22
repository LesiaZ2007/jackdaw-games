import {
  countVisibleFromPublic,
  evaluateClaim,
  suggestDiscardTile,
  tilesAwayPhrase,
} from '../coach';
import type { MahjongPlayerView } from '../rules';
import { tileKind, tileName } from '../tiles';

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
      ? 'The wall ran out. Tap Next hand to deal again.'
      : 'Review the winning sets and points, then tap Next hand.';
  }

  if (view.phase === 'claim' && view.claim) {
    if (view.myClaimAnswered) {
      return 'Answer sent. Waiting for the claim window to close.';
    }
    if (view.myClaims.length === 0) {
      return `Someone may claim the ${tileName(tileKind(view.claim.tile))}.`;
    }
    const handKinds = view.hand.map(tileKind);
    const visible = countVisibleFromPublic(view.discards, view.melds);
    const discardKind = tileKind(view.claim.tile);
    const hasWin = view.myClaims.some((c) => c.kind === 'win');
    if (hasWin) {
      return 'You can win right now! Tap Mahjong! You win.';
    }
    const first = view.myClaims[0]!;
    const advice = evaluateClaim(
      handKinds,
      view.myMelds.length,
      { kind: first.kind, tileKind: discardKind, chowKinds: first.chowKinds },
      visible,
    );
    return advice.worthIt
      ? `${advice.label}. ${advice.reason}`
      : `You can claim the ${tileName(discardKind)}, or pass to keep your hand closed.`;
  }

  // Own turn in play
  if (view.turn === me) {
    if (view.canSelfWin) {
      return 'You have a winning hand! Tap Mahjong! You win.';
    }
    const visible = countVisibleFromPublic(view.discards, view.melds);
    const best = suggestDiscardTile(view.hand, view.myMelds.length, visible);
    if (!best) return 'Choose a tile to throw away.';
    const away = tilesAwayPhrase(best.shantenAfter);
    return `${away} Throw away the ${tileName(best.kind)}: ${best.reason}.`;
  }

  // Waiting on another player: quietly tell the beginner how close their own hand is.
  const visible = countVisibleFromPublic(view.discards, view.melds);
  const handCounts = new Array<number>(34).fill(0);
  for (const t of view.hand) handCounts[tileKind(t)]!++;
  const best = suggestDiscardTile([...view.hand], view.myMelds.length, visible);
  if (best && best.shantenAfter === 0) {
    return 'You are ready! One right tile wins the hand.';
  }
  return 'Watch the discards while you wait for your turn.';
}
