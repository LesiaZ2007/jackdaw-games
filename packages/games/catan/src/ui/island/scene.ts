import type { Layout } from '../../geometry';
import type { Board, HarbourKind } from '../../types';
import { coastOf, pushed, rough, type Spot2 } from './coast';
import { LAND, TILE, project, ring, viewOf, type Point, type View } from './project';

/** Everything on the island worked out once per board and view: where each corner, road and tile
 * is on screen, the coast's outlines, the harbors and the box it all fits. */

export interface Harbour {
  edge: string;
  kind: HarbourKind;
  /** The plaque's middle. */
  at: Point;
  /** Its two piers, from the coast out to the plaque. */
  piers: { deck: string; side: string; posts: { x: number; y: number; k: number }[] }[];
  /** Behind the island, so the land is drawn over it. */
  behind: boolean;
}

export interface Shore {
  outline: string;
  deep: string;
  shallow: string;
  sandSide: string;
  sand: string;
  cliff: string;
  /** The sides that face right, in shade. */
  shade: string;
  hatch: string;
  edges: string;
  top: string;
}

export interface Scene {
  L: Layout;
  v: View;
  land: (tile: number) => boolean;
  /** [x, y, width, height] of the island, harbors and all. */
  box: [number, number, number, number];
  tile: (i: number, dx?: number, dz?: number, h?: number) => Point;
  /** A tile's outline at `k` of its size, h above the sea. */
  hex: (i: number, k: number, h?: number) => Point[];
  /** Where a corner is, or where a piece standing on it has its foot (a little nearer). */
  corner: (id: string, dz?: number) => Point;
  /** The middle of an edge. */
  mid: (id: string) => Point;
  /** Where a ship on this edge floats: out from the coast, on the water. */
  berth: (id: string) => Point;
  shores: Shore[];
  harbours: Harbour[];
}

/** How far out a harbor's plaque lies. Those behind the island lie further, clear of the castles. */
const PLAQUE = 0.86;
const PLAQUE_BEHIND = 1.24;
/** How far to the side of a plaque a ship lies. */
const BESIDE = 0.52;

