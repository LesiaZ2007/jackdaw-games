import type { Rng } from '@jackdaw/engine';

/**
 * Tile encoding:
 * - Physical tile uid: 0..135 (4 copies of each of the 34 kinds).
 * - Kind id: uid >> 2 (0..33):
 *   - 0..8:   Characters 1..9
 *   - 9..17:  Dots 1..9
 *   - 18..26: Bamboo 1..9
 *   - 27..30: Winds (East, South, West, North)
 *   - 31..33: Dragons (Red, Green, White)
 */
export type TileId = number;
export type TileKind = number;
export type Suit = 0 | 1 | 2;
export type WindIndex = 0 | 1 | 2 | 3;

export const TOTAL_TILES = 136;
export const NUM_KINDS = 34;

export const SUIT_NAMES: readonly string[] = ['characters', 'dots', 'bamboo'];
export const WIND_NAMES: readonly string[] = ['East', 'South', 'West', 'North'];
export const WIND_SHORT: readonly string[] = ['E', 'S', 'W', 'N'];
export const DRAGON_NAMES: readonly string[] = ['Red dragon', 'Green dragon', 'White dragon'];
export const DRAGON_SHORT: readonly string[] = ['R', 'G', 'W'];

export const TERMINAL_AND_HONOR_KINDS: readonly TileKind[] = [
  0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33,
];

export const TERMINAL_AND_HONOR_SET = new Set<TileKind>(TERMINAL_AND_HONOR_KINDS);

export function tileKind(tile: TileId): TileKind {
  return tile >> 2;
}

// Advance within a suit, the four winds or the three dragons. No bonus tiles.
export function nextWild(kind: TileKind): TileKind {
  if (isSuit(kind)) return rankOf(kind) === 9 ? kind - 8 : kind + 1;
  if (isWind(kind)) return kind === 30 ? 27 : kind + 1;
  if (isDragon(kind)) return kind === 33 ? 31 : kind + 1;
  throw new RangeError('Invalid indicator');
}

export function wildKind(indicator?: TileId): TileKind | undefined {
  return indicator === undefined ? undefined : nextWild(tileKind(indicator));
}

export function isSuit(kind: TileKind): boolean {
  return kind >= 0 && kind < 27;
}

export function suitOf(kind: TileKind): Suit | -1 {
  if (kind < 0 || kind >= 27) return -1;
  return Math.floor(kind / 9) as Suit;
}

export function rankOf(kind: TileKind): number {
  if (kind < 0 || kind >= 27) return 0;
  return (kind % 9) + 1;
}

export function isWind(kind: TileKind): boolean {
  return kind >= 27 && kind <= 30;
}

export function isDragon(kind: TileKind): boolean {
  return kind >= 31 && kind <= 33;
}

export function isHonor(kind: TileKind): boolean {
  return kind >= 27 && kind < 34;
}

export function isTerminal(kind: TileKind): boolean {
  if (!isSuit(kind)) return false;
  const r = rankOf(kind);
  return r === 1 || r === 9;
}

export function isTerminalOrHonor(kind: TileKind): boolean {
  return TERMINAL_AND_HONOR_SET.has(kind);
}

export function suitKind(suit: Suit, rank: number): TileKind {
  return suit * 9 + (rank - 1);
}

/** Plain English name of a tile kind, e.g. "9 of dots", "East wind", "Red dragon". */
export function tileName(kind: TileKind): string {
  if (isSuit(kind)) {
    return `${rankOf(kind)} of ${SUIT_NAMES[suitOf(kind) as Suit]}`;
  }
  if (isWind(kind)) {
    return `${WIND_NAMES[kind - 27]} wind`;
  }
  if (isDragon(kind)) {
    return DRAGON_NAMES[kind - 31]!;
  }
  return 'tile';
}

