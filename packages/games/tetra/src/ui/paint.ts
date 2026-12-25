import { cellsOf, H, HIDDEN, W, type Kind, type Piece } from '../sim';

/**
 * Drawing wells. Every pane is cut from real medieval glass (`glass.webp`: eight rows, one per
 * shape and one of limestone for rubble, four cuttings each, lead round every edge), set in front
 * of a grisaille window that lights from the sill up as rows are cleared. Wells are always dark,
 * like a church by day, so the glass reads the same in the day and dark looks. The wall round
 * them follows the look.
 */

const ORDER = 'IJLOSTZG';
const TILE = 96;
/** Used until the pictures arrive, for wells too small to show the painting, and for shards. */
export const PANE: Record<Kind | 'G', string> = {
  I: '#ecba3e',
  O: '#26a0d6',
  T: '#ce3028',
  S: '#dee6dc',
  Z: '#8c60be',
  J: '#2c8e4c',
  L: '#3054ba',
  G: '#70685f',
};
const LEAD = '#14151a';
const GROUND = '#0d0e13';

let glass: HTMLImageElement | null = null;
let light: HTMLImageElement | null = null;
const waiting = new Set<() => void>();

/** Starts loading the pictures; `again` runs once each is in, so still wells repaint. */
export function loadGlass(again: () => void): () => void {
  if (!glass) {
    const get = (name: string) => {
      const im = new Image();
      im.onload = () => waiting.forEach((f) => f());
      im.src = `/games/tetra/${name}.webp`;
      return im;
    };
    glass = get('glass');
    light = get('window');
  }
  waiting.add(again);
  return () => {
    waiting.delete(again);
  };
}

const ready = (im: HTMLImageElement | null): im is HTMLImageElement =>
  Boolean(im && im.complete && im.naturalWidth > 0);

/** Fits a canvas to its box at the device's pixel ratio; returns the cell size in device px. */
export function fitCanvas(c: HTMLCanvasElement): number {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(1, Math.round(c.clientWidth * dpr));
  const h = Math.max(1, Math.round(c.clientHeight * dpr));
  if (c.width !== w) c.width = w;
  if (c.height !== h) c.height = h;
  return Math.max(1, Math.floor(Math.min(w / W, h / H)));
}

function pane(
  g: CanvasRenderingContext2D,
  kind: Kind | 'G',
  cut: number,
  x: number,
  y: number,
  s: number,
) {
  if (s >= 11 && ready(glass)) {
    g.drawImage(glass, (cut % 4) * TILE, ORDER.indexOf(kind) * TILE, TILE, TILE, x, y, s, s);
    return;
  }
  g.fillStyle = LEAD;
  g.fillRect(x, y, s, s);
  const e = s >= 6 ? 1 : 0.5;
  g.fillStyle = PANE[kind];
  g.fillRect(x + e, y + e, s - e, s - e);
}

/** What just happened in a well, for the painter to play out. `at` is performance.now(). */
export type Fx =
  | { t: 'drop'; at: number; piece: Piece; from: number }
  | { t: 'lock'; at: number; piece: Piece }
  | { t: 'clear'; at: number; rows: number[]; before: string; lines: number; big: boolean }
  | { t: 'rise'; at: number; rows: number };

const HOLD_MS = 90;
const FALL_MS = 190;
const RISE_MS = 160;
const SHARD_MS = 850;
export const FX_MS = 950;

const ease = (t: number) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;

export interface PaintOpts {
  piece?: Piece | null;
  ghost?: Piece | null;
  /** Out of the round: the light behind goes out and the glass with it. */
  dim?: boolean;
  /** How many rows of the window behind are lit, from the sill up (0 to 20). */
  lit?: number;
  /** The player's own well: faint glazing bars and effects. */
  live?: boolean;
  fx?: Fx[];
  now?: number;
  still?: boolean;
}

