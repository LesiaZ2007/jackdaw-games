import type { MahjongPlayerView } from './rules';
import { wildReadings } from './wild';
import {
  countsFromKinds,
  countsFromTiles,
  isHonor,
  isSuit,
  isTerminal,
  isTerminalOrHonor,
  isWind,
  NUM_KINDS,
  rankOf,
  runLabel,
  sortTiles,
  suitKind,
  TERMINAL_AND_HONOR_KINDS,
  tileKind,
  tileName,
  type MeldData,
  type Suit,
  type TileId,
  type TileKind,
} from './tiles';

/**
 * Pure Mahjong analysis and beginner coach helpers.
 * No hidden information is ever read here; callers pass only the player's own hand
 * and counts of publicly visible tiles.
 */

export interface WinSet {
  kind: 'chow' | 'pung' | 'kong';
  kinds: TileKind[];
  concealed: boolean;
}

export interface WinDecomposition {
  form: 'standard' | 'seven-pairs' | 'thirteen-orphans';
  sets: WinSet[];
  pair: TileKind | null;
}

/** Collect every standard 4-sets-plus-1-pair decomposition of the concealed tiles. */
export function findStandardDecompositions(
  counts: readonly number[],
  setsNeeded: number,
): { sets: WinSet[]; pair: TileKind }[] {
  const results: { sets: WinSet[]; pair: TileKind }[] = [];
  const c = [...counts];

  const extractSets = (left: number, chosen: WinSet[], pairKind: TileKind) => {
    if (left === 0) {
      results.push({ sets: [...chosen], pair: pairKind });
      return;
    }
    let first = -1;
    for (let k = 0; k < NUM_KINDS; k++) {
      if (c[k]! > 0) {
        first = k;
        break;
      }
    }
    if (first === -1) return;

    // Try three of a kind
    if (c[first]! >= 3) {
      c[first]! -= 3;
      chosen.push({ kind: 'pung', kinds: [first, first, first], concealed: true });
      extractSets(left - 1, chosen, pairKind);
      chosen.pop();
      c[first]! += 3;
    }

    // Try run in the same suit
    if (isSuit(first) && rankOf(first) <= 7) {
      const k2 = first + 1;
      const k3 = first + 2;
      if (c[k2]! > 0 && c[k3]! > 0) {
        c[first]! -= 1;
        c[k2]! -= 1;
        c[k3]! -= 1;
        chosen.push({ kind: 'chow', kinds: [first, k2, k3], concealed: true });
        extractSets(left - 1, chosen, pairKind);
        chosen.pop();
        c[first]! += 1;
        c[k2]! += 1;
        c[k3]! += 1;
      }
    }
  };

  for (let k = 0; k < NUM_KINDS; k++) {
    if (c[k]! >= 2) {
      c[k]! -= 2;
      extractSets(setsNeeded, [], k);
      c[k]! += 2;
    }
  }
  return results;
}

/** Check if 14 concealed tiles form Seven pairs (a 4-of-a-kind counts as two pairs). */
export function isSevenPairs(counts: readonly number[], meldCount: number): boolean {
  if (meldCount !== 0) return false;
  let total = 0;
  let pairs = 0;
  for (let k = 0; k < NUM_KINDS; k++) {
    const n = counts[k]!;
    if (n % 2 !== 0) return false;
    total += n;
    pairs += n / 2;
  }
  return total === 14 && pairs === 7;
}

/** Check if 14 concealed tiles form Thirteen orphans. */
export function isThirteenOrphans(counts: readonly number[], meldCount: number): boolean {
  if (meldCount !== 0) return false;
  let total = 0;
  let hasPair = false;
  for (let k = 0; k < NUM_KINDS; k++) {
    const n = counts[k]!;
    if (n === 0) continue;
    if (!isTerminalOrHonor(k)) return false;
    total += n;
    if (n === 2) hasPair = true;
    else if (n > 2) return false;
  }
  if (total !== 14 || !hasPair) return false;
  return TERMINAL_AND_HONOR_KINDS.every((k) => counts[k]! >= 1);
}

