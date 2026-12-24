import {
  GameError,
  raceStory,
  type GameModule,
  type GameResult,
  type RecapEvent,
  type StoryFact,
} from '@jackdaw/engine';
import { z } from 'zod';
import { chooseMove } from './bot';
import { meta } from './meta';
import {
  ALL_PIECE_IDS,
  PIECE_BY_ID,
  STONES,
  TOTAL_SQUARES,
  transformCells,
  uniqueOrientations,
  type Coord,
  type StoneId,
} from './pieces';

/**
 * Cornerstones: corner-to-corner inlaid marble tile-laying game.
 * - 3–4 players: 20x20 board, corners (0,0), (19,0), (19,19), (0,19).
 * - 2 players: 14x14 board, starting points (4,4) and (9,9).
 * - First piece covers your corner / starting point.
 * - Every subsequent piece must touch your own stone diagonally (at a corner)
 *   and never orthogonally (along an edge).
 * - Pass is automatic when a player has no legal placement.
 * - Ends when no player can move.
 * - Score: -1 per square left; +15 for placing all 21 pieces; +5 more if last was the 1-square Unit.
 */
export const optionsSchema = z.object({});
export type Blocks4Options = z.infer<typeof optionsSchema>;

export const actionSchema = z.object({
  type: z.literal('place'),
  seq: z.number().int().min(0),
  pieceId: z.string().min(2).max(3),
  rotation: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
  flipped: z.boolean(),
  x: z.number().int().min(0).max(19),
  y: z.number().int().min(0).max(19),
});
export type Blocks4Action = z.infer<typeof actionSchema>;

export interface PlacementEntry {
  seq: number;
  by: string;
  seat: number;
  pieceId: string;
  size: number;
  cells: Coord[];
}

export interface Blocks4State {
  ids: string[];
  /** Board side length: 14 for 2 players, 20 for 3-4 players. */
  size: number;
  /** Row-major board cells: -1 empty, 0..3 seat index. */
  board: number[];
  /** Starting square for each seat index. */
  starts: Coord[];
  /** Assigned inlaid stone identity per seat index. */
  stones: StoneId[];
  /** Remaining unplaced piece IDs per player ID. */
  remaining: Record<string, string[]>;
  /** Whether each player has placed at least one piece. */
  placedFirst: Record<string, boolean>;
  /** Most recent piece placed by each player (for the +5 Unit finish bonus). */
  lastPiece: Record<string, string | null>;
  /** Players with no legal placement left (pass automatically). */
  stuck: Record<string, boolean>;
  turn: string;
  seq: number;
  over: boolean;
  log: PlacementEntry[];
}

export type Blocks4View = Blocks4State & {
  scores: Record<string, number>;
  squaresLeft: Record<string, number>;
};

export interface Blocks4Reveal {
  ids: string[];
  size: number;
  board: number[];
  stones: StoneId[];
  scores: Record<string, number>;
  squaresLeft: Record<string, number>;
}

const ORTHO: readonly Coord[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];
const DIAG: readonly Coord[] = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

export const boardSizeFor = (playerCount: number): number => (playerCount === 2 ? 14 : 20);

export function startsFor(playerCount: number, size: number): Coord[] {
  if (playerCount === 2) {
    return [
      [4, 4],
      [9, 9],
    ];
  }
  const max = size - 1;
  const corners: Coord[] = [
    [0, 0],
    [max, 0],
    [max, max],
    [0, max],
  ];
  return corners.slice(0, playerCount);
}

export const cellAt = (board: readonly number[], size: number, x: number, y: number): number =>
  board[y * size + x]!;

const inBounds = (size: number, x: number, y: number): boolean =>
  x >= 0 && y >= 0 && x < size && y < size;

export function hasOrthoNeighbor(
  board: readonly number[],
  size: number,
  x: number,
  y: number,
  seat: number,
): boolean {
  for (const [dx, dy] of ORTHO) {
    const nx = x + dx;
    const ny = y + dy;
    if (inBounds(size, nx, ny) && cellAt(board, size, nx, ny) === seat) return true;
  }
  return false;
}

export function hasDiagNeighbor(
  board: readonly number[],
  size: number,
  x: number,
  y: number,
  seat: number,
): boolean {
  for (const [dx, dy] of DIAG) {
    const nx = x + dx;
    const ny = y + dy;
    if (inBounds(size, nx, ny) && cellAt(board, size, nx, ny) === seat) return true;
  }
  return false;
}

