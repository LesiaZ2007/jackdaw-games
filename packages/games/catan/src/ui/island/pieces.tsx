import type { CSSProperties, ReactNode } from 'react';
import type { Buildings, Roads } from '../../build';
import type { Knight, Track } from '../../ck';
import type { Board } from '../../types';
import {
  CASTLE,
  COG,
  HOUSE,
  PIRATE,
  Piece,
  STALL,
  WALLED,
  knight,
  metropolis,
  type Part,
} from './art';
import { Plaque, Sprite } from './land';
import { TILE, project, ring, type Point } from './project';
import type { Scene } from './scene';
import { crop } from './scenery';

/** Everything standing on the island. Roads lie flat and come first; the rest are drawn from the
 * back of the board to the front, always over the scenery. */

/** A seat's color for the pieces inside. White has slate walls, or it would vanish on the cream. */
export const Coloured = ({
  colour,
  className,
  children,
}: {
  colour: string;
  className?: string;
  children: ReactNode;
}) => (
  <g
    className={['isl-seat', colour.includes('white') && 'isl-seat--white', className]
      .filter(Boolean)
      .join(' ')}
    style={{ '--c': colour } as CSSProperties}
  >
    {children}
  </g>
);

const place = (p: Point, k = 1) =>
  `translate(${p.x.toFixed(3)} ${p.y.toFixed(3)}) scale(${((p.k * k) / 100).toFixed(5)})`;

export function Stand({
  scene,
  at,
  parts,
  k = 1,
  wide = 26,
  className,
}: {
  scene: Scene;
  at: Point;
  parts: readonly Part[];
  k?: number;
  /** Half the width of its shadow. */
  wide?: number;
  className?: string;
}) {
  return (
    <g transform={place(at, scene.v.piece * k)}>
      <ellipse cx="7" cy="-1" rx={wide * 1.12} ry="7" className="isl-shade" />
      <Piece parts={parts} className={className} />
    </g>
  );
}

/* ---------- Roads ---------- */

const HALF = 0.35;
/** A stretch of paving on an edge, from u0 to u1 along it (0 to 1). */
function paving(scene: Scene, id: string, turned: boolean, u0: number, u1: number) {
  const e = scene.L.edges[id]!;
  const [a, b] = turned ? [e.b, e.a] : [e.a, e.b];
  const p = scene.L.corners[a]!;
  const q = scene.L.corners[b]!;
  const m = { x: (p.x + q.x) / 2, z: (p.y + q.y) / 2 };
  const d = { x: q.x - p.x, z: q.y - p.y };
  const w = scene.v.wide ? 0.14 : 0.16;
  const on = (u: number, v: number, h = TILE + 0.02) => {
    const s = (u * 2 - 1) * HALF;
    return project(scene.v, m.x + d.x * s - d.z * v * w, m.z + d.z * s + d.x * v * w, h);
  };
  const quad = (v0: number, v1: number, h?: number) =>
    ring([on(u0, v0, h), on(u1, v0, h), on(u1, v1, h), on(u0, v1, h)]);
  const line = (x: Point, y: Point) =>
    `M${x.x.toFixed(3)} ${x.y.toFixed(3)}L${y.x.toFixed(3)} ${y.y.toFixed(3)}`;
  let joints = line(on(u0, -0.28), on(u1, -0.28)) + line(on(u0, 0.28), on(u1, 0.28));
  [-0.84, -0.28, 0.28].forEach((v, row) => {
    for (let n = row % 2 ? 0.5 : 1; n < 5; n++) {
      const u = n / 5;
      if (u > u0 && u <= u1) joints += line(on(u, v), on(u, v + 0.56));
    }
  });
  return {
    base: quad(-1, 1, TILE - 0.03),
    face: quad(-1, 1),
    lips: quad(-1, -0.84) + quad(0.84, 1),
    joints,
  };
}

const COURSES = [0, 1, 2, 3, 4] as const;

