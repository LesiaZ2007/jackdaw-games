import {
  chomperPath,
  ghostFace,
  ghostPath,
  isDoorAt,
  isWallAt,
  roundPellets,
  wallSegments,
  type LookStyle,
} from './look';
import type { MazeLayout } from '../../sim/layouts';

/** Reads the site's light/dark theme in the browser; defaults to light in Node/tests. */
export function isDarkTheme(): boolean {
  if (typeof document === 'undefined') return false;
  const set = document.documentElement?.dataset?.theme;
  if (set === 'dark') return true;
  if (set === 'light') return false;
  return typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches;
}

const LIGHT = {
  bg: '#e1e6d8',
  ink: '#254737',
  wallFill: '#355a45',
  wallLit: '#547d64',
  wallShade: '#1f3b2c',
  wallLeaf: '#497258',
  wallStroke: '#1d3729',
  parterreLine: '#72947b',
  flashFill: '#d9c898',
  flashStroke: '#873b2c',
  door: '#873b2c',
  pellet: '#3d5142',
  go: '#254737',
  gold: '#873b2c',
  players: ['#873b2c', '#2b5683', '#30634a', '#9e7328', '#6a4472', '#a8582b', '#3e464c', '#2c6f6b'],
  ghosts: ['#7a5438', '#5e4266', '#3a4448', '#2e5d5c'],
  jinx: '#3a4448',
  power: {
    hunt: '#2b5683',
    dash: '#9e7328',
    phase: '#254737',
    magnet: '#6a4472',
    jinx: '#3a4448',
    freeze: '#3d7496',
    steal: '#873b2c',
    fog: '#5e6b62',
  },
  fright: (flash: boolean) => (flash ? '#c6c9bc' : '#738ca6'),
};

const DARK = {
  bg: '#2b4239',
  ink: '#d3e1ba',
  wallFill: '#1a2f26',
  wallLit: '#355748',
  wallShade: '#0e1d17',
  wallLeaf: '#2b4a3c',
  wallStroke: '#789b80',
  parterreLine: '#517561',
  flashFill: '#614d32',
  flashStroke: '#f1a085',
  door: '#f1a085',
  pellet: '#d3e1ba',
  go: '#d3e1ba',
  gold: '#f1a085',
  players: ['#f1a085', '#91bce6', '#96cca7', '#e6c57a', '#cba6d6', '#e6a374', '#c8d2d6', '#8ed4cc'],
  ghosts: ['#d2a37e', '#bfa1cd', '#bac7cd', '#8cc4c1'],
  jinx: '#b6c2c7',
  power: {
    hunt: '#8cb8e4',
    dash: '#e6c57a',
    phase: '#96cca7',
    magnet: '#cba6d6',
    jinx: '#b6c2c7',
    freeze: '#8ecbe3',
    steal: '#f1a085',
    fog: '#b2c2b6',
  },
  fright: (flash: boolean) => (flash ? '#d5dccb' : '#7e9ab5'),
};

const pal = () => (isDarkTheme() ? DARK : LIGHT);

/** Deterministic integer hash for sparse clipped-leaf stipple inside hedges. */
const hash = (r: number, c: number, k: number) =>
  (((r * 374761393 + c * 668265263 + k * 2147483647) ^ (r * 1274126177)) >>> 0) % 1000;

/**
 * Paints trimmed boxwood hedges along the maze walls: lit top/left bevel, darker bottom/right
 * side, sparse clipped-leaf stipple, and a quiet round topiary or parterre scroll inside large
 * blocks. Cached inside wallCache by core.ts. Paths stay completely clean.
 */
