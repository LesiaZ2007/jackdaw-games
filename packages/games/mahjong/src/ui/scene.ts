import type { MahjongTableView } from '../rules';
import { tileKind, TOTAL_TILES, type TileKind } from '../tiles';

/**
 * Where every tile on the table sits, in tile widths, from the seat at the bottom of the screen:
 * x to the right, y away from you, z up. Only what the public view shows goes in, so a hidden
 * tile here is a blank back with a made-up name.
 */
export interface Pose {
  x: number;
  y: number;
  z: number;
  /** Turn on the table, in quarter turns counted against the clock. */
  turn: number;
  /** Tipped back from lying flat: 0 face up, 90 standing with its face to its owner, 180 face down. */
  tip: number;
  size: number;
}
export interface Piece extends Pose {
  id: string;
  kind: TileKind | null;
}

export const TILE = { w: 1, h: 1.34, d: 0.74 };
/** From the middle of the table to its edge. */
export const HALF = 12.4;
const WALL = 0.86;
const WALL_AT = 9.1;
/** Stacks to a side of the wall. */
const SIDE = 17;
const HAND_AT = 11.05;
const SHOWN = 0.98;
/** Where the newest tile stands for everyone to see. */
export const MIDDLE: Pose = { x: 0, y: 0.3, z: 0.95, turn: 0, tip: 36, size: 1.9 };

/** A spot `along` a player's own edge and `out` from the middle, as the bottom player sees it. */
function place(rel: number, along: number, out: number): { x: number; y: number } {
  if (rel === 0) return { x: along, y: -out };
  if (rel === 1) return { x: out, y: along };
  if (rel === 2) return { x: -along, y: out };
  return { x: -out, y: -along };
}

export function wallPose(n: number): Pose {
  const stack = Math.floor(n / 2);
  const side = Math.floor(stack / SIDE);
  const i = stack % SIDE;
  // Four sides overlap at the corners like a pinwheel.
  const at = place(side, (i - (SIDE - 1) / 2) * WALL + 0.55, WALL_AT);
  const lift = n % 2 === 0 ? 1.5 : 0.5;
  return { ...at, z: TILE.d * WALL * lift, turn: side, tip: 180, size: WALL };
}

/** Discards read the right way up for everyone looking at this screen. */
function rowPose(rel: number, i: number): Pose {
  const [w, h] = [1.06, TILE.h + 0.08];
  const flat = { z: TILE.d / 2, turn: 0, tip: 0, size: 1 };
  if (rel % 2 === 0) {
    const [c, r] = [i % 12, Math.floor(i / 12)];
    const x = (c - 5.5) * w;
    return { ...flat, x, y: rel === 0 ? -5.15 - r * h : 6.55 - r * h };
  }
  const [c, r] = [i % 5, Math.floor(i / 5)];
  const x = rel === 1 ? 2.95 + c * w : -2.95 - (4 - c) * w;
  return { ...flat, x, y: 2.95 - r * h };
}

/** The spare tiles of a very long hand would leave their own space, so later rows close up. */
const rowRoom = (rel: number) => (rel % 2 === 0 ? 24 : 25);

export interface Scene {
  pieces: Piece[];
  /** The newest discard's id while it stands in the middle. */
  newest: string | null;
  hand: number;
}

export function handSlot(rel: number, i: number, count: number, shown: number, own: boolean): Pose {
  if (own && rel === 0)
    // Your own tiles are under the table on your screen, so they come and go over its near edge.
    return {
      x: (i - (count - 1) / 2) * 1.02,
      y: -HALF - 2.6,
      z: 1.6,
      turn: 0,
      tip: 62,
      size: 1.25,
    };
  const total = count + shown;
  const at = place(rel, i - (total - 1) / 2, HAND_AT);
  return { ...at, z: TILE.h / 2, turn: rel, tip: 90, size: 0.98 };
}