/**
 * Valid anchor squares where a player's next piece must cover at least one square.
 * On turn 1 this is just the player's starting point; thereafter it is every empty square
 * touching their own stone at a corner and not along an edge.
 */
export function getCornerAnchors(
  board: readonly number[],
  size: number,
  seat: number,
  start: Coord,
  placedFirst: boolean,
): Coord[] {
  if (!placedFirst) {
    return cellAt(board, size, start[0], start[1]) === -1 ? [start] : [];
  }
  const anchors: Coord[] = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (cellAt(board, size, x, y) !== -1) continue;
      if (hasDiagNeighbor(board, size, x, y, seat) && !hasOrthoNeighbor(board, size, x, y, seat)) {
        anchors.push([x, y]);
      }
    }
  }
  return anchors;
}

export interface PlacementCheck {
  legal: boolean;
  reason: string;
  cells: Coord[];
}

export function checkPlacement(
  s: Pick<Blocks4State, 'board' | 'size' | 'starts' | 'placedFirst' | 'remaining' | 'ids'>,
  seat: number,
  pieceId: string,
  rotation: number,
  flipped: boolean,
  anchorX: number,
  anchorY: number,
): PlacementCheck {
  const playerId = s.ids[seat];
  const def = PIECE_BY_ID[pieceId];
  if (!playerId || !def) {
    return { legal: false, reason: 'Pick a piece.', cells: [] };
  }
  if (!s.remaining[playerId]?.includes(pieceId)) {
    return { legal: false, reason: 'That piece is already placed.', cells: [] };
  }

  const local = transformCells(def.cells, rotation, flipped);
  const abs: Coord[] = local.map(([dx, dy]) => [anchorX + dx, anchorY + dy]);

  for (const [x, y] of abs) {
    if (!inBounds(s.size, x, y)) {
      return { legal: false, reason: 'Off the board.', cells: abs };
    }
    if (cellAt(s.board, s.size, x, y) !== -1) {
      return { legal: false, reason: 'Square already filled.', cells: abs };
    }
  }

  if (!s.placedFirst[playerId]) {
    const [sx, sy] = s.starts[seat]!;
    const coversStart = abs.some(([x, y]) => x === sx && y === sy);
    if (!coversStart) {
      return { legal: false, reason: 'First piece must cover your mark.', cells: abs };
    }
    return { legal: true, reason: 'Ready to place.', cells: abs };
  }

  let touchesCorner = false;
  for (const [x, y] of abs) {
    if (hasOrthoNeighbor(s.board, s.size, x, y, seat)) {
      return { legal: false, reason: 'Cannot share an edge with your stone.', cells: abs };
    }
    if (hasDiagNeighbor(s.board, s.size, x, y, seat)) {
      touchesCorner = true;
    }
  }

  if (!touchesCorner) {
    return { legal: false, reason: 'Must touch your stone at a corner.', cells: abs };
  }
  return { legal: true, reason: 'Ready to place.', cells: abs };
}

export interface LegalMove {
  pieceId: string;
  rotation: 0 | 1 | 2 | 3;
  flipped: boolean;
  x: number;
  y: number;
  cells: Coord[];
}

/** Fast check for whether a specific piece has at least one legal placement. */
export function hasLegalMoveForPiece(
  s: Pick<Blocks4State, 'board' | 'size' | 'starts' | 'placedFirst' | 'remaining' | 'ids'>,
  seat: number,
  pieceId: string,
  anchors: readonly Coord[],
): LegalMove | null {
  const playerId = s.ids[seat]!;
  const isFirst = !s.placedFirst[playerId];
  const [sx, sy] = s.starts[seat]!;
  const orientations = uniqueOrientations(pieceId);

  for (const ori of orientations) {
    for (const [ax, ay] of anchors) {
      for (const [dx, dy] of ori.cells) {
        const x = ax - dx;
        const y = ay - dy;
        if (x < 0 || y < 0 || x + ori.width > s.size || y + ori.height > s.size) continue;

        let ok = true;
        let touchesCorner = isFirst;
        for (const [cx, cy] of ori.cells) {
          const px = x + cx;
          const py = y + cy;
          if (cellAt(s.board, s.size, px, py) !== -1) {
            ok = false;
            break;
          }
          if (!isFirst) {
            if (hasOrthoNeighbor(s.board, s.size, px, py, seat)) {
              ok = false;
              break;
            }
            if (!touchesCorner && hasDiagNeighbor(s.board, s.size, px, py, seat)) {
              touchesCorner = true;
            }
          }
        }
        if (!ok || !touchesCorner) continue;
        if (isFirst) {
          const covers = ori.cells.some(([cx, cy]) => x + cx === sx && y + cy === sy);
          if (!covers) continue;
        }
        return {
          pieceId,
          rotation: ori.rotation,
          flipped: ori.flipped,
          x,
          y,
          cells: ori.cells.map(([cx, cy]) => [x + cx, y + cy]),
        };
      }
    }
  }
  return null;
}