/** Return all valid winning decompositions (standard, seven pairs, thirteen orphans). */
export function findWinDecompositions(
  concealedCounts: readonly number[],
  exposedMelds: readonly MeldData[],
  wild?: TileKind,
): WinDecomposition[] {
  const out: WinDecomposition[] = [];
  const meldCount = exposedMelds.length;
  const fixedSets: WinSet[] = exposedMelds.map((m) => ({
    kind: m.kind === 'chow' ? 'chow' : m.kind === 'pung' ? 'pung' : 'kong',
    kinds: [...m.kinds],
    concealed: m.concealed,
  }));

  let tileSum = 0;
  for (let k = 0; k < NUM_KINDS; k++) tileSum += concealedCounts[k]!;

  if (tileSum === (4 - meldCount) * 3 + 2) {
    if (wild !== undefined && concealedCounts[wild]) {
      return wildReadings(concealedCounts, meldCount, wild, false).map((d) => ({
        ...d,
        sets: [...fixedSets, ...d.sets],
      }));
    }
    if (isThirteenOrphans(concealedCounts, meldCount)) {
      out.push({ form: 'thirteen-orphans', sets: [], pair: null });
    }
    if (isSevenPairs(concealedCounts, meldCount)) {
      const pairs: WinSet[] = [];
      for (let k = 0; k < NUM_KINDS; k++) {
        for (let i = 0; i < concealedCounts[k]! / 2; i++) {
          pairs.push({ kind: 'pung', kinds: [k, k], concealed: true });
        }
      }
      out.push({ form: 'seven-pairs', sets: pairs, pair: null });
    }
    const std = findStandardDecompositions(concealedCounts, 4 - meldCount);
    for (const d of std) {
      out.push({ form: 'standard', sets: [...fixedSets, ...d.sets], pair: d.pair });
    }
  }
  return out;
}

export function isWinningHand(
  concealedCounts: readonly number[],
  meldCount: number,
  wild?: TileKind,
): boolean {
  let tileSum = 0;
  for (let k = 0; k < NUM_KINDS; k++) tileSum += concealedCounts[k]!;
  if (tileSum !== (4 - meldCount) * 3 + 2) return false;
  if (wild !== undefined && concealedCounts[wild])
    return wildReadings(concealedCounts, meldCount, wild, true).length > 0;
  if (isThirteenOrphans(concealedCounts, meldCount)) return true;
  if (isSevenPairs(concealedCounts, meldCount)) return true;
  return findStandardDecompositions(concealedCounts, 4 - meldCount).length > 0;
}

/**
 * Standard shanten (tiles away from ready):
 * -1 = already won, 0 = ready (1 tile to win), 1 = 1 tile from ready, etc.
 */
/**
 * Standard shanten (tiles away from ready):
 * -1 = already won, 0 = ready (1 tile to win), 1 = 1 tile from ready, etc.
 *
 * Uses exact suit-factored dynamic programming so calls run in microseconds even for
 * hands dense with overlapping runs (important for coach analysis and bot simulation).
 */