export function sceneOf(v: MahjongTableView, bottom: number, own: boolean): Scene {
  const pieces: Piece[] = [];
  const end = v.wallFrontDrawn + v.wallLeft;
  for (let n = v.wallFrontDrawn; n < Math.min(end, TOTAL_TILES); n++)
    pieces.push({ id: `w${n}`, kind: null, ...wallPose(n) });

  let newest: string | null = null;
  for (let rel = 0; rel < 4; rel++) {
    const id = v.ids[(bottom + rel) % 4]!;
    const melds = v.melds[id] ?? [];
    const shown = melds.reduce((a, m) => a + (m.kinds.length || 4) * SHOWN + 0.35, 0);
    const over = v.phase === 'handEnd' || v.phase === 'over';
    const open = over ? v.lastHand?.hands[id] : undefined;
    const count = open?.length ?? v.handCounts[id] ?? 0;
    if (!(own && rel === 0))
      for (let i = 0; i < count; i++) {
        const slot = handSlot(rel, i, count, shown, own);
        // When a hand is over everyone tips their tiles forward to show them.
        const tipped = open ? { ...slot, z: TILE.d / 2, tip: 0 } : slot;
        pieces.push({
          id: `h${id}:${i}`,
          kind: open ? tileKind(open[i]!) : null,
          ...tipped,
          turn: rel,
        });
      }

    const base = own && rel === 0 ? 0 : count;
    let along = base - (base + shown - 1) / 2 + 0.35;
    melds.forEach((m, j) => {
      const hidden = m.kinds.length === 0;
      // The taken tile keeps its own name so it can be followed from the middle.
      const ids = m.tiles.length === m.kinds.length ? m.tiles : [];
      const byKind = [...ids];
      (hidden ? [null, null, null, null] : m.kinds).forEach((kind, k) => {
        const own = byKind.findIndex((t) => tileKind(t) === kind);
        const tile = own >= 0 ? byKind.splice(own, 1)[0] : undefined;
        pieces.push({
          id: tile === undefined ? `m${id}:${j}:${k}` : `t${tile}`,
          kind,
          ...place(rel, along + k * SHOWN, HAND_AT),
          z: (TILE.d * 0.96) / 2,
          turn: rel,
          tip: hidden ? 180 : 0,
          size: 0.96,
        });
      });
      along += (m.kinds.length || 4) * SHOWN + 0.35;
    });

    const row = v.discards[id] ?? [];
    row.forEach((t, i) => {
      const last = v.lastDiscard?.tile === t && i === row.length - 1;
      if (last) newest = `t${t}`;
      const spot = Math.min(i, rowRoom(rel) - 1);
      const p = last ? MIDDLE : rowPose(rel, spot);
      const heap = last ? 0 : (i - spot) * TILE.d;
      pieces.push({ id: `t${t}`, kind: tileKind(t), ...p, z: p.z + heap });
    });
  }
  return { pieces, newest, hand: v.handNumber };
}

export interface Move {
  piece: Piece;
  from: Pose;
  delay: number;
  ms: number;
  /** How high it rises on the way, in tile widths. */
  arc: number;
  /** Whole tumbles on the way. */
  spin: number;
}

const near = (a: Pose, b: Pose) =>
  Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.z - b.z) < 0.02 &&
  a.tip === b.tip &&
  a.turn === b.turn &&
  a.size === b.size;

/**
 * What to move, and in what order, to get from one table to the next. A phone can hear about
 * several turns at once, so each throw waits for the one before it.
 */