/** Quick boolean check for whether a seat has any legal placement remaining. */
export function hasAnyLegalMove(
  s: Pick<Blocks4State, 'board' | 'size' | 'starts' | 'placedFirst' | 'remaining' | 'ids'>,
  seat: number,
): boolean {
  const playerId = s.ids[seat]!;
  const rem = s.remaining[playerId] ?? [];
  if (rem.length === 0) return false;
  const anchors = getCornerAnchors(
    s.board,
    s.size,
    seat,
    s.starts[seat]!,
    !!s.placedFirst[playerId],
  );
  if (anchors.length === 0) return false;
  // Check smaller pieces first for instant early exit.
  const sorted = [...rem].sort((a, b) => PIECE_BY_ID[a]!.size - PIECE_BY_ID[b]!.size);
  for (const pid of sorted) {
    if (hasLegalMoveForPiece(s, seat, pid, anchors)) return true;
  }
  return false;
}

/** Enumerate legal moves for a seat (deduped by piece footprint). */
export function findLegalMoves(
  s: Pick<Blocks4State, 'board' | 'size' | 'starts' | 'placedFirst' | 'remaining' | 'ids'>,
  seat: number,
  maxPerPiece = 40,
): LegalMove[] {
  const playerId = s.ids[seat]!;
  const rem = s.remaining[playerId] ?? [];
  if (rem.length === 0) return [];
  const anchors = getCornerAnchors(
    s.board,
    s.size,
    seat,
    s.starts[seat]!,
    !!s.placedFirst[playerId],
  );
  if (anchors.length === 0) return [];
  const isFirst = !s.placedFirst[playerId];
  const [sx, sy] = s.starts[seat]!;
  const moves: LegalMove[] = [];

  for (const pieceId of rem) {
    const seen = new Set<string>();
    let count = 0;
    for (const ori of uniqueOrientations(pieceId)) {
      for (const [ax, ay] of anchors) {
        for (const [dx, dy] of ori.cells) {
          if (count >= maxPerPiece) break;
          const x = ax - dx;
          const y = ay - dy;
          if (x < 0 || y < 0 || x + ori.width > s.size || y + ori.height > s.size) continue;
          const sig = `${x},${y},${ori.rotation},${ori.flipped ? 1 : 0}`;
          if (seen.has(sig)) continue;

          let ok = true;
          let touchesCorner = isFirst;
          for (const [cx, cy] of ori.cells) {
            const px = x + cx;
            const py = y + cy;
            if (cellAt(s.board, s.size, px, py) !== -1) {
              ok = false;
              break;
            }
            if (!isFirst) {
              if (hasOrthoNeighbor(s.board, s.size, px, py, seat)) {
                ok = false;
                break;
              }
              if (!touchesCorner && hasDiagNeighbor(s.board, s.size, px, py, seat)) {
                touchesCorner = true;
              }
            }
          }
          if (!ok || !touchesCorner) continue;
          if (isFirst && !ori.cells.some(([cx, cy]) => x + cx === sx && y + cy === sy)) continue;

          seen.add(sig);
          moves.push({
            pieceId,
            rotation: ori.rotation,
            flipped: ori.flipped,
            x,
            y,
            cells: ori.cells.map(([cx, cy]) => [x + cx, y + cy]),
          });
          count++;
        }
        if (count >= maxPerPiece) break;
      }
      if (count >= maxPerPiece) break;
    }
  }
  return moves;
}