function suitPatterns(slice: readonly number[], maxGroups: number): [number, number, number][] {
  // Encode best (groups, partials, hasPair) states using a compact bitset per suit (9 ranks).
  // State index: groups * 12 + partials * 2 + hasPair (groups 0..4, partials 0..4, hasPair 0..1).
  const seen = new Uint8Array(120);
  const out: [number, number, number][] = [];
  const c = [...slice];

  const record = (g: number, p: number, h: number) => {
    const cg = Math.min(g, maxGroups);
    const cp = Math.min(p, Math.max(0, maxGroups - cg));
    const key = cg * 12 + cp * 2 + h;
    if (!seen[key]) {
      seen[key] = 1;
      out.push([cg, cp, h]);
    }
  };

  // Deduplicate recursive visits with a small visited key? With 9 ranks and pruning, a single
  // left-to-right scan over rank i = 0..8 never revisits identical patterns.
  const dfs = (i: number, g: number, p: number, h: number) => {
    while (i < 9 && c[i]! === 0) i++;
    if (i >= 9) {
      record(g, p, h);
      return;
    }

    const n = c[i]!;

    // 1. Complete three of a kind
    if (n >= 3 && g < maxGroups) {
      c[i]! -= 3;
      dfs(i, g + 1, p, h);
      c[i]! += 3;
    }

    // 2. Complete run (i, i+1, i+2)
    if (i <= 6 && c[i + 1]! > 0 && c[i + 2]! > 0 && g < maxGroups) {
      c[i]! -= 1;
      c[i + 1]! -= 1;
      c[i + 2]! -= 1;
      dfs(i, g + 1, p, h);
      c[i]! += 1;
      c[i + 1]! += 1;
      c[i + 2]! += 1;
    }

    // 3. Pair as head (if none used yet)
    if (n >= 2 && h === 0) {
      c[i]! -= 2;
      dfs(i, g, p, 1);
      c[i]! += 2;
    }

    // 4. Pair as partial set
    if (n >= 2 && g + p < maxGroups) {
      c[i]! -= 2;
      dfs(i, g, p + 1, h);
      c[i]! += 2;
    }

    // 5. Adjacent partial run (i, i+1)
    if (i <= 7 && c[i + 1]! > 0 && g + p < maxGroups) {
      c[i]! -= 1;
      c[i + 1]! -= 1;
      dfs(i, g, p + 1, h);
      c[i]! += 1;
      c[i + 1]! += 1;
    }

    // 6. Gap partial run (i, i+2)
    if (i <= 6 && c[i + 2]! > 0 && g + p < maxGroups) {
      c[i]! -= 1;
      c[i + 2]! -= 1;
      dfs(i, g, p + 1, h);
      c[i]! += 1;
      c[i + 2]! += 1;
    }

    // 7. Treat remaining copies of rank i as loose
    c[i] = 0;
    dfs(i + 1, g, p, h);
    c[i] = n;
  };

  dfs(0, 0, 0, 0);
  // Keep only Pareto-undominated states for a given hasPair value
  const pruned: [number, number, number][] = [];
  for (let i = 0; i < out.length; i++) {
    const [g1, p1, h1] = out[i]!;
    let dominated = false;
    for (let j = 0; j < out.length; j++) {
      if (i === j) continue;
      const [g2, p2, h2] = out[j]!;
      if (h2 === h1 && g2 >= g1 && g2 + p2 >= g1 + p1 && (g2 > g1 || p2 > p1)) {
        dominated = true;
        break;
      }
    }
    if (!dominated) pruned.push(out[i]!);
  }
  return pruned;
}

function honorPatterns(counts: readonly number[], maxGroups: number): [number, number, number][] {
  let g = 0;
  let pairs = 0;
  for (let k = 27; k < NUM_KINDS; k++) {
    const n = counts[k]!;
    if (n >= 3) g++;
    else if (n === 2) pairs++;
  }
  const out: [number, number, number][] = [];
  // Keep all honors as groups/partials without head
  const cg = Math.min(g, maxGroups);
  const cp = Math.min(pairs, maxGroups - cg);
  out.push([cg, cp, 0]);
  // Use a pair as head
  if (pairs >= 1) {
    out.push([cg, Math.min(pairs - 1, maxGroups - cg), 1]);
  }
  // Or break a triple into a pair (head) — rarely helpful, still exact
  if (g >= 1 && pairs === 0) {
    out.push([Math.min(g - 1, maxGroups), 0, 1]);
  }
  return out;
}

function standardShanten(counts: readonly number[], meldCount: number): number {
  const maxGroups = 4 - meldCount;
  const s0 = suitPatterns(counts.slice(0, 9), maxGroups);
  const s1 = suitPatterns(counts.slice(9, 18), maxGroups);
  const s2 = suitPatterns(counts.slice(18, 27), maxGroups);
  const sh = honorPatterns(counts, maxGroups);

  let best = 8 - 2 * meldCount;

  // Combine 4 components keeping track of best value (with small early exit at -1).
  const merge = (
    a: [number, number, number][],
    b: [number, number, number][],
  ): [number, number, number][] => {
    const bestPair = new Int8Array(2 * (maxGroups + 1) * (maxGroups + 1)).fill(-1);
    const stride = maxGroups + 1;
    const out: [number, number, number][] = [];
    for (const [g1, p1, h1] of a) {
      for (const [g2, p2, h2] of b) {
        const h = h1 | h2;
        if (h1 && h2) {
          // One pair must downgrade to partial set
          const g = Math.min(maxGroups, g1 + g2);
          const p = Math.min(maxGroups - g, p1 + p2 + 1);
          const idx = h * stride * stride + g * stride + p;
          if (bestPair[idx] === -1) {
            bestPair[idx] = 1;
            out.push([g, p, 1]);
          }
        } else {
          const g = Math.min(maxGroups, g1 + g2);
          const p = Math.min(maxGroups - g, p1 + p2);
          const idx = h * stride * stride + g * stride + p;
          if (bestPair[idx] === -1) {
            bestPair[idx] = 1;
            out.push([g, p, h]);
          }
        }
      }
    }
    return out;
  };

  const combined = merge(merge(s0, s1), merge(s2, sh));
  for (const [g, p, h] of combined) {
    const cg = Math.min(g, maxGroups);
    const cp = Math.min(p, maxGroups - cg);
    const val = 8 - 2 * (meldCount + cg) - cp - h;
    if (val < best) best = val;
  }
  return best;
}