function hedgeWalls(ctx: CanvasRenderingContext2D, m: MazeLayout, T: number, flash: boolean): void {
  const p = pal();
  const baseFill = flash ? p.flashFill : p.wallFill;
  const strokeCol = flash ? p.flashStroke : p.wallStroke;
  const bevel = Math.max(1.5, T * 0.14);

  // 1. Base hedge mass
  ctx.fillStyle = baseFill;
  for (let r = 0; r < m.h; r++) {
    for (let c = 0; c < m.w; c++) {
      if (m.rows[r]![c] !== '#') continue;
      const l = isWallAt(m, c - 1, r) ? 0 : 0.3;
      const rr = isWallAt(m, c + 1, r) ? 0 : 0.3;
      const t = isWallAt(m, c, r - 1) ? 0 : 0.3;
      const b = isWallAt(m, c, r + 1) ? 0 : 0.3;
      ctx.fillRect((c + l) * T, (r + t) * T, (1 - l - rr) * T + 0.5, (1 - t - b) * T + 0.5);
    }
  }

  // 2. Clean inside corners back to the path field color
  ctx.fillStyle = p.bg;
  for (let r = 0; r < m.h; r++) {
    for (let c = 0; c < m.w; c++) {
      if (m.rows[r]![c] !== '#') continue;
      for (const [dx, dy] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ] as const) {
        if (
          isWallAt(m, c + dx, r) &&
          isWallAt(m, c, r + dy) &&
          !isWallAt(m, c + dx, r + dy) &&
          !isDoorAt(m, c + dx, r + dy)
        ) {
          ctx.fillRect(
            (c + (dx < 0 ? 0 : 0.7)) * T,
            (r + (dy < 0 ? 0 : 0.7)) * T,
            0.3 * T + 0.5,
            0.3 * T + 0.5,
          );
        }
      }
    }
  }

  // 3. Lit top/left bevel and darker bottom/right shade for sculpted hedge depth
  if (!flash) {
    for (let r = 0; r < m.h; r++) {
      for (let c = 0; c < m.w; c++) {
        if (m.rows[r]![c] !== '#') continue;
        const l = isWallAt(m, c - 1, r) ? 0 : 0.3;
        const rr = isWallAt(m, c + 1, r) ? 0 : 0.3;
        const t = isWallAt(m, c, r - 1) ? 0 : 0.3;
        const b = isWallAt(m, c, r + 1) ? 0 : 0.3;
        const x0 = (c + l) * T;
        const y0 = (r + t) * T;
        const w = (1 - l - rr) * T;
        const h = (1 - t - b) * T;

        ctx.fillStyle = p.wallLit;
        if (!isWallAt(m, c, r - 1)) ctx.fillRect(x0, y0, w, bevel);
        if (!isWallAt(m, c - 1, r)) ctx.fillRect(x0, y0, bevel * 0.8, h);

        ctx.fillStyle = p.wallShade;
        if (!isWallAt(m, c, r + 1)) ctx.fillRect(x0, y0 + h - bevel, w, bevel);
        if (!isWallAt(m, c + 1, r)) ctx.fillRect(x0 + w - bevel * 0.8, y0, bevel * 0.8, h);
      }
    }

    // 4. Sparse clipped-leaf stipple inside hedges
    if (T >= 8) {
      ctx.fillStyle = p.wallLeaf;
      const lr = Math.max(0.8, T * 0.085);
      for (let r = 0; r < m.h; r++) {
        for (let c = 0; c < m.w; c++) {
          if (m.rows[r]![c] !== '#') continue;
          const l = isWallAt(m, c - 1, r) ? 0.08 : 0.38;
          const rr = isWallAt(m, c + 1, r) ? 0.08 : 0.38;
          const t = isWallAt(m, c, r - 1) ? 0.08 : 0.38;
          const b = isWallAt(m, c, r + 1) ? 0.08 : 0.38;
          for (let k = 0; k < 2; k++) {
            const h1 = hash(r, c, k * 2 + 1) / 1000;
            const h2 = hash(r, c, k * 2 + 2) / 1000;
            if (h1 > 0.72) continue;
            const px = (c + l + (1 - l - rr) * (h1 / 0.72)) * T;
            const py = (r + t + (1 - t - b) * h2) * T;
            ctx.beginPath();
            ctx.arc(px, py, lr, 0, 7);
            ctx.fill();
          }
        }
      }
    }

    // 5. Simple clipped topiary or parterre diamond scroll inside large interior blocks
    const drawnBlock = new Set<string>();
    for (let r = 1; r < m.h - 2; r++) {
      for (let c = 1; c < m.w - 2; c++) {
        if (m.rows[r]![c] !== '#') continue;
        // Center of a solid 3×2 or 2×3 wall region (not touching edges/doors)
        const solid3 =
          isWallAt(m, c - 1, r) &&
          isWallAt(m, c + 1, r) &&
          isWallAt(m, c, r - 1) &&
          isWallAt(m, c, r + 1) &&
          isWallAt(m, c - 1, r - 1) &&
          isWallAt(m, c + 1, r - 1) &&
          isWallAt(m, c - 1, r + 1) &&
          isWallAt(m, c + 1, r + 1);
        if (!solid3) continue;
        // Avoid clustering motifs right next to each other
        if (
          drawnBlock.has(`${r - 1},${c}`) ||
          drawnBlock.has(`${r},${c - 1}`) ||
          drawnBlock.has(`${r - 1},${c - 1}`)
        ) {
          continue;
        }
        drawnBlock.add(`${r},${c}`);
        const cx = (c + 0.5) * T;
        const cy = (r + 0.5) * T;
        if ((r + c) % 2 === 0) {
          // Quiet round clipped topiary
          ctx.fillStyle = p.wallShade;
          ctx.beginPath();
          ctx.arc(cx + T * 0.04, cy + T * 0.06, T * 0.52, 0, 7);
          ctx.fill();
          ctx.fillStyle = p.wallLit;
          ctx.beginPath();
          ctx.arc(cx, cy, T * 0.46, 0, 7);
          ctx.fill();
          ctx.strokeStyle = p.parterreLine;
          ctx.lineWidth = Math.max(1, T * 0.06);
          ctx.beginPath();
          ctx.arc(cx, cy, T * 0.3, 0, 7);
          ctx.stroke();
        } else {
          // Simple parterre scroll diamond
          ctx.strokeStyle = p.parterreLine;
          ctx.lineWidth = Math.max(1, T * 0.07);
          const rad = T * 0.46;
          ctx.beginPath();
          ctx.moveTo(cx, cy - rad);
          ctx.lineTo(cx + rad, cy);
          ctx.lineTo(cx, cy + rad);
          ctx.lineTo(cx - rad, cy);
          ctx.closePath();
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(cx, cy, T * 0.14, 0, 7);
          ctx.fillStyle = p.parterreLine;
          ctx.fill();
        }
      }
    }
  }

  // 6. Crisp outer hedge ink outline
  ctx.strokeStyle = strokeCol;
  ctx.lineWidth = Math.max(1.4, T * 0.1);
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const [a, b, c, d] of wallSegments(m)) {
    ctx.moveTo(a * T, b * T);
    ctx.lineTo(c * T, d * T);
  }
  ctx.stroke();

  // 7. Terracotta garden gate (ghost house door)
  ctx.strokeStyle = p.door;
  ctx.lineWidth = T * 0.22;
  ctx.beginPath();
  for (let r = 0; r < m.h; r++) {
    for (let c = 0; c < m.w; c++) {
      if (m.rows[r]![c] === '-') {
        ctx.moveTo(c * T - 2, (r + 0.5) * T);
        ctx.lineTo((c + 1) * T + 2, (r + 0.5) * T);
      }
    }
  }
  ctx.stroke();
}