export function squaresLeftOf(remainingIds: readonly string[]): number {
  let sum = 0;
  for (const id of remainingIds) sum += PIECE_BY_ID[id]?.size ?? 0;
  return sum;
}

export function scoreOf(remainingIds: readonly string[], lastPieceId: string | null): number {
  const left = squaresLeftOf(remainingIds);
  if (left === 0) {
    return lastPieceId === 'I1' ? 20 : 15;
  }
  return -left;
}

function toView(s: Blocks4State): Blocks4View {
  const scores: Record<string, number> = {};
  const squaresLeft: Record<string, number> = {};
  for (const id of s.ids) {
    const rem = s.remaining[id]!;
    squaresLeft[id] = squaresLeftOf(rem);
    scores[id] = scoreOf(rem, s.lastPiece[id] ?? null);
  }
  return { ...s, scores, squaresLeft };
}

function signed(n: number): string {
  return n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0';
}

function buildResult(s: Blocks4State): GameResult | null {
  if (s.log.length === 0) return null;
  const v = toView(s);
  const order = [...s.ids].sort((a, b) => v.scores[b]! - v.scores[a]!);
  const top = v.scores[order[0]!]!;
  const winners = s.ids.filter((id) => v.scores[id] === top);

  // Track placed squares over turns for race chart.
  const placedSoFar: Record<string, number> = Object.fromEntries(s.ids.map((id) => [id, 0]));
  const pointsMap: Record<string, number[]> = Object.fromEntries(s.ids.map((id) => [id, [0]]));
  for (const e of s.log) {
    placedSoFar[e.by] = (placedSoFar[e.by] ?? 0) + e.size;
    for (const id of s.ids) pointsMap[id]!.push(placedSoFar[id]!);
  }
  const race = raceStory({
    series: s.ids.map((playerId) => ({ playerId, points: pointsMap[playerId]! })),
    winners,
    step: 'turn',
    title: 'Squares inlaid',
    unit: ' sq',
  });

  const facts: StoryFact[] = [];
  const clearedAll = s.ids.filter((id) => v.squaresLeft[id] === 0);
  if (clearedAll.length > 0) {
    facts.push({
      label: 'Full tray',
      text: `${clearedAll.map((id) => `{${id}}`).join(' and ')} inlaid all 21 pieces.`,
      playerIds: clearedAll,
      tone: 'good',
    });
  }
  const unitFinish = clearedAll.filter((id) => s.lastPiece[id] === 'I1');
  if (unitFinish.length > 0) {
    facts.push({
      label: 'Cornerstone finish',
      text: `${unitFinish.map((id) => `{${id}}`).join(' and ')} closed with the single Unit for +20.`,
      playerIds: unitFinish,
      tone: 'good',
    });
  }

  const recap: RecapEvent[] = s.log.map((e) => ({
    round: e.seq,
    actor: e.by,
    text: `{${e.by}} inlaid ${PIECE_BY_ID[e.pieceId]?.name ?? e.pieceId} (${e.size})`,
    tag: `${e.size}`,
    ...(e.size === 5 ? { tone: 'good' as const } : {}),
  }));

  return {
    // Everybody level is a draw, not a win they all share.
    winners: winners.length === s.ids.length ? [] : winners,
    summary:
      winners.length > 1
        ? `Tied at ${signed(top)}`
        : `${signed(top)} to ${signed(v.scores[order[1]!]!)}`,
    reveal: {
      ids: s.ids,
      size: s.size,
      board: [...s.board],
      stones: [...s.stones],
      scores: { ...v.scores },
      squaresLeft: { ...v.squaresLeft },
    } satisfies Blocks4Reveal,
    roundName: 'Move',
    recap: recap.slice(-40),
    standings: s.ids.map((playerId) => ({
      playerId,
      outcome:
        winners.length === s.ids.length ? 'draw' : winners.includes(playerId) ? 'win' : 'loss',
    })),
    stats: {
      columns: ['Score', 'Placed', 'Left'],
      rows: order.map((id) => ({
        playerId: id,
        values: [v.scores[id]!, TOTAL_SQUARES - v.squaresLeft[id]!, v.squaresLeft[id]!],
      })),
    },
    story: {
      headlines: race.headlines.slice(0, 4),
      charts: [race.chart],
      facts: [...facts, ...race.facts].slice(0, 6),
    },
    highlights:
      unitFinish.length > 0
        ? [
            {
              award: 'Final keystone',
              playerIds: unitFinish,
              text: 'placed the Unit piece last for +20',
              value: 20,
            },
          ]
        : [],
  };
}