export function sceneOf(L: Layout, board: Board, wide: boolean): Scene {
  const v = viewOf(L.bounds, wide);
  const land = (i: number) => board.tiles[i]!.terrain !== 'sea';
  const dry = new Set(L.tiles.flatMap((t, i) => (land(i) ? t.corners : [])));
  const h = (id: string) => (dry.has(id) ? TILE : 0.04);

  const tile: Scene['tile'] = (i, dx = 0, dz = 0, up = TILE) => {
    const t = L.tiles[i]!;
    return project(v, t.x + dx, t.y + dz, land(i) ? up : 0.04);
  };
  const hex: Scene['hex'] = (i, k, up = TILE) => {
    const t = L.tiles[i]!;
    return t.corners.map((c) => {
      const p = L.corners[c]!;
      return project(v, t.x + (p.x - t.x) * k, t.y + (p.y - t.y) * k, land(i) ? up : 0.04);
    });
  };
  const corner: Scene['corner'] = (id, dz = 0) => {
    const c = L.corners[id]!;
    return project(v, c.x, c.y + dz, h(id));
  };
  const middle = (id: string) => {
    const e = L.edges[id]!;
    const a = L.corners[e.a]!;
    const b = L.corners[e.b]!;
    return { x: (a.x + b.x) / 2, z: (a.y + b.y) / 2 };
  };
  const mid: Scene['mid'] = (id) => {
    const m = middle(id);
    return project(v, m.x, m.z, Math.min(h(L.edges[id]!.a), h(L.edges[id]!.b)));
  };
  /** Out from the coast, or in the middle of the edge on the open sea. */
  const afloat = (id: string) => {
    const m = middle(id);
    const shore = L.edges[id]!.tiles.find(land);
    if (shore === undefined) return project(v, m.x, m.z, 0);
    const t = L.tiles[shore]!;
    const l = Math.hypot(m.x - t.x, m.z - t.y) || 1;
    const nx = (m.x - t.x) / l;
    const nz = (m.z - t.y) / l;
    // A ship behind the island stands further out, or the cliffs would hide where it is.
    const out = 0.24 + Math.max(0, -nz) * 0.34;
    return project(v, m.x + nx * out, m.z + nz * out, 0);
  };
  const berth: Scene['berth'] = (id) => {
    const p = afloat(id);
    // It keeps to one side of the plaque of the harbor next door.
    for (const q of harbours) {
      const off = p.x - q.at.x;
      const clear = BESIDE * q.at.k;
      if (q.edge !== id && Math.abs(off) < clear && Math.abs(p.y - q.at.y) < clear)
        p.x = q.at.x + (off < 0 ? -clear : clear);
    }
    return p;
  };

  const at = (pts: Spot2[], up: number) => pts.map((p) => project(v, p.x, p.z, up));
  const shores = coastOf(L, land).map((loop, n): Shore => {
    const seed = n * 97 + 5;
    const beach = rough(pushed(loop, 0.24), 4, 0.035, seed + 1);
    const cliff = rough(pushed(loop, 0.09), 5, 0.024, seed + 2);
    const wall = sides(v, cliff, 0.13, LAND);
    // A lake runs the other way round; pushed too far, its shore would cross itself.
    const lake = loop.reduce((n, p, i) => {
      const q = loop[(i + 1) % loop.length]!;
      return n + p.x * q.z - q.x * p.z;
    }, 0);
    const far = (d: number) => (lake < 0 ? Math.min(d, 0.5) : d);
    return {
      outline: ring(at(rough(pushed(loop, far(0.95)), 3, 0.07, seed + 3), 0)),
      deep: ring(at(rough(pushed(loop, far(0.8)), 3, 0.09, seed + 4), 0)),
      shallow: ring(at(rough(pushed(loop, 0.46), 4, 0.055, seed + 5), 0)),
      sandSide: sides(v, beach, 0, 0.13).wall,
      sand: ring(at(beach, 0.13)),
      cliff: wall.wall,
      shade: wall.shade,
      hatch: wall.hatch,
      edges: wall.edges,
      top: ring(at(cliff, LAND)),
    };
  });

  const harbours = board.harbours.map((q): Harbour => {
    const e = L.edges[q.edge]!;
    const m = middle(q.edge);
    const t = L.tiles[e.tiles.find(land) ?? e.tiles[0]!]!;
    const l = Math.hypot(m.x - t.x, m.z - t.y) || 1;
    const d = { x: (m.x - t.x) / l, z: (m.z - t.y) / l };
    // Unless another island is close in front of it there.
    const far = { x: m.x + d.x * PLAQUE_BEHIND, z: m.z + d.z * PLAQUE_BEHIND };
    const clear = L.tiles.every((o, i) => !land(i) || Math.hypot(o.x - far.x, o.y - far.z) > 1.5);
    const out = d.z < -0.1 && clear ? PLAQUE_BEHIND : PLAQUE;
    const s = { x: m.x + d.x * out, z: m.z + d.z * out };
    return {
      edge: q.edge,
      kind: q.kind,
      at: project(v, s.x, s.z, 0.3),
      behind: d.z < 0,
      piers: [e.a, e.b].map((id) => {
        const c = L.corners[id]!;
        const u = { x: c.x + d.x * 0.1, z: c.y + d.z * 0.1 };
        const w = { x: u.x + (s.x - u.x) * 0.74, z: u.z + (s.z - u.z) * 0.74 };
        const n = Math.hypot(w.x - u.x, w.z - u.z) || 1;
        const o = { x: (-(w.z - u.z) / n) * 0.065, z: ((w.x - u.x) / n) * 0.065 };
        const quad = (up: number) => [
          project(v, u.x + o.x, u.z + o.z, up + 0.12),
          project(v, w.x + o.x, w.z + o.z, up),
          project(v, w.x - o.x, w.z - o.z, up),
          project(v, u.x - o.x, u.z - o.z, up + 0.12),
        ];
        return {
          deck: ring(quad(0.29)),
          side: ring(quad(0.24)),
          posts: [0.4, 0.92].map((f) => project(v, u.x + (w.x - u.x) * f, u.z + (w.z - u.z) * f)),
        };
      }),
    };
  });

  // The box: the beach, the plaques, the open sea of a sea map, and head room for a piece on
  // every corner.
  const xs: number[] = [];
  const ys: number[] = [];
  const add = (p: { x: number; y: number }, r = 0) => {
    xs.push(p.x - r, p.x + r);
    ys.push(p.y - r, p.y + r);
  };
  for (const loop of coastOf(L, land)) at(pushed(loop, 0.27), 0).forEach((p) => add(p));
  harbours.forEach((q) => add(q.at, v.disc * 1.12 * q.at.k));
  L.tiles.forEach((_, i) => {
    if (!land(i)) hex(i, 1).forEach((p) => add(p));
  });
  dry.forEach((id) => {
    const p = corner(id, 0.16);
    add({ x: p.x, y: p.y - 0.42 * v.piece * p.k });
  });
  const pad = 0.06;
  const x0 = Math.min(...xs) - pad;
  const y0 = Math.min(...ys) - pad;
  return {
    L,
    v,
    land,
    box: [x0, y0, Math.max(...xs) + pad - x0, Math.max(...ys) + pad - y0],
    tile,
    hex,
    corner,
    mid,
    berth,
    shores,
    harbours,
  };
}

/** The upright sides under an outline, those facing us: one path for the rock, one for the sides
 * in shade, one for the engraver's strokes down them, one for the corners. */
function sides(v: View, loop: Spot2[], low: number, high: number) {
  let wall = '';
  let shade = '';
  let hatch = '';
  let edges = '';
  loop.forEach((p, i) => {
    const q = loop[(i + 1) % loop.length]!;
    const a = project(v, p.x, p.z, high);
    const b = project(v, q.x, q.z, high);
    const c = project(v, q.x, q.z, low);
    const d = project(v, p.x, p.z, low);
    // Clockwise loops: the sides that face us run right to left.
    if (b.x >= a.x) return;
    const quad = ring([a, b, c, d]);
    wall += quad;
    const lean = Math.atan2(q.z - p.z, p.x - q.x);
    if (lean > 0.25) shade += quad;
    if (i % 5 === 0)
      edges += `M${a.x.toFixed(3)} ${a.y.toFixed(3)}L${d.x.toFixed(3)} ${d.y.toFixed(3)}`;
    // Three or four strokes a side, from the top edge or up from the foot.
    for (let n = 0; n < 4; n++) {
      const f = (n + 0.35 + ((i * 7 + n * 5) % 10) / 22) / 4;
      const x = a.x + (b.x - a.x) * f;
      const t = a.y + (b.y - a.y) * f;
      const g = d.y + (c.y - d.y) * f;
      const long = 0.3 + ((i * 13 + n * 29) % 17) / 26;
      const [y0, y1] = (i + n) % 3 ? [t, t + (g - t) * long] : [g - (g - t) * long, g];
      hatch += `M${x.toFixed(3)} ${y0.toFixed(3)}l${(((i + n) % 3) * 0.008 - 0.008).toFixed(3)} ${(y1 - y0).toFixed(3)}`;
    }
  });
  return { wall, shade, hatch, edges };
}
