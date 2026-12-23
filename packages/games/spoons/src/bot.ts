import { botSlips, type BotLevel, type Rng } from '@jackdaw/engine';
import type { SpoonsAction, SpoonsPlayerView } from './rules';

/** A bot's reaction time in ms: from, and up to this much more. */
const REACTION: Record<BotLevel, [from: number, spread: number]> = {
  hard: [260, 440],
  normal: [480, 800],
  easy: [900, 1300],
};

export function chooseAction(
  view: SpoonsPlayerView,
  playerId: string,
  level: BotLevel,
  rng: Rng,
  now: number,
): SpoonsAction | null {
  if (view.phase === 'over') return null;
  if (!view.aliveIds.includes(playerId)) return null;

  // The result of a round clears by itself, so bots leave it up for people to read.
  if (view.phase === 'roundEnd') return null;

  if (view.phase === 'grab') {
    if (view.grabs.some((g) => g.playerId === playerId)) return null;
    // The rules never accept a reaction longer than the race has run, so wait out the slowest one
    // first. Otherwise a bot asked early would look faster than any person.
    const [from, spread] = REACTION[level];
    if (now - (view.grabStartedAt ?? now) < from + spread) return null;
    return {
      type: 'grab',
      round: view.round,
      beat: view.beat,
      reactionMs: from + rng.int(spread),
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
