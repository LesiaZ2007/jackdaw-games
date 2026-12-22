import { coord, type Board } from '@jackdaw/boards';
export interface Position extends Board {
  rights: number;
  rookFiles?: [number, number];
  ep: number;
  quiet: number;
}
export interface Chess extends Position {
  taken: string;
  companion?: { from: number; to: number };
  check: boolean;
}
export interface Move {
  from: number;
  to: number;
  promotion?: number;
  castle?: { king: number; from: number; to: number };
}
export const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0';
export function fen(s: string): Position {
  const [rows, side, rights, ep, quiet] = s.split(' ');
  return {
    cells: [...rows!.replaceAll('/', '').replace(/\d/g, (d) => '.'.repeat(+d))].map(
      (c) => '.PNBRQK'.indexOf(c.toUpperCase()) * (c === c.toUpperCase() ? 1 : -1),
    ),
    turn: side === 'w' ? 1 : -1,
    rights: [...'KQkq'].reduce((v, c, i) => (rights!.includes(c) ? v | (1 << i) : v), 0),
    ep: ep === '-' ? -1 : 'abcdefgh'.indexOf(ep![0]!) + 8 * (8 - Number(ep![1])),
    quiet: Number(quiet) || 0,
  };
}
// One index for each bishop pair, queen file and knight pair.
export function shuffled(index: number): Position {
  const rank = Array<string>(8).fill('');
  const open = () => rank.flatMap((v, i) => (v ? [] : [i]));
  rank[2 * (index % 4) + 1] = 'B';
  rank[2 * (Math.floor(index / 4) % 4)] = 'B';
  rank[open()[Math.floor(index / 16) % 6]!] = 'Q';
  const files = open();
  const pairs = files.flatMap((a, i) => files.slice(i + 1).map((b) => [a, b]));
  for (const f of pairs[Math.floor(index / 96)]!) rank[f] = 'N';
  const [left, king, right] = open();
  rank[left!] = rank[right!] = 'R';
  rank[king!] = 'K';
  const row = rank.join('');
  return {
    ...fen(start.replace('rnbqkbnr', row.toLowerCase()).replace('RNBQKBNR', row)),
    rookFiles: [right!, left!],
  };
}
const steps = [1, -1, 8, -8, 7, -7, 9, -9, 6, -6, 10, -10, 15, -15, 17, -17];
const rays = Array.from({ length: 64 }, (_, i) =>
  steps.map((d, k) => {
    const line: number[] = [];
    for (
      let j = i + d;
      j >= 0 && j < 64 && Math.abs((j % 8) - ((j - d) % 8)) <= (k >= 8 ? 2 : 1);
      j += d
    ) {
      line.push(j);
      if (k >= 8) break;
    }
    return line;
  }),
);
export function attacked(b: number[], sq: number, by: number) {
  const lines = rays[sq]!;
  for (let k = 0; k < 16; k++) {
    const line = lines[k]!;
    for (let n = 0; n < line.length; n++) {
      const j = line[n]!,
        v = b[j]! * by;
      if (!v) continue;
      if (k >= 8) {
        if (v === 2) return true;
      } else if (
        v === 5 ||
        v === (k < 4 ? 4 : 3) ||
        (!n && (v === 6 || (v === 1 && k >= 4 && (j - sq) * by > 0)))
      )
        return true;
      break;
    }
  }
  return false;
}
export const inCheck = (p: Position) => attacked(p.cells, p.cells.indexOf(6 * p.turn), -p.turn);
const classic = [7, 0] as const;
function mask(p: Position, i: number) {
  if (i >= 8 && i < 56) return 0;
  const [right, left] = p.rookFiles ?? classic;
  return (i % 8 === right ? 1 : i % 8 === left ? 2 : 0) << (i < 8 ? 2 : 0);
}
function castles(p: Position, king: number, moves: Move[]) {
  const { cells: b, turn: s } = p,
    base = s === 1 ? 56 : 0;
  if (king >> 3 !== base >> 3 || attacked(b, king, -s)) return;
  for (const file of p.rookFiles ?? classic) {
    const rook = base + file;
    if (!(p.rights & mask(p, rook)) || b[rook] !== 4 * s) continue;
    const short = rook > king,
      end = base + (short ? 6 : 2),
      to = base + (short ? 5 : 3);
    const clear = b.slice();
    clear[king] = clear[rook] = 0;
    if (clear.slice(Math.min(king, rook, end, to), Math.max(king, rook, end, to) + 1).some(Boolean))
      continue;
    // The rook stays for transit checks. Its departure may expose the final square.
    const transit = b.slice();
    transit[king] = 0;
    let safe = true;
    for (let i = king; i !== end; i += Math.sign(end - king))
      if (attacked(transit, i, -s)) safe = false;
    clear[to] = 4 * s;
    if (safe && !attacked(clear, end, -s))
      moves.push({
        from: king,
        to: p.rookFiles ? rook : end,
        castle: { king: end, from: rook, to },
      });
  }
}
export function make(p: Position, m: Move): Position {
  const { from: f, to: t } = m,
    b = p.cells.slice(),
    v = b[f]!,
    s = p.turn,
    pawn = v === s,
    king = v === 6 * s;
  const capture = !m.castle && b[t] !== 0;
  b[f] = 0;
  if (m.castle) {
    b[m.castle.from] = 0;
    b[m.castle.king] = v;
    b[m.castle.to] = 4 * s;
  } else {
    b[t] = m.promotion ? s * m.promotion : v;
    if (pawn && t === p.ep) b[t + 8 * s] = 0;
  }
  return {
    cells: b,
    rookFiles: p.rookFiles,
    turn: -s,
    ep: pawn && Math.abs(t - f) === 16 ? (f + t) / 2 : -1,
    rights: p.rights & ~(mask(p, f) | mask(p, t) | (king ? (s === 1 ? 3 : 12) : 0)),
    quiet: capture || pawn ? 0 : p.quiet + 1,
  };
}
export function legal(p: Position, tactical = false) {
  const moves: Move[] = [],
    s = p.turn,
    b = p.cells,
    king = b.indexOf(6 * s);
  for (let from = 0; from < 64; from++) {
    const v = b[from]! * s;
    if (v <= 0) continue;
    const add = (to: number) => {
      const promotes = v === 1 && (to < 8 || to >= 56);
      if (tactical && !b[to] && !promotes && !(v === 1 && to === p.ep)) return;
      // Test on a scratch board so pinned pieces and discovered en passant checks use the same rule.
      const m = { from, to },
        q = make(p, m);
      if (attacked(q.cells, v === 6 ? to : king, -s)) return;
      if (promotes) {
        for (const promotion of [5, 4, 3, 2]) moves.push({ ...m, promotion });
      } else moves.push(m);
    };
    if (v === 1) {
      const t = from - 8 * s;
      if (!b[t]) {
        add(t);
        if (from >> 3 === (s === 1 ? 6 : 1) && !b[t - 8 * s]) add(t - 8 * s);
      }
      for (const j of [t - 1, t + 1])
        // From a7 or h2 the diagonal can fall off the board, where -1 would match "no en passant".
        if (b[j] !== undefined && Math.abs((j % 8) - (from % 8)) === 1)
          if (b[j]! * s < 0 || j === p.ep) add(j);
      continue;
    }
    const lines = rays[from]!;
    for (let k = v === 2 ? 8 : v === 3 ? 4 : 0; k < (v === 2 ? 16 : v === 4 ? 4 : 8); k++) {
      for (const j of lines[k]!) {
        if (b[j]! * s > 0) break;
        add(j);
        if (b[j] || v === 6) break;
      }
    }
    if (!tactical && v === 6 && p.rights) castles(p, from, moves);
  }
  return moves;
}
export function perft(p: Position, depth: number): number {
  if (!depth) return 1;
  const ms = legal(p);
  return depth === 1 ? ms.length : ms.reduce((n, m) => n + perft(make(p, m), depth - 1), 0);
}
export function key(p: Position, ms = legal(p)) {
  const ep = p.ep >= 0 && ms.some((m) => m.to === p.ep && p.cells[m.from] === p.turn) ? p.ep : -1;
  return String.fromCharCode(...p.cells.map((v) => v + 75), p.turn + 75, p.rights + 75, ep + 75);
}
export function insufficient(p: Position) {
  let minors = 0,
    knights = 0,
    colors = 0;
  for (let i = 0; i < 64; i++) {
    const v = Math.abs(p.cells[i]!);
    if (!v || v === 6) continue;
    if (v === 1 || v > 3) return false;
    minors++;
    if (v === 2) knights++;
    else colors |= 1 << ((i + (i >> 3)) & 1);
  }
  return minors < 2 || (!knights && colors !== 3);
}
// Include mates helped by a defender blocking an escape.
export function canMate(p: Position, side: number) {
  const own = p.cells.map((v) => v * side).filter((v) => v > 0 && v !== 6);
  if (!own.length) return false;
  if (own.some((v) => v === 1 || v >= 4)) return true;
  if (own.includes(2))
    return own.length > 1 || p.cells.some((v) => v * side < 0 && Math.abs(v) < 5);
  return (
    p.cells.some((v) => Math.abs(v) === 1 || Math.abs(v) === 2) ||
    new Set(p.cells.flatMap((v, i) => (Math.abs(v) === 3 ? [(i + (i >> 3)) & 1] : []))).size === 2
  );
}
export function figure(v: number) {
  return (v > 0 ? ' ♙♘♗♖♕♔' : ' ♟♞♝♜♛♚')[Math.abs(v)]!;
}
export function notation(p: Position, m: Move, moves: Move[], capture: boolean) {
  const v = p.cells[m.from]!,
    file = coord(m.from, 8)[0]!,
    rank = coord(m.from, 8)[1]!;
  if (m.castle) return m.to > m.from ? 'O-O' : 'O-O-O';
  const other = moves.filter((x) => x.to === m.to && x.from !== m.from && p.cells[x.from] === v);
  const disambiguate = !other.length
    ? ''
    : !other.some((x) => x.from % 8 === m.from % 8)
      ? file
      : !other.some((x) => x.from >> 3 === m.from >> 3)
        ? rank
        : file + rank;
  return (
    (Math.abs(v) === 1 ? (capture ? file : '') : figure(v) + disambiguate) +
    (capture ? '×' : '') +
    coord(m.to, 8) +
    (m.promotion ? '=' + figure(m.promotion * p.turn) : '')
  );
}