export function sevenPairsShanten(counts: readonly number[], meldCount: number): number {
  if (meldCount !== 0) return 99;
  // Four of a kind counts as two pairs, as it does in a finished hand.
  let pairs = 0;
  for (let k = 0; k < NUM_KINDS; k++) pairs += Math.floor(counts[k]! / 2);
  return 6 - pairs;
}

export function thirteenOrphansShanten(counts: readonly number[], meldCount: number): number {
  if (meldCount !== 0) return 99;
  let unique = 0;
  let hasPair = 0;
  for (const k of TERMINAL_AND_HONOR_KINDS) {
    const n = counts[k]!;
    if (n >= 1) unique++;
    if (n >= 2) hasPair = 1;
  }
  return 13 - unique - hasPair;
}

/**
 * Overall shanten for a hand (minimum of standard, seven pairs, thirteen orphans).
 * -1 = winning hand, 0 = ready (waiting on 1 tile to win), 1+ = tiles away from ready.
 */
export function shanten(
  concealedCounts: readonly number[],
  meldCount: number,
  wild?: TileKind,
): number {
  if (wild !== undefined && concealedCounts[wild]) {
    // Each wild fills one missing slot. Never report a win from distance
    // alone, particularly when the hand is still one draw short.
    const natural = [...concealedCounts];
    const free = natural[wild]!;
    natural[wild] = 0;
    const distance =
      Math.min(
        standardShanten(natural, meldCount),
        sevenPairsShanten(natural, meldCount),
        thirteenOrphansShanten(natural, meldCount),
      ) - free;
    if (distance > 0) return distance;
    return isWinningHand(concealedCounts, meldCount, wild) ? -1 : 0;
  }
  if (isWinningHand(concealedCounts, meldCount)) return -1;
  const std = standardShanten(concealedCounts, meldCount);
  if (meldCount !== 0) return std;
  const sp = sevenPairsShanten(concealedCounts, meldCount);
  const to = thirteenOrphansShanten(concealedCounts, meldCount);
  return Math.min(std, sp, to);
}

/** Plain phrase for how close a hand is to winning. */
export function tilesAwayPhrase(sh: number): string {
  if (sh <= -1) return 'You have won.';
  if (sh === 0) return 'Ready. One right tile wins.';
  const away = sh + 1;
  if (away === 2) return 'Two tiles away.';
  if (away === 3) return 'Three tiles away.';
  if (away === 4) return 'Four tiles away.';
  return `${away} tiles away.`;
}

export interface UsefulTile {
  kind: TileKind;
  remaining: number;
}

/**
 * For a 13-tile-equivalent concealed hand, find every tile kind that lowers shanten
 * and how many copies remain unseen (4 minus visible counts minus own hand counts).
 */
export function usefulTiles(
  concealedCounts: readonly number[],
  meldCount: number,
  visibleCounts?: readonly number[],
  wild?: TileKind,
): UsefulTile[] {
  const cur = shanten(concealedCounts, meldCount, wild);
  const c = [...concealedCounts];
  const out: UsefulTile[] = [];
  for (let k = 0; k < NUM_KINDS; k++) {
    const held = c[k]!;
    if (held >= 4) continue;
    const seen = visibleCounts ? visibleCounts[k]! : 0;
    const remaining = Math.max(0, 4 - held - seen);
    if (remaining <= 0) continue;
    c[k] = held + 1;
    const next = shanten(c, meldCount, wild);
    c[k] = held;
    if (next < cur) {
      out.push({ kind: k, remaining });
    }
  }
  return out;
}