export function Road({
  scene,
  id,
  colour,
  fresh,
  ghost,
}: {
  scene: Scene;
  id: string;
  colour: string;
  /** Just built: laid a stretch at a time from this end. */
  fresh?: 'a' | 'b';
  ghost?: boolean;
}) {
  const parts = fresh
    ? COURSES.map((n) => paving(scene, id, fresh === 'b', n / 5, (n + 1) / 5))
    : [paving(scene, id, false, 0, 1)];
  const course = (n: number) =>
    fresh ? { className: 'isl-course', style: { '--n': n } as CSSProperties } : {};
  return (
    <Coloured colour={colour} className={ghost ? 'isl-road isl-ghost' : 'isl-road'}>
      {parts.map((p, n) => (
        <path
          key={`i${n}`}
          d={p.base + p.face}
          {...course(n)}
          className={fresh ? 'isl-road-ink isl-course' : 'isl-road-ink'}
        />
      ))}
      {parts.map((p, n) => (
        <g key={n} {...course(n)}>
          <path d={p.face} className="isl-c" />
          <path d={p.joints} className="isl-joints" />
          <path d={p.lips} className="isl-lip" />
        </g>
      ))}
    </Coloured>
  );
}

/** A road's whole face, for the shine that runs along a route. */
export const roadFace = (scene: Scene, id: string) => paving(scene, id, false, 0, 1).face;

/* ---------- The rest ---------- */

/** 1 right, -1 left, 0 the front corner. */
type Side = 1 | -1 | 0;

/**
 * Which side of its land the robber stands on: the one whose near corner is empty. With both taken
 * the front corner never is (buildings keep a corner apart), so it steps out in front of them.
 */
export function robberSide(scene: Scene, tile: number, taken: (corner: string) => boolean): Side {
  const c = scene.L.tiles[tile]!.corners;
  return !taken(c[2]!) ? 1 : !taken(c[4]!) ? -1 : 0;
}

export function robberAt(scene: Scene, tile: number, side: Side, numbered: boolean): Point {
  if (!side) return scene.tile(tile, numbered ? 0.42 : 0, 0.72);
  return numbered ? scene.tile(tile, 0.56 * side, 0.52) : scene.tile(tile, 0.3 * side, 0.4);
}

export function Robber({ scene, at }: { scene: Scene; at: Point }) {
  const [, , w, h] = crop('robber');
  const tall = 0.86 * scene.v.piece * scene.v.up * at.k;
  return (
    <>
      <ellipse
        cx={0.05 * at.k}
        cy={-0.01}
        rx={0.33 * at.k * scene.v.piece}
        ry={0.07 * at.k * scene.v.piece}
        className="isl-shade"
      />
      <Sprite cut="robber" w={(tall * w) / h} h={tall} />
    </>
  );
}

export interface Standing {
  buildings: Buildings;
  roads: Roads;
  ships: Roads;
  robber: number;
  pirate: number | null;
  knights: Record<string, Knight>;
  walls: readonly string[];
  metros: Partial<Record<Track, string>>;
  merchant: { tile: number; owner: string } | null;
}

/** What is being put up just now. */
export interface Fresh {
  roads: Record<string, 'a' | 'b'>;
  pieces: ReadonlySet<string>;
  robber: { from: number; to: number } | null;
  pirate: { from: number; to: number } | null;
}
export const NOTHING: Fresh = { roads: {}, pieces: new Set(), robber: null, pirate: null };

export const cityParts = (walled: boolean, metro?: Track): Part[] => [
  ...(metro ? [metropolis(metro)] : []),
  ...CASTLE,
  ...(walled ? [WALLED] : []),
];