/**
 * Printed (default look): a French formal garden plan with sculpted boxwood hedges, round gravel
 * counters on clean paths, and diamond-cut power pickups. Follows light and dark mode.
 */
export const printed: LookStyle = {
  id: 'Printed',
  get bg() {
    return pal().bg;
  },
  get ink() {
    return pal().ink;
  },
  get textStroke() {
    return pal().bg;
  },
  get go() {
    return pal().go;
  },
  get gold() {
    return pal().gold;
  },
  get countColor() {
    return pal().ink;
  },
  get players() {
    return pal().players;
  },
  get ghosts() {
    return pal().ghosts;
  },
  get jinx() {
    return pal().jinx;
  },
  get power() {
    return pal().power;
  },
  glow: false,
  frightColor: (flash) => pal().fright(flash),
  walls: hedgeWalls,
  pellets: (ctx, pts, T) => roundPellets(ctx, pts, T, pal().pellet, false),
  powerSpot(ctx, x, y, T, color, pulse) {
    // Diamond-cut pickup, crisp above the gravel path with no glow.
    const cx = (x + 0.5) * T;
    const cy = (y + 0.5) * T;
    const r = T * 0.42 * pulse;
    const p = pal();
    ctx.shadowBlur = 0;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r, cy);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx - r, cy);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = isDarkTheme() ? '#182a24' : p.ink;
    ctx.lineWidth = Math.max(1.2, T * 0.09);
    ctx.stroke();
    const ir = r * 0.36;
    ctx.fillStyle = isDarkTheme() ? '#f1f4ea' : '#f4f6ef';
    ctx.beginPath();
    ctx.moveTo(cx, cy - ir);
    ctx.lineTo(cx + ir, cy);
    ctx.lineTo(cx, cy + ir);
    ctx.lineTo(cx - ir, cy);
    ctx.closePath();
    ctx.fill();
  },
  chomper(ctx, T, R, m, color, eye) {
    const p = pal();
    const outline = isDarkTheme() ? '#182a24' : p.ink;
    chomperPath(ctx, R, m);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = Math.max(1.5, T * 0.12);
    ctx.strokeStyle = outline;
    ctx.lineJoin = 'round';
    ctx.stroke();
    if (!eye) return;
    ctx.fillStyle = isDarkTheme() ? '#f1f4ea' : p.bg;
    ctx.beginPath();
    ctx.arc(-T * 0.06, -R * 0.5, T * 0.15, 0, 7);
    ctx.fill();
    ctx.fillStyle = outline;
    ctx.beginPath();
    ctx.arc(-T * 0.04, -R * 0.5, T * 0.08, 0, 7);
    ctx.fill();
  },
  ghost(ctx, T, g) {
    const outline = isDarkTheme() ? '#182a24' : pal().ink;
    ctx.save();
    ctx.scale(T / 9.5, T / 9.5);
    if (!g.eyes) {
      ghostPath(ctx, Math.sin(g.t * 14 + g.bob) * 0.7);
      ctx.fillStyle = g.color;
      ctx.fill();
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = outline;
      ctx.lineJoin = 'round';
      ctx.stroke();
      if (g.jinx) {
        ctx.globalAlpha = 0.5 + 0.5 * Math.sin(g.t * 12);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(0, -1, 8.5, 0, 7);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }
    ghostFace(ctx, g, outline, '#2b5683', outline);
    ctx.restore();
  },
  overlay() {},
};