export function movesBetween(
  was: MahjongTableView,
  now: MahjongTableView,
  bottom: number,
  own: boolean,
): Move[] {
  const old = sceneOf(was, bottom, own);
  const next = sceneOf(now, bottom, own);
  const at = new Map(old.pieces.map((p) => [p.id, p]));
  if (old.hand !== now.handNumber) return dealMoves(now, bottom, own);
  const rel = (id: string) => (now.ids.indexOf(id) - bottom + 4) % 4;
  const shownOf = (v: MahjongTableView, id: string) =>
    (v.melds[id] ?? []).reduce((a, m) => a + (m.kinds.length || 4) * SHOWN + 0.35, 0);
  const slot = (id: string, i: number) => {
    const count = was.handCounts[id] ?? 13;
    return handSlot(rel(id), Math.min(i, count - 1), count, shownOf(was, id), own);
  };

  const moves = new Map<string, Move>();
  const add = (piece: Piece, from: Pose, delay: number, ms: number, arc: number, spin = 0) =>
    moves.set(piece.id, { piece, from, delay, ms, arc, spin });

  // Throws, in turn order from whoever was to play.
  const first = Math.max(0, was.ids.indexOf(was.turn));
  const thrown = now.ids
    .flatMap((id, seat) =>
      (now.discards[id] ?? [])
        .filter((t) => !at.has(`t${t}`))
        .map((t, i) => ({ id, t, order: ((seat - first + 4) % 4) + i * 4 })),
    )
    .sort((a, b) => a.order - b.order);
  const pieceOf = new Map(next.pieces.map((p) => [p.id, p]));
  thrown.forEach(({ id, t }, i) => {
    const piece = pieceOf.get(`t${t}`)!;
    const hidden = (t * 7) % Math.max(1, was.handCounts[id] ?? 13);
    add(piece, slot(id, hidden), 160 + i * 420, 720, 3.4, 1);
  });
  const threw = thrown.length ? 160 + (thrown.length - 1) * 420 + 560 : 0;

  // Sets just laid down: the taken tile comes from the middle, the rest from the hand.
  let taken = 0;
  for (const p of next.pieces) {
    if (moves.has(p.id) || (p.id[0] !== 't' && p.id[0] !== 'm')) continue;
    const before = at.get(p.id);
    if (before) {
      if (!near(before, p)) {
        const lifted = before.size > 1.5;
        const claimed = lifted && p.size < 0.97;
        add(p, before, claimed ? 120 : 0, claimed ? 820 : 520, claimed ? 3 : 1.1);
      }
      continue;
    }
    const id = now.ids.find((x) =>
      (now.melds[x] ?? []).some((m, j) =>
        p.id[0] === 'm' ? p.id.startsWith(`m${x}:${j}:`) : m.tiles.includes(+p.id.slice(1)),
      ),
    );
    if (id) add(p, slot(id, 3 + taken++), 60 + taken * 70, 620, 1.2);
  }

  // Draws: the tiles missing from the wall go to whoever is holding more now.
  const drawn: number[] = [];
  for (let n = was.wallFrontDrawn; n < now.wallFrontDrawn; n++) drawn.push(n);
  const [oldEnd, newEnd] = [was.wallFrontDrawn + was.wallLeft, now.wallFrontDrawn + now.wallLeft];
  for (let n = newEnd; n < oldEnd; n++) drawn.push(n);
  const holder = now.ids.indexOf(now.turn);
  drawn.forEach((n, i) => {
    const seat = (holder - (drawn.length - 1 - i) + 40) % 4;
    const id = now.ids[seat]!;
    const count = now.handCounts[id] ?? 13;
    const to = handSlot(rel(id), count - 1, count, shownOf(now, id), own);
    const last = i === drawn.length - 1;
    const real = last ? pieceOf.get(`h${id}:${count - 1}`) : undefined;
    // A tile that has already been thrown on again flies as a stand-in and is gone on landing.
    const piece = real ?? { id: `x${n}`, kind: null, ...to };
    add(piece, wallPose(n), last ? threw : 60 + i * 420, 640, 1.8);
  });

  // Everything else that shifted closes up quietly, and a finished hand tips over in a wave.
  let wave = 0;
  for (const p of next.pieces) {
    if (moves.has(p.id)) continue;
    const before = at.get(p.id);
    if (!before || near(before, p)) continue;
    const tipping = before.tip !== p.tip;
    add(p, before, tipping ? 200 + wave++ * 28 : 120, tipping ? 420 : 300, 0);
  }
  return [...moves.values()];
}

/** A new hand: the wall is stacked, then tiles go out four at a time. */
export function dealMoves(now: MahjongTableView, bottom: number, own: boolean): Move[] {
  const { pieces } = sceneOf(now, bottom, own);
  const moves: Move[] = [];
  for (const p of pieces) {
    if (p.id[0] === 'w') {
      const n = +p.id.slice(1);
      const i = Math.floor(n / 2) % SIDE;
      const wall = { ...p, z: p.z + 5 + (n % 2), turn: p.turn + 0.12 };
      moves.push({
        piece: p,
        from: wall,
        delay: i * 22 + (n % 2 ? 0 : 90),
        ms: 380,
        arc: 0,
        spin: 0,
      });
    } else if (p.id[0] === 'h') {
      const [id, i] = [
        p.id.slice(1, p.id.lastIndexOf(':')),
        +p.id.slice(p.id.lastIndexOf(':') + 1),
      ];
      const seat = (now.ids.indexOf(id) - now.dealerSeat + 4) % 4;
      const round = Math.floor(i / 4);
      const n = Math.min(TOTAL_TILES - 1, round * 16 + seat * 4 + (i % 4));
      const delay = 640 + (round * 4 + seat) * 85 + (i % 4) * 18;
      moves.push({ piece: p, from: wallPose(n), delay, ms: 460, arc: 1.6, spin: 0 });
    }
  }
  return moves;
}