export function Pieces({
  scene,
  board,
  on,
  colourOf,
  fresh,
  lifted,
  children,
}: {
  scene: Scene;
  board: Board;
  on: Standing;
  colourOf: (pid: string) => string;
  fresh: Fresh;
  /** How high a land stands above its usual height. */
  lifted: (tile: number) => number;
  /** Laid on the roads, under everything that stands. */
  children?: ReactNode;
}) {
  const metroAt = Object.fromEntries(
    Object.entries(on.metros).flatMap(([t, c]) => (c ? [[c, t as Track]] : [])),
  );
  const taken = (c: string) => !!on.buildings[c] || !!on.knights[c];
  const items: { y: number; node: ReactNode }[] = [];
  const isNew = (kind: string, id: string) =>
    fresh.pieces.has(`${kind}:${id}`) ? `is-new is-new--${kind}` : undefined;

  for (const [id, owner] of Object.entries(on.ships)) {
    const at = scene.berth(id);
    items.push({
      y: at.y,
      node: (
        <Coloured key={`s${id}`} colour={colourOf(owner)}>
          <Stand scene={scene} at={at} parts={COG} k={0.92} className={isNew('ship', id)} />
        </Coloured>
      ),
    });
  }
  for (const [id, b] of Object.entries(on.buildings)) {
    const at = scene.corner(id, b.city ? 0.24 : 0.16);
    items.push({
      y: at.y,
      node: (
        <Coloured key={`b${id}${b.city ? 'c' : 'h'}`} colour={colourOf(b.owner)}>
          {b.city && isNew('city', id) && (
            <g className="isl-old">
              <Stand scene={scene} at={scene.corner(id, 0.16)} parts={HOUSE} />
            </g>
          )}
          <Stand
            scene={scene}
            at={at}
            parts={b.city ? cityParts(on.walls.includes(id), metroAt[id]) : HOUSE}
            k={b.city ? 0.94 : 1}
            wide={b.city ? 34 : 27}
            className={isNew(b.city ? 'city' : 'house', id)}
          />
          <title>{b.city ? 'City' : 'Settlement'}</title>
        </Coloured>
      ),
    });
  }
  for (const [id, k] of Object.entries(on.knights)) {
    const at = scene.corner(id, 0.2);
    items.push({
      y: at.y,
      node: (
        <Coloured key={`k${id}`} colour={colourOf(k.owner)}>
          <Stand
            scene={scene}
            at={at}
            parts={knight(k)}
            k={0.88}
            wide={14}
            className={isNew('knight', id)}
          />
          <title>
            {`${['Basic', 'Strong', 'Mighty'][k.level - 1]} knight, ${k.active ? 'active' : 'inactive'}`}
          </title>
        </Coloured>
      ),
    });
  }
  const side = on.robber >= 0 ? robberSide(scene, on.robber, taken) : 1;
  const spot = (tile: number, s: Side) => robberAt(scene, tile, s, !!board.tiles[tile]!.number);
  if (on.robber >= 0) {
    const at = spot(on.robber, side);
    const from =
      fresh.robber?.to === on.robber
        ? spot(fresh.robber.from, robberSide(scene, fresh.robber.from, taken))
        : null;
    items.push({
      // While it hops it passes in front of everything.
      y: from ? Infinity : at.y,
      node: (
        <g key={`r${on.robber}`} transform={`translate(${at.x.toFixed(3)} ${at.y.toFixed(3)})`}>
          <g
            className={from ? 'isl-robber is-hopping' : 'isl-robber'}
            style={from ? travel(from, at) : undefined}
          >
            <g className="isl-robber__hop">
              <Robber scene={scene} at={at} />
            </g>
          </g>
          <title>The robber</title>
        </g>
      ),
    });
  }
  if (on.merchant) {
    const { tile, owner } = on.merchant;
    const s = on.robber === tile ? (side === -1 ? 1 : -1) : robberSide(scene, tile, taken) || 1;
    const at = scene.tile(tile, 0.56 * s, 0.5, TILE + lifted(tile));
    items.push({
      y: at.y,
      node: (
        <Coloured key="m" colour={colourOf(owner)}>
          <Stand scene={scene} at={at} parts={STALL} wide={18} />
          <title>The merchant</title>
        </Coloured>
      ),
    });
  }
  if (on.pirate !== null && on.pirate >= 0) {
    const at = scene.tile(on.pirate, 0, 0.12);
    const from = fresh.pirate?.to === on.pirate ? scene.tile(fresh.pirate.from, 0, 0.12) : null;
    items.push({
      y: at.y,
      node: (
        <g
          key={`p${on.pirate}`}
          className={from ? 'isl-pirate is-sailing' : 'isl-pirate'}
          style={from ? travel(from, at) : undefined}
        >
          <Stand scene={scene} at={at} parts={PIRATE} k={1.35} />
          <title>The pirate</title>
        </g>
      ),
    });
  }
  // A harbor's plaque lies over any ship berthed round it, or nobody could read the trade.
  const berths = Object.keys(on.ships).map(scene.berth);
  for (const h of scene.harbours) {
    const near = berths.filter((b) => Math.hypot(b.x - h.at.x, b.y - h.at.y) < 0.8 * h.at.k);
    if (near.length)
      items.push({
        y: Math.max(...near.map((b) => b.y)) + 0.001,
        node: <Plaque key={`h${h.edge}`} scene={scene} harbour={h} />,
      });
  }
  items.sort((a, b) => a.y - b.y);
  return (
    <>
      {Object.entries(on.roads).map(([id, owner]) => (
        <Road key={id} scene={scene} id={id} colour={colourOf(owner)} fresh={fresh.roads[id]} />
      ))}
      {children}
      {items.map((x) => x.node)}
    </>
  );
}

const travel = (from: Point, to: Point) =>
  ({
    '--fx': `${(from.x - to.x).toFixed(3)}px`,
    '--fy': `${(from.y - to.y).toFixed(3)}px`,
  }) as CSSProperties;
