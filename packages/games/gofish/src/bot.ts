import { ranks, type Code } from '@jackdaw/cards';
import type { BotLevel, Rng } from '@jackdaw/engine';
import type { GoFishAction, GoFishPlayerView } from './rules';
import type { Rank } from './types';

interface Memory {
  /** Ranks a player is believed to hold, mapped to the most recent event seq confirming it. */
  holds: Record<string, Map<Rank, number>>;
  /** Most recent event seq where a player denied holding a rank (answered 0). */
  denied: Record<string, Map<Rank, number>>;
}

/**
 * Rebuild what a bot knows about opponents strictly from the public ask log and table counts.
 * Never touches hidden state.
 */
export function buildMemory(view: GoFishPlayerView, windowSize: number): Memory {
  const holds: Record<string, Map<Rank, number>> = {};
  const denied: Record<string, Map<Rank, number>> = {};
  for (const id of view.ids) {
    holds[id] = new Map();
    denied[id] = new Map();
  }
  const booked = new Set<Rank>(Object.values(view.books).flat());
  const start = windowSize > 0 ? Math.max(0, view.log.length - windowSize) : view.log.length;

  for (let i = start; i < view.log.length; i++) {
    const e = view.log[i]!;
    if (booked.has(e.rank)) continue;

    // The asker definitely held this rank when asking.
    holds[e.asker]!.set(e.rank, e.seq);
    denied[e.asker]!.delete(e.rank);

    if (e.got > 0) {
      // Target handed over all of that rank.
      holds[e.target]!.delete(e.rank);
      denied[e.target]!.set(e.rank, e.seq);
    } else {
      // Target did not hold that rank.
      holds[e.target]!.delete(e.rank);
      denied[e.target]!.set(e.rank, e.seq);
      if (e.fishedMatch) {
        holds[e.asker]!.set(e.rank, e.seq);
      }
    }

    for (const b of e.booksMade) {
      for (const id of view.ids) {
        holds[id]!.delete(b);
        denied[id]!.delete(b);
      }
    }
  }

  for (const id of view.ids) {
    if ((view.counts[id] ?? 0) === 0) {
      holds[id]!.clear();
      denied[id]!.clear();
    }
  }
  return { holds, denied };
}

function rankCounts(hand: readonly Code[]): Map<Rank, number> {
  const map = new Map<Rank, number>();
  for (const c of hand) {
    const r = c[0] as Rank;
    map.set(r, (map.get(r) ?? 0) + 1);
  }
  return map;
}

export function chooseMove(
  view: GoFishPlayerView,
  playerId: string,
  level: BotLevel,
  rng: Rng,
): GoFishAction | null {
  if (view.over || view.turn !== playerId) return null;
  const targets = view.ids.filter((id) => id !== playerId && (view.counts[id] ?? 0) > 0);
  if (!targets.length || !view.hand.length) return null;

  const held = rankCounts(view.hand);
  const myRanks = ranks.filter((r) => held.has(r));
  if (!myRanks.length) return null;

  // Easy forgets most of the log and plays mostly by chance.
  if (level === 'easy') {
    if (rng.int(4) === 0 && view.log.length > 0) {
      const mem = buildMemory(view, 3);
      for (const r of myRanks) {
        const hit = targets.find((t) => mem.holds[t]!.has(r));
        if (hit) return { type: 'ask', turnSeq: view.turnSeq, target: hit, rank: r };
      }
    }
    return {
      type: 'ask',
      turnSeq: view.turnSeq,
      target: rng.pick(targets),
      rank: rng.pick(myRanks),
    };
  }

  const window = level === 'hard' ? 0 : 12;
  const mem = buildMemory(view, window);

  // Use memory reliably on hard, occasionally miss on normal.
  const useMem = level === 'hard' || rng.int(10) < 7;
  if (useMem) {
    const hits: { target: string; rank: Rank; score: number }[] = [];
    for (const r of myRanks) {
      const mine = held.get(r) ?? 0;
      for (const t of targets) {
        const seenAt = mem.holds[t]!.get(r);
        if (seenAt !== undefined) {
          // Prefer completing a book (3 held), then pairs, then more recent sightings.
          hits.push({ target: t, rank: r, score: mine * 1000 + seenAt });
        }
      }
    }
    if (hits.length > 0) {
      hits.sort((a, b) => b.score - a.score);
      const best = hits[0]!;
      return { type: 'ask', turnSeq: view.turnSeq, target: best.target, rank: best.rank };
    }
  }

  // No certain hit: avoid asking someone who recently said no to that rank.
  const candidates: { target: string; rank: Rank; weight: number }[] = [];
  for (const r of myRanks) {
    const mine = held.get(r) ?? 0;
    for (const t of targets) {
      const deniedAt = mem.denied[t]!.get(r);
      const freshNo = deniedAt !== undefined && view.log.length - deniedAt <= 4;
      const cardsFactor = view.counts[t] ?? 0;
      const weight =
        (freshNo ? 1 : 20) +
        mine * (level === 'hard' ? 12 : 6) +
        (level === 'hard' ? cardsFactor * 2 : 0);
      candidates.push({ target: t, rank: r, weight });
    }
  }

  const maxW = Math.max(...candidates.map((c) => c.weight));
  const top =
    level === 'hard'
      ? candidates.filter((c) => c.weight >= maxW - 4)
      : candidates.filter((c) => c.weight >= maxW - 10);
  const pick = rng.pick(top.length ? top : candidates);
  return { type: 'ask', turnSeq: view.turnSeq, target: pick.target, rank: pick.rank };
}
