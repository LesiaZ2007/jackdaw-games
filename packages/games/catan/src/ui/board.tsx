'use client';

import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
} from 'react';
import { usePrefersReducedMotion, useSimpleView } from '@jackdaw/ui';
import type { Buildings, Roads } from '../build';
import type { Knight, Track } from '../ck';
import { layout } from '../geometry';
import type { CatanTableView } from '../rules';
import type { Board } from '../types';
import { COG, HOUSE, knight as knightParts } from './island/art';
import { LIFT, Land, Tile, TileSides, tileName } from './island/land';
import { movesBetween, routeFrom, type OnBoard } from './island/moves';
import {
  Coloured,
  NOTHING,
  Pieces,
  Road,
  Stand,
  cityParts,
  roadFace,
  type Fresh,
} from './island/pieces';
import { LAND, TILE, WIDE, inside, ring, type Point } from './island/project';
import { sceneOf, type Scene } from './island/scene';
import { SeaLife } from './island/sea';
import { sound } from './island/sound';
import { seatColour } from './palette';
import './catan.css';
import './expansions.css';
import './island/island.css';

/**
 * The island, cut from the old sea chart and stood on a table: tilted lands with paper woods,
 * peaks and flocks on them, solid cliffs, and everyone's houses, castles and paved roads. It lies
 * in layers one on another, so a road being laid never makes the browser draw the land again.
 * When a move is being chosen only the legal spots are drawn, and a tap snaps to the nearest one.
 */

export type Spot = {
  kind: 'road' | 'settlement' | 'city' | 'ship' | 'knight' | 'wall';
  at: string;
};

/** Each track's metropolis banner color (the city gates on the event die). */
export const TRACK_COLOUR: Record<Track, string> = {
  science: 'var(--ctn-science)',
  trade: 'var(--ctn-trade)',
  politics: 'var(--ctn-politics)',
};

/** The Longest Road's last new holder, for the shine along it. */
export const crownOf = (t: Pick<CatanTableView, 'award'>) =>
  t.award?.kind === 'road' && t.award.to ? { seq: t.award.seq, to: t.award.to } : null;

export interface CatanBoardProps {
  board: Board;
  buildings: Buildings;
  roads: Roads;
  robber: number;
  seats: readonly string[];
  /** Corners that can be picked now (settlement or city spots). */
  corners?: readonly string[];
  /** Edges that can be picked now (road spots). */
  edges?: readonly string[];
  /** Tiles that can be picked now (where the robber may go). */
  tiles?: readonly number[];
  ghost?: Spot | null;
  /** The ghost's seat color. */
  ghostColour?: string;
  /** The last roll, with its count, once the dice have landed: paying lands rise. */
  roll?: { total: number; seq: number } | null;
  /** The Longest Road last changing hands: a shine runs along all of it. */
  crown?: { seq: number; to: string } | null;
  onCorner?: (id: string) => void;
  onEdge?: (id: string) => void;
  onTile?: (tile: number) => void;
  label: string;
  className?: string;
  /** Seafarers: ships by edge, and the pirate's sea tile. */
  ships?: Roads;
  pirate?: number | null;
  /** Cities & Knights: knights by corner, walled cities, metropolises and the merchant. */
  knights?: Record<string, Knight>;
  walls?: readonly string[];
  metros?: Partial<Record<Track, string>>;
  merchant?: { tile: number; owner: string } | null;
  /** A corner to ring as chosen (a knight about to move). */
  chosen?: string | null;
  /** An edge to ring as chosen (a ship about to sail). */
  chosenEdge?: string | null;
  /** Tiles picked so far (the robber's tile, the Inventor's tokens). */
  picked?: readonly number[];
  /** What tapping a land tile does, for its label ("Move the robber to", or a card's "Pick"). */
  tileVerb?: string;
}