/** Plain explanation of why discarding `kind` makes sense for a beginner. */
export function explainDiscard(
  kind: TileKind,
  countsAfter: readonly number[],
  useful: readonly UsefulTile[],
  sh: number,
): string {
  const hasNeighbor =
    isSuit(kind) &&
    ((rankOf(kind) > 1 && countsAfter[kind - 1]! > 0) ||
      (rankOf(kind) > 2 && countsAfter[kind - 2]! > 0) ||
      (rankOf(kind) < 9 && countsAfter[kind + 1]! > 0) ||
      (rankOf(kind) < 8 && countsAfter[kind + 2]! > 0));
  const copiesLeft = countsAfter[kind]!;

  if (sh === 0 && useful.length > 0) {
    const waits = useful
      .slice(0, 3)
      .map((u) => tileName(u.kind))
      .join(', ');
    return `leaves you ready, waiting on ${waits}`;
  }
  if (copiesLeft === 0 && isHonor(kind)) {
    return 'it can’t make a run, and you only have one';
  }
  if (copiesLeft === 0 && isTerminal(kind) && !hasNeighbor) {
    return 'nothing in your hand goes with it';
  }
  if (copiesLeft === 0 && !hasNeighbor) {
    return 'nothing in your hand goes with it';
  }
  if (copiesLeft === 1) {
    return 'the rest of your hand needs that pair least';
  }
  if (copiesLeft >= 2) {
    return 'you have a spare one';
  }
  const totalOut = useful.reduce((sum, u) => sum + u.remaining, 0);
  if (totalOut > 0) {
    return `${totalOut} tile${totalOut === 1 ? '' : 's'} can still help the rest of your hand`;
  }
  return 'it fits least with your other tiles';
}

export interface DiscardOption {
  kind: TileKind;
  shantenAfter: number;
  useful: UsefulTile[];
  usefulCount: number;
  reason: string;
}

/**
 * Analyze every distinct tile kind in a 14-tile-equivalent hand and rank discards best-first.
 */
export function analyzeDiscards(
  handKinds: readonly TileKind[],
  meldCount: number,
  visibleCounts?: readonly number[],
  wild?: TileKind,
): DiscardOption[] {
  const counts = countsFromKinds(handKinds);
  const options: DiscardOption[] = [];
  const seen = visibleCounts ? [...visibleCounts] : new Array<number>(NUM_KINDS).fill(0);

  for (let k = 0; k < NUM_KINDS; k++) {
    if (counts[k]! <= 0 || k === wild) continue;
    counts[k]! -= 1;
    const sh = shanten(counts, meldCount, wild);
    // For wild advice, exclude the copy about to be thrown away from possible draws.
    if (wild !== undefined) seen[k]!++;
    const useful = usefulTiles(counts, meldCount, seen, wild);
    if (wild !== undefined) seen[k]!--;
    const usefulCount = useful.reduce((sum, u) => sum + u.remaining, 0);
    const reason =
      wild === undefined
        ? explainDiscard(k, counts, useful, sh)
        : sh === 0 && useful.length
          ? `a draw of ${tileName(useful[0]!.kind)} wins`
          : counts[wild]
            ? 'keep your wilds for missing tiles'
            : 'it leaves your best chance to improve';
    counts[k]! += 1;
    options.push({ kind: k, shantenAfter: sh, useful, usefulCount, reason });
  }

  // Sort best first: lowest shanten, most useful tiles, then prefer shedding lone honors/terminals.
  options.sort((a, b) => {
    if (a.shantenAfter !== b.shantenAfter) return a.shantenAfter - b.shantenAfter;
    if (a.usefulCount !== b.usefulCount) return b.usefulCount - a.usefulCount;
    const priority = (k: TileKind) => {
      if (isHonor(k)) return 0;
      if (isTerminal(k)) return 1;
      const r = rankOf(k);
      if (r === 2 || r === 8) return 2;
      return 3;
    };
    return priority(a.kind) - priority(b.kind) || a.kind - b.kind;
  });

  return options;
}

export interface ClaimAdvice {
  worthIt: boolean;
  reason: string;
  label: string;
}

/**
 * Evaluate a claim option in plain words: what it makes and whether taking it helps.
 */
