import type { Code } from '@jackdaw/cards';

/**
 * Pyramid solitaire board logic.
 * - 28 cards sit in a 7-row pyramid (indices 0..27).
 * - 24 cards start in the stock (indices 0..23 of `stock`).
 * - Remove uncovered pairs adding to 13, or uncovered Kings (13) alone.
 * - Uncovered pyramid cards can pair with each other or with the top of the waste pile.
 * - When stock empties, waste flips back into stock up to `maxPasses` total passes (1, 2, or 3).
 */
export const PYRAMID_CARDS = 28;
export const STOCK_CARDS = 24;
export const WASTE_SLOT = 28;
export const DRAW = -1;
const ALL_GONE = (1 << PYRAMID_CARDS) - 1;

export interface Spot {
  row: number;
  col: number;
  /** Left edge in card widths (center-aligned across the 7-card base). */
  x: number;
}

export const SPOTS: readonly Spot[] = Array.from({ length: 7 }, (_, row) =>
  Array.from({ length: row + 1 }, (_, col) => ({
    row,
    col,
    x: (6 - row) * 0.5 + col,
  })),
).flat();

/** Bitmask of the two cards directly below each spot (0 on row 6). */
export const FRONT: readonly number[] = SPOTS.map((a, i) => {
  if (a.row === 6) return 0;
  const left = i + a.row + 1;
  const right = left + 1;
  return (1 << left) | (1 << right);
});

export const valueOf = (card: Code): number => {
  const ch = card[0];
  if (ch === 'A') return 1;
  if (ch === 'T') return 10;
  if (ch === 'J') return 11;
  if (ch === 'Q') return 12;
  if (ch === 'K') return 13;
  return Number(ch);
};

export const rankLabel = (card: Code): string => (card[0] === 'T' ? '10' : card[0]!);
export const rankName = (v: number): string => {
  if (v === 1) return 'A';
  if (v === 11) return 'J';
  if (v === 12) return 'Q';
  if (v === 13) return 'K';
  return String(v);
};

/** Move encoding: -1 = draw/recycle, 0..28 = remove King at slot, 1000 + a*32 + b = pair (a < b). */
export const kingMove = (slot: number): number => slot;
export const pairMove = (a: number, b: number): number => {
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  return 1000 + lo * 32 + hi;
};
export type DecodedMove =
  { type: 'draw' } | { type: 'king'; slot: number } | { type: 'pair'; a: number; b: number };

export function decodeMove(move: number): DecodedMove | null {
  if (move === DRAW) return { type: 'draw' };
  if (move >= 0 && move <= WASTE_SLOT) return { type: 'king', slot: move };
  if (move >= 1000) {
    const rest = move - 1000;
    const a = Math.floor(rest / 32);
    const b = rest % 32;
    if (a >= 0 && a < b && b <= WASTE_SLOT) return { type: 'pair', a, b };
  }
  return null;
}

export interface Deal {
  /** The 28 pyramid cards (row 0 to row 6). */
  cards: Code[];
  /** The 24 stock cards in initial draw order. */
  stock: Code[];
  /** Whether the generator's solver confirmed this deal winnable for the chosen passes. */
  solvable: boolean;
}

/** A view-safe deal where unseen stock cards may be null. */
export interface DealLike {
  cards: readonly Code[];
  stock: readonly (Code | null)[];
}

export interface Board {
  /** Bitmask of removed pyramid cards (0..27). */
  gone: number;
  /** Remaining indices into `deal.stock`, next to draw is index 0. */
  queue: number[];
  /** Drawn stock indices currently on the waste pile, top is last element. */
  waste: number[];
  /** Current pass number (1..maxPasses). */
  pass: number;
  /** Highest stock index ever drawn so far (for progressive reveal). */
  seen: number;
  points: number;
  pairs: number;
  kings: number;
  wasteUsed: number;
}

export const POINTS_PYRAMID = 5;
export const POINTS_WASTE = 2;
export const POINTS_CLEAR = 50;
export const POINTS_PASS_BONUS = 10;

export const bitsIn = (n: number): number => {
  let c = 0;
  for (let b = n; b; b &= b - 1) c++;
  return c;
};

export const leftCount = (gone: number): number => PYRAMID_CARDS - bitsIn(gone);
export const cleared = (b: Pick<Board, 'gone'>): boolean => b.gone === ALL_GONE;
export const isFree = (gone: number, i: number): boolean =>
  i >= 0 && i < PYRAMID_CARDS && !(gone & (1 << i)) && (gone & FRONT[i]!) === FRONT[i]!;