// Constants, not fresh objects: what is on the board is compared from one render to the next.
const NONE: readonly never[] = [];
const NO_ROADS: Roads = {};
const NO_KNIGHTS: Record<string, Knight> = {};
const NO_METROS: Partial<Record<Track, string>> = {};

/** How close (in CSS px) a tap must land to an offered spot to pick it. */
const SNAP_PX = 28;
/** Long enough for the slowest building work; then the pieces are plain again. */
const WORK_MS = 5200;

/** A shine running outward along a route, by how far each road is from the start. */
interface Shine {
  far: Record<string, number>;
  crown: boolean;
  n: number;
}
interface Work {
  fresh: Fresh;
  shine: Shine | null;
  /** Counts up, so each new job restarts the clock and makes its own noise. */
  n: number;
  /** What this last change was, for the sounds. */
  last: 'road' | 'house' | 'city' | 'ship' | 'knight' | 'robber' | 'pirate' | 'shine' | null;
}
const IDLE: Work = { fresh: NOTHING, shine: null, n: 0, last: null };

export function CatanBoard({
  board: given,
  buildings,
  roads,
  robber,
  seats,
  corners = NONE,
  edges = NONE,
  tiles = NONE,
  ghost,
  ghostColour = 'var(--rule)',
  roll,
  crown = null,
  onCorner,
  onEdge,
  onTile,
  label,
  className,
  ships = NO_ROADS,
  pirate = null,
  knights = NO_KNIGHTS,
  walls = NONE,
  metros = NO_METROS,
  merchant = null,
  chosen = null,
  chosenEdge = null,
  picked = NONE,
  tileVerb = 'Move the robber to',
}: CatanBoardProps) {
  // Every poll brings the same board as a new object; the land is only drawn for a new one.
  const key = useMemo(() => JSON.stringify(given), [given]);
  const board = useMemo(() => JSON.parse(key) as Board, [key]);
  const root = useRef<HTMLDivElement>(null);
  const spots = useRef<SVGSVGElement>(null);
  const { w, h } = useSize(root);
  const wide = h > 0 && w / h > WIDE;
  const scene = useMemo(() => sceneOf(layout(board.map ?? board.size), board, wide), [board, wide]);
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const { L } = scene;
  const colourOf = (pid: string) => seatColour(pid, seats);

  const reduced = usePrefersReducedMotion();
  const simple = useSimpleView();
  const still = reduced || !!simple;
  const work = useWork({ buildings, roads, ships, knights, robber, pirate }, key, scene, crown);
  const { fresh, shine } = still ? IDLE : work;

  const paying =
    roll && roll.total !== 7
      ? board.tiles.flatMap((t, i) => (t.number === roll.total && i !== robber ? [i] : []))
      : [];
  // What was rolled before this screen opened is already up.
  const [opened] = useState(roll?.seq);
  const lifted = (i: number) => (paying.includes(i) ? LIFT : 0);

  const pick = (x: number, y: number, scale: number) => {
    let best: { d: number; go: () => void } | null = null;
    const offer = (p: Point, go: () => void) => {
      const d = Math.hypot(p.x - x, p.y - y) * scale;
      if (d <= SNAP_PX && (!best || d < best.d)) best = { d, go };
    };
    if (onCorner) for (const c of corners) offer(scene.corner(c), () => onCorner(c));
    if (onEdge) for (const e of edges) offer(scene.mid(e), () => onEdge(e));
    if (onTile && !best)
      for (const i of tiles)
        if (inside({ x, y }, scene.hex(i, 1, TILE + lifted(i))))
          best = { d: 0, go: () => onTile(i) };
    (best as { go: () => void } | null)?.go();
  };
  const onClick = (e: MouseEvent<HTMLDivElement>) => {
    const ctm = spots.current?.getScreenCTM();
    if (!ctm) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
    pick(p.x, p.y, ctm.a);
  };
  const press = (go: () => void) => (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      go();
    }
  };
  const cornerName = (c: string) => L.corners[c]!.tiles.map((i) => tileName(board, i)).join(', ');

  const layer = {
    viewBox: scene.box.map((v) => v.toFixed(3)).join(' '),
    preserveAspectRatio: 'xMidYMid meet',
  };
  const flat = scene.v.sin;
  const spot = (p: Point, r: number) => ({
    cx: p.x,
    cy: p.y,
    rx: r * p.k * (wide ? 1 : 1.1),
    ry: r * p.k * flat * (wide ? 1 : 1.1),
  });
  const choosing = corners.length + edges.length + tiles.length > 0;
  const stomped = fresh.robber?.to === robber ? robber : null;

  return (
    <div
      ref={root}
      className={['ctn-board', 'isl', className].filter(Boolean).join(' ')}
      role="group"
      aria-label={label}
      onClick={onClick}
    >
      <SeaLife scene={scene} w={w} h={h} />
      <svg {...layer} className="isl-layer isl-layer--land">
        <Land scene={scene} board={board} uid={uid} />
      </svg>
      {(paying.length > 0 || stomped !== null) && (
        <svg {...layer} className="isl-layer isl-layer--raised" aria-hidden="true">
          {paying.map((i) => {
            const up = TILE + LIFT;
            const drop = scene.tile(i).y - scene.tile(i, 0, 0, up).y;
            return (
              <g
                key={`${roll!.seq}-${i}`}
                className={roll!.seq === opened ? undefined : 'is-rising'}
              >
                <g className="isl-raised__sides">
                  <TileSides scene={scene} board={board} i={i} h={up} low={LAND} />
                </g>
                <g
                  className="isl-raised"
                  style={{ '--drop': `${drop.toFixed(3)}px` } as CSSProperties}
                >
                  <Tile scene={scene} board={board} i={i} uid={uid} h={up}>
                    <path d={ring(scene.hex(i, 0.93, up))} className="isl-raised__light" />
                  </Tile>
                </g>
              </g>
            );
          })}
          {stomped !== null && (
            <g key={`stomp${work.n}`} className="isl-stomped">
              <Tile scene={scene} board={board} i={stomped} uid={uid} />
            </g>
          )}
        </svg>
      )}
      <svg {...layer} className="isl-layer isl-layer--pieces">
        <Pieces
          scene={scene}
          board={board}
          on={{ buildings, roads, ships, robber, pirate, knights, walls, metros, merchant }}
          colourOf={colourOf}
          fresh={fresh}
          lifted={lifted}
        >
          {shine && (
            <g key={shine.n} className={shine.crown ? 'isl-shine isl-shine--crown' : 'isl-shine'}>
              {Object.entries(shine.far).map(([id, far]) =>
                roads[id] ? (
                  <path key={id} d={roadFace(scene, id)} style={{ '--n': far } as CSSProperties} />
                ) : null,
              )}
            </g>
          )}
        </Pieces>
      </svg>
      {fresh.pieces.size > 0 && (
        <svg {...layer} className="isl-layer" aria-hidden="true">
          {[...fresh.pieces].map((id) => {
            const [kind, c] = id.split(':') as [string, string];
            return (kind === 'house' || kind === 'city') && buildings[c] ? (
              <Dust key={id} at={scene.corner(c, 0.18)} city={kind === 'city'} k={scene.v.piece} />
            ) : null;
          })}
        </svg>
      )}

      {/* What can be picked now. */}
      <svg ref={spots} {...layer} className={choosing ? 'isl-layer isl-layer--spots' : 'isl-layer'}>
        {tiles.map((i) => (
          <path
            key={`r${i}`}
            d={ring(scene.hex(i, 0.86, TILE + lifted(i)))}
            className="ctn-spot ctn-spot--tile"
            role="button"
            tabIndex={0}
            aria-label={
              scene.land(i) ? `${tileVerb} ${tileName(board, i)}` : 'Move the pirate here'
            }
            onKeyDown={onTile && press(() => onTile(i))}
          />
        ))}
        {edges.map((e) =>
          ghost?.at === e ? null : (
            <ellipse
              key={`e${e}`}
              {...spot(scene.mid(e), 0.15)}
              className="ctn-spot"
              role="button"
              tabIndex={0}
              aria-label={`Road between ${cornerName(L.edges[e]!.a)} and ${cornerName(L.edges[e]!.b)}`}
              data-spot={e}
              onKeyDown={onEdge && press(() => onEdge(e))}
            />
          ),
        )}
        {corners.map((c) =>
          ghost?.at === c ? null : (
            <ellipse
              key={`c${c}`}
              {...spot(scene.corner(c), 0.2)}
              className="ctn-spot"
              role="button"
              tabIndex={0}
              aria-label={`Build at ${cornerName(c)}`}
              data-spot={c}
              onKeyDown={onCorner && press(() => onCorner(c))}
            />
          ),
        )}
      </svg>
      {(ghost || chosen || chosenEdge || picked.length > 0) && (
        <svg {...layer} className="isl-layer" aria-hidden="true">
          {chosen && <ellipse {...spot(scene.corner(chosen), 0.32)} className="ctn-chosen" />}
          {chosenEdge && (
            <ellipse {...spot(scene.berth(chosenEdge), 0.34)} className="ctn-chosen" />
          )}
          {picked.map((i) => (
            <path
              key={`pk${i}`}
              d={ring(scene.hex(i, 0.9, TILE + lifted(i)))}
              className="ctn-picked"
            />
          ))}
          {ghost && <Ghost scene={scene} ghost={ghost} colour={ghostColour} />}
        </svg>
      )}
    </div>
  );
}