export function evaluateClaim(
  handKinds: readonly TileKind[],
  meldCount: number,
  claim: { kind: 'win' | 'kong' | 'pung' | 'chow'; tileKind: TileKind; chowKinds?: TileKind[] },
  visibleCounts?: readonly number[],
  wild?: TileKind,
): ClaimAdvice {
  const tileLabel = tileName(claim.tileKind);

  if (claim.kind === 'win') {
    return {
      worthIt: true,
      label: 'Mahjong! You win',
      reason: 'This tile finishes your hand.',
    };
  }

  const beforeCounts = countsFromKinds(handKinds);
  const beforeSh = shanten(beforeCounts, meldCount, wild);

  if (claim.kind === 'kong') {
    const afterCounts = [...beforeCounts];
    afterCounts[claim.tileKind] = Math.max(0, afterCounts[claim.tileKind]! - 3);
    const afterSh = shanten(afterCounts, meldCount + 1, wild);
    const worthIt = afterSh <= beforeSh;
    return {
      worthIt,
      label: `Take it: four of a kind of ${tileLabel} (Kong)`,
      reason: worthIt
        ? 'Good idea. You also draw an extra tile.'
        : 'It won’t bring you closer to winning.',
    };
  }

  if (claim.kind === 'pung') {
    const afterCounts = [...beforeCounts];
    afterCounts[claim.tileKind] = Math.max(0, afterCounts[claim.tileKind]! - 2);
    const bestAfter = findBestAfterClaim(afterCounts, meldCount + 1, visibleCounts, wild);
    const worthIt = bestAfter < beforeSh;
    return {
      worthIt,
      label: `Take it: three of a kind of ${tileLabel} (Pung)`,
      reason: worthIt
        ? 'Good idea. It brings you closer to winning.'
        : 'Better to pass. It won’t bring you closer.',
    };
  }

  // Chow
  const seq = claim.chowKinds ?? [];
  const afterCounts = [...beforeCounts];
  for (const k of seq) {
    if (k !== claim.tileKind && afterCounts[k]! > 0) afterCounts[k]! -= 1;
  }
  const bestAfter = findBestAfterClaim(afterCounts, meldCount + 1, visibleCounts, wild);
  const worthIt = bestAfter < beforeSh;
  return {
    worthIt,
    label: `Take it: makes ${runLabel(seq)} (Chow)`,
    reason: worthIt
      ? 'Good idea. It brings you closer to winning.'
      : 'Better to pass. It won’t bring you closer.',
  };
}

function findBestAfterClaim(
  afterCounts: readonly number[],
  nextMeldCount: number,
  visibleCounts?: readonly number[],
  wild?: TileKind,
): number {
  let best = 8;
  const c = [...afterCounts];
  for (let k = 0; k < NUM_KINDS; k++) {
    if (c[k]! <= 0 || k === wild) continue;
    c[k]! -= 1;
    const s = shanten(c, nextMeldCount, wild);
    c[k]! += 1;
    if (s < best) best = s;
  }
  // Ignore unused param lint warning while keeping signature aligned.
  void visibleCounts;
  return best;
}

export interface HandGroupDisplay {
  kind: 'sets' | 'almost' | 'loose' | 'wild';
  label: string;
  tiles: TileId[];
}

/**
 * Partition the player's concealed hand into readable beginner groups:
 * finished sets, almost-sets (pairs or 2-tile runs), and loose tiles.
 * Every physical tile appears exactly once.
 */