export const startBoard = (): Board => ({
  gone: 0,
  queue: Array.from({ length: STOCK_CARDS }, (_, i) => i),
  waste: [],
  pass: 1,
  seen: 0,
  points: 0,
  pairs: 0,
  kings: 0,
  wasteUsed: 0,
});

export function cardAt(deal: DealLike, b: Board, slot: number): Code | null {
  if (slot === WASTE_SLOT) {
    const idx = b.waste.at(-1);
    return idx === undefined ? null : (deal.stock[idx] ?? null);
  }
  return isFree(b.gone, slot) ? (deal.cards[slot] ?? null) : null;
}

export function canDraw(b: Board, maxPasses: number): boolean {
  if (cleared(b)) return false;
  if (b.queue.length > 0) return true;
  return b.waste.length > 0 && b.pass < maxPasses;
}

export function legalMoves(deal: DealLike, b: Board, maxPasses: number): number[] {
  if (cleared(b)) return [];
  const moves: number[] = [];
  const freeSlots: { slot: number; val: number }[] = [];
  for (let i = 0; i < PYRAMID_CARDS; i++) {
    if (!isFree(b.gone, i)) continue;
    const c = deal.cards[i];
    if (!c) continue;
    const v = valueOf(c);
    if (v === 13) moves.push(kingMove(i));
    else freeSlots.push({ slot: i, val: v });
  }
  // Pyramid-to-pyramid pairs.
  for (let i = 0; i < freeSlots.length; i++) {
    for (let j = i + 1; j < freeSlots.length; j++) {
      if (freeSlots[i]!.val + freeSlots[j]!.val === 13) {
        moves.push(pairMove(freeSlots[i]!.slot, freeSlots[j]!.slot));
      }
    }
  }
  // Waste top card moves.
  const wasteCard = cardAt(deal, b, WASTE_SLOT);
  if (wasteCard) {
    const wv = valueOf(wasteCard);
    if (wv === 13) moves.push(kingMove(WASTE_SLOT));
    else {
      for (const f of freeSlots) {
        if (f.val + wv === 13) moves.push(pairMove(f.slot, WASTE_SLOT));
      }
    }
  }
  if (canDraw(b, maxPasses)) moves.push(DRAW);
  return moves;
}

export const isOver = (deal: DealLike, b: Board, maxPasses: number): boolean =>
  cleared(b) || legalMoves(deal, b, maxPasses).length === 0;

/** Apply a single move, returning the next board or null if illegal. */
export function step(deal: DealLike, b: Board, move: number, maxPasses: number): Board | null {
  if (cleared(b)) return null;
  const decoded = decodeMove(move);
  if (!decoded) return null;

  if (decoded.type === 'draw') {
    if (b.queue.length > 0) {
      const [head, ...rest] = b.queue;
      return {
        ...b,
        queue: rest,
        waste: [...b.waste, head!],
        seen: Math.max(b.seen, head! + 1),
      };
    }
    if (b.waste.length > 0 && b.pass < maxPasses) {
      return {
        ...b,
        queue: [...b.waste],
        waste: [],
        pass: b.pass + 1,
        seen: STOCK_CARDS,
      };
    }
    return null;
  }

  if (decoded.type === 'king') {
    const c = cardAt(deal, b, decoded.slot);
    if (!c || valueOf(c) !== 13) return null;
    if (decoded.slot === WASTE_SLOT) {
      return {
        ...b,
        waste: b.waste.slice(0, -1),
        points: b.points + POINTS_WASTE,
        kings: b.kings + 1,
        wasteUsed: b.wasteUsed + 1,
      };
    }
    const gone = b.gone | (1 << decoded.slot);
    const bonus =
      gone === ALL_GONE
        ? POINTS_CLEAR + (maxPasses - b.pass) * POINTS_PASS_BONUS + b.queue.length
        : 0;
    return {
      ...b,
      gone,
      points: b.points + POINTS_PYRAMID + bonus,
      kings: b.kings + 1,
    };
  }

  const ca = cardAt(deal, b, decoded.a);
  const cb = cardAt(deal, b, decoded.b);
  if (!ca || !cb || valueOf(ca) + valueOf(cb) !== 13) return null;

  let gone = b.gone;
  let waste = b.waste;
  let points = b.points;
  let wasteUsed = b.wasteUsed;

  for (const s of [decoded.a, decoded.b]) {
    if (s === WASTE_SLOT) {
      waste = waste.slice(0, -1);
      points += POINTS_WASTE;
      wasteUsed += 1;
    } else {
      gone |= 1 << s;
      points += POINTS_PYRAMID;
    }
  }
  if (gone === ALL_GONE) {
    points += POINTS_CLEAR + (maxPasses - b.pass) * POINTS_PASS_BONUS + b.queue.length;
  }
  return { ...b, gone, waste, points, pairs: b.pairs + 1, wasteUsed };
}