/** The piece you are about to build, waiting for "Build here". */
function Ghost({ scene, ghost, colour }: { scene: Scene; ghost: Spot; colour: string }) {
  const { kind, at } = ghost;
  if (kind === 'road') return <Road scene={scene} id={at} colour={colour} ghost />;
  const grand = kind === 'city' || kind === 'wall';
  const foot =
    kind === 'ship'
      ? scene.berth(at)
      : scene.corner(at, grand ? 0.24 : kind === 'knight' ? 0.2 : 0.16);
  const under = kind === 'ship' ? foot : scene.corner(at);
  return (
    <Coloured colour={colour}>
      <ellipse
        cx={under.x}
        cy={under.y}
        rx={0.42 * under.k}
        ry={0.42 * under.k * scene.v.sin}
        className="ctn-ghost__ring"
      />
      <g className="isl-ghost">
        <Stand
          scene={scene}
          at={foot}
          parts={
            kind === 'ship'
              ? COG
              : kind === 'knight'
                ? knightParts({ level: 1, active: false })
                : grand
                  ? cityParts(kind === 'wall')
                  : HOUSE
          }
          k={kind === 'ship' ? 0.92 : grand ? 0.94 : kind === 'knight' ? 0.88 : 1}
        />
      </g>
    </Coloured>
  );
}