export function groupHandForDisplay(tiles: readonly TileId[], wild?: TileKind): HandGroupDisplay[] {
  const sorted = sortTiles(tiles);
  const pool = sorted.filter((t) => tileKind(t) !== wild);
  const wilds = sorted.filter((t) => tileKind(t) === wild);

  const takeByKinds = (kinds: TileKind[]): TileId[] | null => {
    const pickedIdx: number[] = [];
    const used = new Set<number>();
    for (const k of kinds) {
      const idx = pool.findIndex((t, i) => !used.has(i) && tileKind(t) === k);
      if (idx === -1) return null;
      used.add(idx);
      pickedIdx.push(idx);
    }
    const picked = pickedIdx.map((i) => pool[i]!);
    // Remove descending
    pickedIdx.sort((a, b) => b - a).forEach((i) => pool.splice(i, 1));
    return sortTiles(picked);
  };

  const groups: HandGroupDisplay[] = [];

  // 1. Finished three-of-a-kinds (and fours)
  for (let k = 0; k < NUM_KINDS; k++) {
    const count = pool.filter((t) => tileKind(t) === k).length;
    if (count >= 3) {
      const taken = takeByKinds(new Array<TileKind>(3).fill(k));
      if (taken) groups.push({ kind: 'sets', label: 'Three', tiles: taken });
    }
  }

  // 2. Finished runs (chows) in each suit
  for (let s = 0; s < 3; s++) {
    let r = 1;
    while (r <= 7) {
      const k1 = suitKind(s as Suit, r);
      const k2 = suitKind(s as Suit, r + 1);
      const k3 = suitKind(s as Suit, r + 2);
      const taken = takeByKinds([k1, k2, k3]);
      if (taken) {
        groups.push({ kind: 'sets', label: 'Run', tiles: taken });
      } else {
        r++;
      }
    }
  }

  // 3. Almost-sets: pairs
  for (let k = 0; k < NUM_KINDS; k++) {
    const count = pool.filter((t) => tileKind(t) === k).length;
    if (count >= 2) {
      const taken = takeByKinds([k, k]);
      if (taken) groups.push({ kind: 'almost', label: 'Pair', tiles: taken });
    }
  }

  // 4. Almost-sets: 2-tile consecutive runs (k, k+1) then gap runs (k, k+2)
  for (let s = 0; s < 3; s++) {
    let r = 1;
    while (r <= 8) {
      const taken = takeByKinds([suitKind(s as Suit, r), suitKind(s as Suit, r + 1)]);
      if (taken) groups.push({ kind: 'almost', label: 'Almost', tiles: taken });
      else r++;
    }
  }
  for (let s = 0; s < 3; s++) {
    let r = 1;
    while (r <= 7) {
      const taken = takeByKinds([suitKind(s as Suit, r), suitKind(s as Suit, r + 2)]);
      if (taken) groups.push({ kind: 'almost', label: 'Almost', tiles: taken });
      else r++;
    }
  }

  // 5. Remaining loose tiles
  if (pool.length > 0) groups.push({ kind: 'loose', label: 'Loose', tiles: sortTiles(pool) });
  if (wilds.length) groups.push({ kind: 'wild', label: 'Wild', tiles: wilds });
  return groups;
}

/** Simple visible-tile count helper for a player view (excludes hidden wall & other hands). */
export function countVisibleFromPublic(
  discards: Record<string, readonly TileId[]>,
  melds: Record<string, readonly MeldData[]>,
): number[] {
  const counts = new Array<number>(NUM_KINDS).fill(0);
  for (const list of Object.values(discards)) {
    for (const t of list) counts[tileKind(t)]!++;
  }
  for (const list of Object.values(melds)) {
    for (const m of list) {
      for (const k of m.kinds) counts[k]!++;
    }
  }
  return counts;
}

export function visibleToPlayer(view: MahjongPlayerView): number[] {
  if (view.indicator === undefined) return countVisibleFromPublic(view.discards, view.melds);
  const counts = countVisibleFromPublic(view.discards, { ...view.melds, [view.me]: view.myMelds });
  counts[tileKind(view.indicator)]!++;
  return counts;
}

/** Estimate whether a tile kind is relatively safe to discard on hard difficulty. */
export function discardDangerScore(
  kind: TileKind,
  discards: Record<string, readonly TileId[]>,
  melds: Record<string, readonly MeldData[]>,
): number {
  const seen = countVisibleFromPublic(discards, melds)[kind]!;
  // More visible copies = safer. Honors seen 2+ times are very safe.
  let danger = (3 - Math.min(3, seen)) * 10;
  if (isWind(kind)) danger -= 4;
  if (isSuit(kind)) {
    const r = rankOf(kind);
    if (r >= 3 && r <= 7)
      danger += 8; // central tiles form more runs
    else if (r === 1 || r === 9) danger -= 2;
  }
  // If other players have already discarded this exact kind recently, much safer.
  for (const list of Object.values(discards)) {
    const tail = list.slice(-4);
    if (tail.some((t) => tileKind(t) === kind)) danger -= 6;
  }
  return danger;
}

/** Compute the recommended discard kind for a player holding 14-equivalent tiles. */
export function suggestDiscardTile(
  hand: readonly TileId[],
  meldCount: number,
  visibleCounts?: readonly number[],
  wild?: TileKind,
): DiscardOption | null {
  const kinds = hand.map(tileKind);
  const counts = countsFromTiles(hand);
  if (isWinningHand(counts, meldCount, wild)) return null;
  const opts = analyzeDiscards(kinds, meldCount, visibleCounts, wild);
  return opts[0] ?? null;
}