/** Paints a whole well into a canvas already sized by `fitCanvas`. */
export function paintWell(c: HTMLCanvasElement, well: string, s: number, o: PaintOpts = {}) {
  const g = c.getContext('2d');
  if (!g) return;
  const t = o.now ?? 0;
  const ox = Math.floor((c.width - s * W) / 2);
  const oy = Math.floor((c.height - s * H) / 2);
  const inner = s * (H - HIDDEN);
  const top = oy + s * HIDDEN;
  g.globalAlpha = 1;
  g.fillStyle = GROUND;
  g.fillRect(0, 0, c.width, c.height);

  // The window behind: barely there unlit, brighter where it's lit, and ablaze for a moment
  // when rows go.
  if (ready(light)) {
    const lit = o.dim ? 0 : Math.min(20, Math.max(0, o.lit ?? 0));
    let blaze = 0;
    if (!o.dim)
      for (const f of o.fx ?? [])
        if (f.t === 'clear')
          blaze = Math.max(blaze, (0.1 + f.lines * 0.09) * (1 - ease((t - f.at) / 700)));
    const { naturalWidth: iw, naturalHeight: ih } = light;
    g.globalAlpha = 0.1 + blaze;
    g.drawImage(light, ox, top, s * W, inner);
    if (lit > 0) {
      const share = lit / 20;
      g.globalAlpha = 0.24;
      g.drawImage(
        light,
        0,
        ih * (1 - share),
        iw,
        ih * share,
        ox,
        top + inner * (1 - share),
        s * W,
        inner * share,
      );
    }
    g.globalAlpha = 1;
  }
  if (o.live) {
    g.strokeStyle = 'rgba(200, 210, 225, 0.11)';
    g.lineWidth = 1;
    g.beginPath();
    for (let x = 1; x < W; x++) {
      g.moveTo(ox + x * s + 0.5, top);
      g.lineTo(ox + x * s + 0.5, oy + s * H);
    }
    for (let y = HIDDEN + 1; y < H; y++) {
      g.moveTo(ox, oy + y * s + 0.5);
      g.lineTo(ox + s * W, oy + y * s + 0.5);
    }
    g.stroke();
    g.fillStyle = 'rgba(200, 210, 225, 0.4)';
    g.fillRect(ox, top - 1, s * W, 2);
  }

  // How far each row still sits above (or below) its place while clears fall and rubble rises.
  const off = new Array<number>(H).fill(0);
  if (!o.still)
    for (const f of o.fx ?? []) {
      const age = t - f.at;
      if (f.t === 'clear') {
        const left = 1 - ease((age - HOLD_MS) / FALL_MS);
        if (left <= 0) continue;
        let y = H - 1;
        let under = 0;
        for (let old = H - 1; old >= 0; old--) {
          if (f.rows.includes(old)) under++;
          else off[y--]! -= under * left;
        }
      } else if (f.t === 'rise') {
        const left = 1 - ease(age / RISE_MS);
        if (left > 0) for (let y = 0; y < H; y++) off[y]! += f.rows * left;
      }
    }

  g.globalAlpha = o.dim ? 0.3 : 1;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const ch = well[y * W + x];
      if (!ch || ch === '.') continue;
      const kind = ch as Kind | 'G';
      pane(g, kind, x * 3 + kind.charCodeAt(0), ox + x * s, Math.round(oy + (y + off[y]!) * s), s);
    }
  g.globalAlpha = 1;

  if (o.piece && o.ghost && o.ghost.y !== o.piece.y) {
    const cells = cellsOf(o.ghost.kind, o.ghost.rot);
    const has = (x: number, y: number) => cells.some(([a, b]) => a === x && b === y);
    const gx = ox + o.ghost.x * s;
    const gy = oy + o.ghost.y * s;
    g.fillStyle = PANE[o.ghost.kind];
    g.globalAlpha = 0.26;
    for (const [x, y] of cells) g.fillRect(gx + x * s, gy + y * s, s, s);
    g.globalAlpha = 0.95;
    g.strokeStyle = PANE[o.ghost.kind];
    g.lineWidth = Math.max(1.5, s * 0.08);
    g.beginPath();
    for (const [x, y] of cells) {
      const [l, r, u, d] = [gx + x * s, gx + (x + 1) * s, gy + y * s, gy + (y + 1) * s];
      const edge = (x1: number, y1: number, x2: number, y2: number) => {
        g.moveTo(x1, y1);
        g.lineTo(x2, y2);
      };
      if (!has(x, y - 1)) edge(l, u, r, u);
      if (!has(x, y + 1)) edge(l, d, r, d);
      if (!has(x - 1, y)) edge(l, u, l, d);
      if (!has(x + 1, y)) edge(r, u, r, d);
    }
    g.stroke();
    g.globalAlpha = 1;
  }
  if (o.piece)
    cellsOf(o.piece.kind, o.piece.rot).forEach(([x, y], i) =>
      pane(g, o.piece!.kind, i, ox + (o.piece!.x + x) * s, oy + (o.piece!.y + y) * s, s),
    );

  for (const f of o.fx ?? []) paintFx(g, f, t - f.at, ox, oy, s, Boolean(o.still));
}