/** Dust knocked up as a roof lands. */
const PUFFS = [
  [-34, -4, 9],
  [-22, 3, 7],
  [30, -3, 9],
  [20, 4, 7],
  [0, 5, 8],
] as const;
function Dust({ at, city, k }: { at: Point; city: boolean; k: number }) {
  return (
    <g
      transform={`translate(${at.x.toFixed(3)} ${at.y.toFixed(3)}) scale(${((at.k * k) / 100).toFixed(4)})`}
      className={city ? 'isl-dust isl-dust--city' : 'isl-dust'}
    >
      {PUFFS.map(([x, y, r]) => (
        <circle
          key={x}
          cx={x}
          cy={y}
          r={r}
          style={{ '--dx': `${x * 0.5}px`, '--dy': `${-6 - r}px` } as CSSProperties}
        />
      ))}
    </g>
  );
}

function useSize(el: React.RefObject<HTMLElement | null>) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const box = el.current;
    if (!box) return;
    const measure = () =>
      setSize((s) =>
        s.w === box.offsetWidth && s.h === box.offsetHeight
          ? s
          : { w: box.offsetWidth, h: box.offsetHeight },
      );
    measure();
    const seen = new ResizeObserver(measure);
    seen.observe(box);
    return () => seen.disconnect();
  }, [el]);
  return size;
}

