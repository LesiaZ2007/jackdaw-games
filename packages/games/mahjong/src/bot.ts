import type { BotLevel, Rng } from '@jackdaw/engine';
import { analyzeDiscards, visibleToPlayer, discardDangerScore, evaluateClaim } from './coach';
import type { MahjongAction, MahjongPlayerView } from './rules';
import { wildKind, tileKind } from './tiles';

/**
 * Mahjong bot using ONLY the player's own view and public table info — never peeks.
 * Easy: occasionally picks a weaker discard or takes non-essential claims.
 * Normal: follows coach shanten/ukeire and takes worthwhile claims.
 * Hard: adds defensive discard weighting against visible discards and open melds.
 */
export function chooseMove(
  view: MahjongPlayerView,
  playerId: string,
  level: BotLevel,
  rng: Rng,
): MahjongAction | null {
  if (view.phase === 'over' || view.phase === 'handEnd') return null;

  // Claim window: act ONLY if this bot has unclaimed options in its own view.
  if (view.phase === 'claim' && view.claim) {
    if (view.myClaimAnswered || view.myClaims.length === 0) return null;

    // Always claim a win immediately!
    if (view.myClaims.some((c) => c.kind === 'win')) {
      return { type: 'claim', seq: view.seq, claim: 'win' };
    }

    const handKinds = view.hand.map(tileKind);
    const visible = visibleToPlayer(view);
    const discardKind = tileKind(view.claim.tile);

    // Check kong/pung/chow in priority order.
    let bestClaim: MahjongAction | null = null;
    for (const opt of view.myClaims) {
      const advice = evaluateClaim(
        handKinds,
        view.myMelds.length,
        {
          kind: opt.kind,
          tileKind: discardKind,
          chowKinds: opt.chowKinds,
        },
        visible,
        wildKind(view.indicator),
      );
      if (advice.worthIt || (level === 'easy' && rng.next() < 0.35)) {
        bestClaim =
          opt.kind === 'chow'
            ? { type: 'claim', seq: view.seq, claim: 'chow', chowKinds: opt.chowKinds }
            : { type: 'claim', seq: view.seq, claim: opt.kind };
        break;
      }
    }

    return bestClaim ?? { type: 'pass', seq: view.seq };
  }

  // Own turn in play phase
  if (view.phase !== 'play' || view.turn !== playerId) return null;

  // 1. Always declare a self-drawn win!
  if (view.canSelfWin) {
    return { type: 'selfWin', seq: view.seq };
  }

  // 2. Declare concealed/added kong when safe (normal/hard take kongs when hand stays healthy).
  if (view.canConcealedKongs.length > 0 && (level !== 'easy' || rng.next() < 0.5)) {
    return { type: 'concealedKong', seq: view.seq, kind: view.canConcealedKongs[0]! };
  }
  if (view.canAddedKongs.length > 0 && level !== 'easy' && rng.next() < 0.7) {
    return { type: 'addedKong', seq: view.seq, kind: view.canAddedKongs[0]! };
  }

  // 3. Pick a discard using coach analysis (with defense on hard).
  const handKinds = view.hand.map(tileKind);
  const visible = visibleToPlayer(view);
  const options = analyzeDiscards(
    handKinds,
    view.myMelds.length,
    visible,
    wildKind(view.indicator),
  );
  if (options.length === 0) return null;

  let chosenKind = options[0]!.kind;

  if (level === 'easy' && options.length > 1 && rng.next() < 0.35) {
    const pickIdx = Math.min(
      options.length - 1,
      1 + Math.floor(rng.next() * Math.min(3, options.length - 1)),
    );
    chosenKind = options[pickIdx]!.kind;
  } else if (level === 'hard' && options.length > 1) {
    // Among discards with the same best shanten (and reasonable useful count), pick the safest.
    const bestSh = options[0]!.shantenAfter;
    const bestUseful = options[0]!.usefulCount;
    const pool = options.filter(
      (o) => o.shantenAfter === bestSh && o.usefulCount >= Math.max(1, bestUseful - 4),
    );
    if (pool.length > 1) {
      pool.sort((a, b) => {
        const da = discardDangerScore(a.kind, view.discards, view.melds);
        const db = discardDangerScore(b.kind, view.discards, view.melds);
        return da - db || b.usefulCount - a.usefulCount;
      });
      chosenKind = pool[0]!.kind;
    }
  }

  // Prefer discarding the tile that matches chosenKind.
  const tile = view.hand.find((t) => tileKind(t) === chosenKind) ?? view.hand[0]!;
  return { type: 'discard', seq: view.seq, tile };
}
