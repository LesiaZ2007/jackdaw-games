import { botChoose, type BotLevel, type Rng } from '@jackdaw/engine';
import { DESC_BY_ID, tagMatchScore, THING_BY_ID } from './cards';
import type { BalanceAction, BalancePlayerView } from './rules';

/**
 * Sensible bot play for On Balance: scores candidate thing cards by tag overlap
 * with the current describing card, adding level-scaled randomness via `botChoose`.
 */
export function chooseAction(
  view: BalancePlayerView,
  playerId: string,
  level: BotLevel,
  rng: Rng,
): BalanceAction | null {
  if (view.phase === 'over') return null;

  if (view.phase === 'play') {
    if (view.played) return null;
    if (view.mode === 'judge' && view.judge === playerId) return null;
    if (!view.hand.length) return null;
    const desc = view.currentDesc ? DESC_BY_ID[view.currentDesc.id] : undefined;
    if (!desc) return { type: 'play', round: view.round, cardId: view.hand[0]! };
    const cardId = botChoose(
      view.hand,
      (id) => {
        const card = THING_BY_ID[id];
        return card ? tagMatchScore(desc, card) + rng.next() * 0.4 : 0;
      },
      level,
      rng,
    );
    return { type: 'play', round: view.round, cardId };
  }

  if (view.phase === 'pick') {
    if (view.mode === 'judge') {
      if (view.judge !== playerId || view.revealed.length === 0) return null;
      const desc = view.currentDesc ? DESC_BY_ID[view.currentDesc.id] : undefined;
      const pick = botChoose(
        view.revealed,
        (slot) => {
          const card = THING_BY_ID[slot.cardId];
          return desc && card ? tagMatchScore(desc, card) + rng.next() * 0.5 : rng.next();
        },
        level,
        rng,
      );
      return { type: 'pick', round: view.round, slot: pick.slot };
    }
    // Vote mode: everyone votes except for their own card.
    if (view.myVote !== null) return null;
    const eligible = view.revealed.filter((r) => r.slot !== view.mySlot);
    if (eligible.length === 0) return null;
    const desc = view.currentDesc ? DESC_BY_ID[view.currentDesc.id] : undefined;
    const pick = botChoose(
      eligible,
      (slot) => {
        const card = THING_BY_ID[slot.cardId];
        return desc && card ? tagMatchScore(desc, card) + rng.next() * 0.5 : rng.next();
      },
      level,
      rng,
    );
    return { type: 'pick', round: view.round, slot: pick.slot };
  }

  if (view.phase === 'reveal') {
    // Only the judge (or first seated player in vote mode) advances after viewing.
    if (view.mode === 'judge' && view.judge === playerId) {
      return { type: 'next', round: view.round };
    }
    if (view.mode === 'vote' && view.ids[0] === playerId) {
      return { type: 'next', round: view.round };
    }
    return null;
  }

  return null;
}