export const replay = (deal: DealLike, moves: readonly number[], maxPasses: number): Board =>
  moves.reduce((b, m) => step(deal, b, m, maxPasses) ?? b, startBoard());

/** Pick a helpful move for hint / bot play. */
export function suggestMove(
  deal: DealLike,
  b: Board,
  maxPasses: number,
  preferDeep = false,
): number | null {
  const moves = legalMoves(deal, b, maxPasses);
  if (!moves.length) return null;
  const nonDraw = moves.filter((m) => m !== DRAW);
  if (!nonDraw.length) return DRAW;

  const score = (m: number): number => {
    const d = decodeMove(m)!;
    if (d.type === 'king') {
      if (d.slot === WASTE_SLOT) return 15;
      const depth = 6 - SPOTS[d.slot]!.row;
      return 60 + (preferDeep ? depth * 10 : 0);
    }
    if (d.type === 'pair') {
      const usesWaste = d.b === WASTE_SLOT;
      if (usesWaste) {
        const depth = 6 - SPOTS[d.a]!.row;
        return 40 + (preferDeep ? depth * 8 : 0);
      }
      const depthA = 6 - SPOTS[d.a]!.row;
      const depthB = 6 - SPOTS[d.b]!.row;
      return 80 + (preferDeep ? (depthA + depthB) * 10 : 0);
    }
    return 0;
  };
  return [...nonDraw].sort((a, b) => score(b) - score(a))[0]!;
}

/** Fast bounded DFS with memoization to check if a deal can be cleared within `maxPasses`. */
export function solve(deal: Deal, maxPasses: number, limit = 8000): number[] | null {
  const seen = new Set<string>();
  const path: number[] = [];
  let nodes = 0;

  const go = (b: Board): boolean => {
    if (cleared(b)) return true;
    if (++nodes > limit) return false;
    const key = `${b.gone}|${b.pass}|${b.queue.length}|${b.waste.at(-1) ?? -1}`;
    if (seen.has(key)) return false;
    seen.add(key);

    // Order pyramid-first removals ahead of waste removals ahead of drawing.
    const moves = legalMoves(deal, b, maxPasses);
    moves.sort((ma, mb) => {
      const rank = (m: number) => {
        if (m === DRAW) return 4;
        const d = decodeMove(m)!;
        if (d.type === 'pair' && d.b < WASTE_SLOT) return 0;
        if (d.type === 'king' && d.slot < WASTE_SLOT) return 1;
        if (d.type === 'pair') return 2;
        return 3;
      };
      return rank(ma) - rank(mb);
    });

    for (const m of moves) {
      const next = step(deal, b, m, maxPasses);
      if (!next) continue;
      path.push(m);
      if (go(next)) return true;
      path.pop();
      if (nodes > limit) return false;
    }
    return false;
  };

  return go(startBoard()) ? path : null;
}

/** Deal a pyramid, searching within a budget for a proven winnable deal. */
export function makeDeal(
  maxPasses: number,
  shuffle: (pack: Code[]) => Code[],
  pack: readonly Code[],
  attempts = 24,
): Deal {
  let fallback: Deal | null = null;
  for (let i = 0; i < attempts; i++) {
    const s = shuffle([...pack]);
    const deal: Deal = {
      cards: s.slice(0, PYRAMID_CARDS),
      stock: s.slice(PYRAMID_CARDS, PYRAMID_CARDS + STOCK_CARDS),
      solvable: false,
    };
    if (!fallback) fallback = deal;
    if (solve(deal, maxPasses, 5000)) {
      return { ...deal, solvable: true };
    }
  }
  return fallback!;
}

/** Explain a move in plain words for hints/status lines. */
export function describeMove(deal: DealLike, b: Board, move: number): string {
  const d = decodeMove(move);
  if (!d) return '';
  if (d.type === 'draw')
    return b.queue.length > 0 ? 'Draw from the stock.' : 'Turn the waste back over.';
  if (d.type === 'king') {
    return d.slot === WASTE_SLOT ? 'Remove the King from the waste.' : 'Remove the uncovered King.';
  }
  const ca = cardAt(deal, b, d.a);
  const cb = cardAt(deal, b, d.b);
  if (!ca || !cb) return '';
  const where = d.b === WASTE_SLOT ? ' with the waste' : '';
  return `Pair ${rankLabel(ca)} and ${rankLabel(cb)}${where}.`;
}