export const blocks4: GameModule<
  Blocks4State,
  Blocks4Action,
  Blocks4View,
  Blocks4View,
  Blocks4Options
> = {
  meta,
  optionsSchema,
  actionSchema,
  defaultOptions: () => ({}),

  setup({ playerIds }) {
    if (playerIds.length < 2 || playerIds.length > 4) {
      throw new GameError('BAD_PLAYER_COUNT', 'Cornerstones takes 2 to 4 players.');
    }
    const size = boardSizeFor(playerIds.length);
    const starts = startsFor(playerIds.length, size);
    const stones = STONES.slice(0, playerIds.length).map((st) => st.id);
    return {
      ids: [...playerIds],
      size,
      board: new Array<number>(size * size).fill(-1),
      starts,
      stones,
      remaining: Object.fromEntries(playerIds.map((id) => [id, [...ALL_PIECE_IDS]])),
      placedFirst: Object.fromEntries(playerIds.map((id) => [id, false])),
      lastPiece: Object.fromEntries(playerIds.map((id) => [id, null])),
      stuck: Object.fromEntries(playerIds.map((id) => [id, false])),
      turn: playerIds[0]!,
      seq: 0,
      over: false,
      log: [],
    };
  },

  getPlayerView: toView,
  getTableView: toView,

  applyAction(s, id, action) {
    if (s.over) throw new GameError('GAME_OVER', 'This game is over.');
    if (id !== s.turn) throw new GameError('NOT_YOUR_TURN', "It isn't your turn.");
    if (action.seq !== s.seq) throw new GameError('STALE', 'That turn already happened.');

    const seat = s.ids.indexOf(id);
    const check = checkPlacement(
      s,
      seat,
      action.pieceId,
      action.rotation,
      action.flipped,
      action.x,
      action.y,
    );
    if (!check.legal) {
      throw new GameError('ILLEGAL_MOVE', check.reason);
    }

    const board = [...s.board];
    for (const [cx, cy] of check.cells) {
      board[cy * s.size + cx] = seat;
    }

    const remaining = {
      ...s.remaining,
      [id]: s.remaining[id]!.filter((pid) => pid !== action.pieceId),
    };
    const placedFirst = { ...s.placedFirst, [id]: true };
    const lastPiece = { ...s.lastPiece, [id]: action.pieceId };
    const stuck = { ...s.stuck };

    const baseState: Blocks4State = {
      ...s,
      board,
      remaining,
      placedFirst,
      lastPiece,
      stuck,
      seq: s.seq + 1,
      log: [
        ...s.log,
        {
          seq: s.seq + 1,
          by: id,
          seat,
          pieceId: action.pieceId,
          size: check.cells.length,
          cells: check.cells,
        },
      ],
    };

    // Advance turn, automatically passing any player who has no legal placement left.
    let nextTurn = id;
    let found = false;
    for (let step = 1; step <= s.ids.length; step++) {
      const idx = (seat + step) % s.ids.length;
      const candId = s.ids[idx]!;
      if (stuck[candId]) continue;
      if (hasAnyLegalMove(baseState, idx)) {
        nextTurn = candId;
        found = true;
        break;
      } else {
        stuck[candId] = true;
      }
    }

    return {
      ...baseState,
      stuck,
      turn: nextTurn,
      over: !found,
    };
  },

  waitingOn: (s) => (s.over ? [] : [s.turn]),

  announce(prev, next) {
    if (!prev || next.log.length <= prev.log.length) return [];
    const e = next.log.at(-1)!;
    const rem = next.remaining[e.by]!;
    if (rem.length === 0) {
      return [
        e.pieceId === 'I1'
          ? `{${e.by}} inlaid every piece — finishing with the Unit for +20!`
          : `{${e.by}} inlaid all 21 pieces!`,
      ];
    }
    return [];
  },

  getResult: (s) => (s.over ? buildResult(s) : null),
  partialResult: buildResult,

  botDelayMs: 1900,
  bot: ({ view, playerId, level, rng }) => chooseMove(view, playerId, level, rng),
};