function paintFx(
  g: CanvasRenderingContext2D,
  f: Fx,
  age: number,
  ox: number,
  oy: number,
  s: number,
  still: boolean,
) {
  if (f.t === 'drop' && !still) {
    // A shaft of its own light, from where the piece was let go to where it landed.
    const a = 1 - age / 200;
    if (a <= 0) return;
    g.globalAlpha = a * 0.34;
    g.fillStyle = PANE[f.piece.kind];
    const tops = new Map<number, number>();
    for (const [x, y] of cellsOf(f.piece.kind, f.piece.rot))
      tops.set(x, Math.min(tops.get(x) ?? 9, y));
    for (const [x, y] of tops)
      g.fillRect(ox + (f.piece.x + x) * s, oy + (f.from + y) * s, s, (f.piece.y - f.from) * s);
  } else if (f.t === 'lock') {
    const a = 1 - age / 130;
    if (a <= 0) return;
    g.globalAlpha = a * 0.5;
    g.fillStyle = '#fff';
    for (const [x, y] of cellsOf(f.piece.kind, f.piece.rot))
      g.fillRect(ox + (f.piece.x + x) * s, oy + (f.piece.y + y) * s, s, s);
  } else if (f.t === 'clear') {
    const flash = 1 - age / (HOLD_MS + 70);
    if (flash > 0) {
      g.globalAlpha = Math.min(1, flash * 1.3);
      g.fillStyle = '#fffbe8';
      const h = s * (still ? 1 : 0.35 + 0.65 * flash);
      for (const y of f.rows) g.fillRect(ox, oy + y * s + (s - h) / 2, W * s, h);
    }
    if (still) return;
    // The panes break and fall out of the window, each shard in its own colour.
    const life = (age - 30) / SHARD_MS;
    if (life > 0 && life < 1) {
      const sec = (age - 30) / 1000;
      g.globalAlpha = life > 0.6 ? (1 - life) / 0.4 : 1;
      for (const y of f.rows)
        for (let x = 0; x < W; x++) {
          const kind = f.before[y * W + x] as Kind | 'G';
          const color = PANE[kind];
          if (!color) continue;
          for (let i = 0; i < 2; i++) {
            const r = ((x * 73 + y * 151 + i * 97) % 100) / 100;
            const q = ((x * 41 + y * 67 + i * 29) % 100) / 100;
            const vx = ((x - 4.5) * 0.7 + (r - 0.5) * 5) * (f.big ? 1.7 : 1);
            const vy = -(2.5 + q * 5) * (f.big ? 1.5 : 1);
            const px = ox + (x + 0.5 + vx * sec) * s;
            const py = oy + (y + 0.5 + vy * sec + 17 * sec * sec) * s;
            const turn = r * 6 + sec * (q * 14 - 7);
            const size = s * (0.2 + q * 0.24);
            g.fillStyle = color;
            g.beginPath();
            for (let k = 0; k < 3; k++) {
              const a = turn + k * 2.1 + (k === 1 ? r : 0);
              g.lineTo(px + Math.cos(a) * size, py + Math.sin(a) * size);
            }
            g.fill();
          }
        }
    }
  }
  g.globalAlpha = 1;
}