/** Watches the public board from one render to the next and says what is being built now. */
function useWork(
  now: OnBoard,
  key: string,
  scene: Scene,
  crown: { seq: number; to: string } | null,
): Work {
  const [seen, setSeen] = useState({ on: now, key, crown: crown?.seq });
  const [work, setWork] = useState(IDLE);
  const same =
    seen.key === key &&
    seen.crown === crown?.seq &&
    (Object.keys(now) as (keyof OnBoard)[]).every((k) => seen.on[k] === now[k]);
  if (!same) {
    setSeen({ on: now, key, crown: crown?.seq });
    if (seen.key !== key) setWork(IDLE);
    else {
      const next = workOn(
        work,
        seen.on,
        now,
        scene,
        crown && crown.seq !== seen.crown ? crown : null,
      );
      if (next !== work) setWork(next);
    }
  }
  useEffect(() => {
    if (!work.n) return;
    if (work.last) sound(work.last);
    const done = setTimeout(
      () => setWork((x) => (x.n === work.n ? { ...IDLE, n: 0 } : x)),
      WORK_MS,
    );
    return () => clearTimeout(done);
  }, [work.n, work.last]);
  return work;
}

function workOn(
  work: Work,
  was: OnBoard,
  now: OnBoard,
  scene: Scene,
  crown: { seq: number; to: string } | null,
): Work {
  const m = movesBetween(was, now);
  if (!m && !crown) return work;
  const { L } = scene;
  const ways = { ...now.roads, ...now.ships };
  const route = (from: string) =>
    routeFrom(from, ways, L.edges, (c) => L.corners[c]!.edges, now.buildings);
  const n = work.n + 1;
  const fresh: Fresh = {
    roads: { ...work.fresh.roads },
    pieces: new Set(work.fresh.pieces),
    robber: m?.robber ?? work.fresh.robber,
    pirate: m?.pirate ?? work.fresh.pirate,
  };
  let { shine } = work;
  if (m) {
    const pieces = fresh.pieces as Set<string>;
    for (const id of m.roads) {
      // Paved from the end that already joins something of its owner's.
      const { a, b } = L.edges[id]!;
      const mine = now.roads[id]!;
      const joins = (c: string) =>
        (was.buildings[c]?.owner === mine ? 2 : 0) +
        (L.corners[c]!.edges.some((e) => e !== id && was.roads[e] === mine) ? 1 : 0);
      fresh.roads[id] = joins(b) > joins(a) ? 'b' : 'a';
      const far = route(id);
      if (Object.keys(far).length >= 3) shine = { far, crown: false, n };
    }
    m.houses.forEach((c) => pieces.add(`house:${c}`));
    m.cities.forEach((c) => pieces.add(`city:${c}`));
    m.ships.forEach((c) => pieces.add(`ship:${c}`));
    m.knights.forEach((c) => pieces.add(`knight:${c}`));
  }
  if (crown) {
    const start =
      m?.roads.find((r) => now.roads[r] === crown.to) ??
      Object.keys(now.roads).find((r) => now.roads[r] === crown.to);
    if (start) shine = { far: route(start), crown: true, n };
  }
  const last = !m
    ? 'shine'
    : m.cities.length
      ? 'city'
      : m.houses.length
        ? 'house'
        : m.roads.length
          ? 'road'
          : m.ships.length
            ? 'ship'
            : m.robber
              ? 'robber'
              : m.pirate
                ? 'pirate'
                : 'knight';
  return { fresh, shine, n, last };
}
