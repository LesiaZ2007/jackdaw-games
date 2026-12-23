import { botSlips, type BotLevel, type Rng } from '@jackdaw/engine';
import type { SpoonsAction, SpoonsPlayerView } from './rules';

function reactionByLevel(level: BotLevel, rng: Rng): number {
  if (level === 'hard') return 260 + rng.int(440);
  if (level === 'normal') return 480 + rng.int(800);
  return 900 + rng.int(1300);
}

export function chooseAction(
  view: SpoonsPlayerView,
  playerId: string,
  level: BotLevel,
  rng: Rng,
  now: number,
): SpoonsAction | null {
  if (view.phase === 'over') return null;
  if (!view.aliveIds.includes(playerId)) return null;

  if (view.phase === 'roundEnd') {
    if (view.aliveIds[0] === playerId) {
      return { type: 'next', round: view.round };
    }
    return null;
  }

  if (view.phase === 'grab') {
    if (view.grabs.some((g) => g.playerId === playerId)) return null;
    const targetMs = reactionByLevel(level, rng);
    const elapsed = Math.max(120, now - (view.grabStartedAt ?? now));
    return {
      type: 'grab',
      round: view.round,
      beat: view.beat,
      reactionMs: Math.min(elapsed, targetMs),
    };
  }

  // Beat phase: grab immediately if holding four of a kind.
  if (view.canStartGrab) {
    return { type: 'grab', round: view.round, beat: view.beat, spoonIndex: 0 };
  }

  if (view.myPass !== null) return null;
  const hand = view.hand;
  if (hand.length === 0) return null;

  // Collect toward the rank we already have the most of.
  const counts: Record<string, number> = {};
  for (const c of hand) {
    const r = c[0]!;
    counts[r] = (counts[r] ?? 0) + 1;
  }

  if (botSlips(level, rng)) {
    return { type: 'pass', round: view.round, beat: view.beat, card: rng.pick(hand) };
  }

  // Pick a card with the lowest rank count.
  const minCount = Math.min(...hand.map((c) => counts[c[0]!] ?? 1));
  const candidates = hand.filter((c) => (counts[c[0]!] ?? 1) === minCount);
  return {
    type: 'pass',
    round: view.round,
    beat: view.beat,
    card: rng.pick(candidates),
  };
}