/** Compact corner label for Western numbers / letters on a tile face. */
export function tileCorner(kind: TileKind): string {
  if (isSuit(kind)) return String(rankOf(kind));
  if (isWind(kind)) return WIND_SHORT[kind - 27]!;
  if (isDragon(kind)) return DRAGON_SHORT[kind - 31]!;
  return '';
}

/** Short label for aria / compact readouts, e.g. "4-5-6 of bamboo". */
export function runLabel(kinds: readonly TileKind[]): string {
  const sorted = [...kinds].sort((a, b) => a - b);
  const s = suitOf(sorted[0]!);
  if (s === -1) return sorted.map(tileName).join(', ');
  return `${sorted.map(rankOf).join('-')} of ${SUIT_NAMES[s]}`;
}

/** Sprite sheet column and row for apps/web/public/games/mahjong/tiles.webp (9x4). */
export function tileSpriteCell(kind: TileKind): { col: number; row: number } {
  if (isSuit(kind)) {
    return { col: kind % 9, row: Math.floor(kind / 9) };
  }
  return { col: kind - 27, row: 3 };
}

/** Create a freshly shuffled wall of 136 physical tile ids. */
export function shuffleWall(rng: Rng): TileId[] {
  const wall: TileId[] = Array.from({ length: TOTAL_TILES }, (_, i) => i);
  return rng.shuffle(wall);
}

/** Count array of length 34 from physical tile ids. */
export function countsFromTiles(tiles: readonly TileId[]): number[] {
  const counts = new Array<number>(NUM_KINDS).fill(0);
  for (const t of tiles) counts[tileKind(t)]!++;
  return counts;
}

/** Count array of length 34 from tile kinds. */
export function countsFromKinds(kinds: readonly TileKind[]): number[] {
  const counts = new Array<number>(NUM_KINDS).fill(0);
  for (const k of kinds) counts[k]!++;
  return counts;
}

/** Sort physical tiles by kind (characters, dots, bamboo, winds, dragons) then uid. */
export function sortTiles(tiles: readonly TileId[]): TileId[] {
  return [...tiles].sort((a, b) => tileKind(a) - tileKind(b) || a - b);
}

/** Plain label for a meld type (plain words first, traditional name after). */
export function meldKindLabel(kind: 'chow' | 'pung' | 'kong' | 'kong-concealed'): string {
  switch (kind) {
    case 'chow':
      return 'run (Chow)';
    case 'pung':
      return 'three of a kind (Pung)';
    case 'kong':
      return 'four of a kind (Kong)';
    case 'kong-concealed':
      return 'hidden four of a kind (Kong)';
  }
}

export interface MeldData {
  kind: 'chow' | 'pung' | 'kong' | 'kong-concealed';
  /** Physical tiles in this meld (empty array for hidden kongs shown to other players). */
  tiles: TileId[];
  /** Canonical tile kinds in sorted order (empty array for hidden kongs shown to other players). */
  kinds: TileKind[];
  /** Whether the meld is concealed (counts toward "All concealed"). */
  concealed: boolean;
  /** Who discarded the claimed tile, if any. */
  from?: string;
}

/** All possible 3-tile runs that can be formed in your hand using `discardKind`. */
export function possibleChows(counts: readonly number[], discardKind: TileKind): TileKind[][] {
  if (!isSuit(discardKind)) return [];
  const s = suitOf(discardKind) as Suit;
  const r = rankOf(discardKind);
  const out: TileKind[][] = [];
  // Patterns: [r-2, r-1, r], [r-1, r, r+1], [r, r+1, r+2]
  for (const start of [r - 2, r - 1, r]) {
    if (start < 1 || start > 7) continue;
    const seq: TileKind[] = [suitKind(s, start), suitKind(s, start + 1), suitKind(s, start + 2)];
    const needed = seq.filter((k) => k !== discardKind);
    if (needed.every((k) => counts[k]! >= 1)) {
      out.push(seq);
    }
  }
  return out;
}
