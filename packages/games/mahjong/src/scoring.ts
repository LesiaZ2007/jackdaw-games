import { findWinDecompositions, type WinDecomposition } from './coach';
import {
  isDragon,
  isHonor,
  isSuit,
  suitOf,
  tileKind,
  WIND_NAMES,
  type MeldData,
  type TileId,
  type TileKind,
  type WindIndex,
} from './tiles';

/**
 * Simplified Hong Kong Mahjong scoring.
 * No minimum points required to win. Each `points` step doubles the base payment, up to 6 steps.
 * On screen they show as ×2, ×4 and so on, and "points" always means what a player wins or pays.
 * Zero-sum:
 * - Win off discard (or robbing a kong): discarder pays 2×base, others pay 1×base, winner gets 4×base.
 * - Self-draw: all three others pay 2×base, winner gets 6×base.
 */

export const MAX_POINTS = 6;

export interface ScoreLine {
  label: string;
  points: number;
  note?: string;
}

export interface WinScoreBreakdown {
  lines: ScoreLine[];
  rawPoints: number;
  points: number;
  capped: boolean;
  base: number;
  decomposition: WinDecomposition;
}

export interface WinScoreContext {
  concealedTiles: readonly TileId[];
  wild?: TileKind;
  exposedMelds: readonly MeldData[];
  seatWind: WindIndex;
  roundWind: WindIndex;
  selfDrawn: boolean;
  lastTile: boolean;
  /** Optional description for last tile (e.g. replacement tile or robbing the kong). */
  lastTileNote?: string;
}

function scoreOneDecomposition(
  decomp: WinDecomposition,
  allKinds: readonly TileKind[],
  melds: readonly MeldData[],
  ctx: WinScoreContext,
): WinScoreBreakdown {
  const lines: ScoreLine[] = [];

  if (decomp.form === 'thirteen-orphans') {
    lines.push({
      label: 'Thirteen orphans',
      points: MAX_POINTS,
      note: 'One of each 1, 9, wind, and dragon, plus one pair.',
    });
  } else {
    if (decomp.form === 'seven-pairs') {
      lines.push({ label: 'Seven pairs', points: 4, note: 'Seven pairs instead of four sets.' });
    }

    // Suit checks
    const suits = new Set<number>();
    let hasHonor = false;
    for (const k of allKinds) {
      if (isSuit(k)) suits.add(suitOf(k));
      else if (isHonor(k)) hasHonor = true;
    }
    if (suits.size === 1 && !hasHonor) {
      lines.push({ label: 'All one suit', points: 6, note: 'Every tile is from the same suit.' });
    } else if (suits.size === 1 && hasHonor) {
      lines.push({
        label: 'Mostly one suit',
        points: 3,
        note: 'One suit mixed with winds or dragons.',
      });
    }

    // All threes (standard only)
    if (decomp.form === 'standard') {
      const allThrees = decomp.sets.every((s) => s.kind === 'pung' || s.kind === 'kong');
      if (allThrees) {
        lines.push({
          label: 'All threes',
          points: 3,
          note: 'Every set is three or four of a kind.',
        });
      }

      // Dragon, own wind, round wind threes
      for (const s of decomp.sets) {
        if (s.kind !== 'pung' && s.kind !== 'kong') continue;
        const k = s.kinds[0]!;
        if (isDragon(k)) {
          const name = k === 31 ? 'Red dragon' : k === 32 ? 'Green dragon' : 'White dragon';
          lines.push({ label: `Dragon three (${name})`, points: 1 });
        }
        if (k === 27 + ctx.seatWind) {
          lines.push({
            label: `Own wind three (${WIND_NAMES[ctx.seatWind]})`,
            points: 1,
          });
        }
        if (k === 27 + ctx.roundWind) {
          lines.push({
            label: `Round wind three (${WIND_NAMES[ctx.roundWind]})`,
            points: 1,
          });
        }
      }
    }

    // All concealed (no claimed sets from other players)
    if (melds.every((m) => m.concealed)) {
      lines.push({
        label: 'All concealed',
        points: 1,
        note: 'No tiles taken from anyone.',
      });
    }

    // Self-drawn
    if (ctx.selfDrawn) {
      lines.push({
        label: 'Self-drawn',
        points: 1,
        note: 'The winning tile came from the wall.',
      });
    }

    // Last tile
    if (ctx.lastTile) {
      lines.push({
        label: 'Last tile',
        points: 1,
        note: ctx.lastTileNote ?? 'Won on the final tile.',
      });
    }
  }

  // Plain hand (0 points) still wins!
  if (lines.length === 0) {
    lines.push({
      label: 'Plain hand',
      points: 0,
      note: 'A finished hand always wins.',
    });
  }

  const rawPoints = lines.reduce((sum, l) => sum + l.points, 0);
  const capped = rawPoints > MAX_POINTS;
  const points = Math.min(MAX_POINTS, rawPoints);
  const base = 2 ** points;

  return { lines, rawPoints, points, capped, base, decomposition: decomp };
}

/** Score a winning hand by picking its highest-value decomposition. */
export function scoreWinningHand(ctx: WinScoreContext): WinScoreBreakdown {
  const counts = new Array<number>(34).fill(0);
  for (const t of ctx.concealedTiles) counts[tileKind(t)]!++;

  const decomps = findWinDecompositions(counts, ctx.exposedMelds, ctx.wild);
  if (decomps.length === 0) {
    throw new Error('Cannot score a non-winning hand.');
  }

  let best: WinScoreBreakdown | null = null;
  for (const d of decomps) {
    // Suit bonuses follow the faces the wilds represent in this reading.
    const allKinds = d.sets.flatMap((s) => s.kinds);
    if (d.pair !== null) allKinds.push(d.pair, d.pair);
    const scored = scoreOneDecomposition(d, allKinds, ctx.exposedMelds, ctx);
    if (!best || scored.rawPoints > best.rawPoints) {
      best = scored;
    }
  }
  return best!;
}

/** Points the winner of a hand actually collected. */
export const wonPoints = (h: { winner: string | null; deltas: Record<string, number> }): number =>
  h.winner ? (h.deltas[h.winner] ?? 0) : 0;
export const pointsText = (n: number): string => `${n} point${n === 1 ? '' : 's'}`;

/** Compute zero-sum score deltas for a winning hand. */
export function computePayout(
  ids: readonly string[],
  winnerId: string,
  fromId: string | null,
  base: number,
): Record<string, number> {
  const deltas: Record<string, number> = Object.fromEntries(ids.map((id) => [id, 0]));
  if (fromId === null) {
    // Self-draw: all three others pay 2×base.
    for (const id of ids) {
      if (id === winnerId) continue;
      deltas[id] = -2 * base;
      deltas[winnerId]! += 2 * base;
    }
  } else {
    // Win off discard / robbing kong: discarder pays 2×base, others pay 1×base.
    for (const id of ids) {
      if (id === winnerId) continue;
      const pay = id === fromId ? 2 * base : base;
      deltas[id] = -pay;
      deltas[winnerId]! += pay;
    }
  }
  return deltas;
}
