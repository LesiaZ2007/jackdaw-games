import { memo, type ReactNode } from 'react';
import { pips } from '../../board';
import { YIELD, type Board, type Terrain } from '../../types';
import { tileArt } from '../chart';
import { resourceArt } from '../glyphs';
import { TILE, ring, type Point } from './project';
import type { Harbour, Scene } from './scene';
import { SHEET, crop, sceneryOf, type Cut } from './scenery';

/** The island itself: shallows, sand, cliffs, the lands with their paper scenery and numbers, and
 * the harbors. It is drawn once per board; everything that moves lies in layers above it. */

/** How high a paying land rises. */
export const LIFT = 0.2;

export const TERRAIN_NAME: Record<Terrain, string> = {
  forest: 'Forest',
  pasture: 'Pasture',
  fields: 'Fields',
  hills: 'Hills',
  mountains: 'Mountains',
  desert: 'Desert',
  sea: 'Sea',
  gold: 'Gold field',
};
export const tileName = (board: Board, i: number) => {
  const t = board.tiles[i]!;
  return t.number ? `${TERRAIN_NAME[t.terrain]} ${t.number}` : TERRAIN_NAME[t.terrain];
};

const TERRAINS: Terrain[] = ['forest', 'pasture', 'fields', 'hills', 'mountains', 'desert'];
const groundArt = (t: Terrain) =>
  t === 'pasture' ? '/games/catan/ground-pasture.webp' : tileArt(t);

/** The paintings the lands are filled with. One set serves every layer of a board. */
export function Grounds({ uid }: { uid: string }) {
  return (
    <defs>
      {TERRAINS.map((t) => (
        <pattern
          key={t}
          id={`${uid}-${t}`}
          width="1"
          height="1"
          patternContentUnits="objectBoundingBox"
        >
          <image href={groundArt(t)!} width="1" height="1" preserveAspectRatio="xMidYMid slice" />
        </pattern>
      ))}
    </defs>
  );
}

/** A cut-out from the scenery sheet, its foot in the middle of the bottom edge at 0,0. */
export function Sprite({ cut, w, h, flip }: { cut: Cut; w: number; h: number; flip?: boolean }) {
  const [x, y, cw, ch] = crop(cut);
  const art = (
    <svg
      x={-w / 2}
      y={-h}
      width={w}
      height={h}
      viewBox={`${x} ${y} ${cw} ${ch}`}
      preserveAspectRatio="none"
    >
      <image href={SHEET.src} width={SHEET.w} height={SHEET.h} />
    </svg>
  );
  return flip ? <g transform="scale(-1 1)">{art}</g> : art;
}

function Disc({ at, r, n }: { at: Point; r: number; n: number }) {
  const red = n === 6 || n === 8;
  const dots = pips(n);
  const s = r * at.k;
  return (
    <g
      transform={`translate(${at.x.toFixed(3)} ${at.y.toFixed(3)}) scale(${s.toFixed(4)})`}
      className={red ? 'isl-disc isl-disc--red' : 'isl-disc'}
    >
      <ellipse cx=".22" cy=".3" rx="1" ry=".86" className="isl-shade" />
      <circle r="1" className="isl-disc__face" />
      <circle r=".86" className="isl-disc__rule" />
      <text y=".22" className="isl-disc__n">
        {n}
      </text>
      {Array.from({ length: dots }, (_, k) => (
        <circle key={k} cx={(k - (dots - 1) / 2) * 0.21} cy=".6" r=".075" className="isl-pip" />
      ))}
    </g>
  );
}

const NUGGET = 'M-13 0L-11 -9L-3 -14L7 -12L13 -4L11 0Z';
const SHINE = 'M-11 -9L-2 -6L7 -12M-2 -6L0 0';

/** A gold field: nuggets either side, and a badge, since it pays whatever you like. */
function Gold({ scene, i, h }: { scene: Scene; i: number; h: number }) {
  const badge = scene.tile(i, 0, -0.62, h);
  return (
    <>
      {(
        [
          [-0.5, -0.24, 1.25],
          [0.52, -0.2, 1.1],
          [-0.56, 0.24, 0.9],
          [0.5, 0.34, 1],
          [-0.18, 0.62, 0.8],
        ] as const
      ).map(([x, z, k]) => {
        const p = scene.tile(i, x, z, h);
        return (
          <g
            key={x}
            transform={`translate(${p.x.toFixed(3)} ${p.y.toFixed(3)}) scale(${((p.k * k) / 100).toFixed(4)})`}
          >
            <path d={NUGGET} className="isl-nugget-edge" />
            <path d={NUGGET} className="isl-nugget" />
            <path d={SHINE} className="isl-nugget__shine" />
          </g>
        );
      })}
      <g transform={`translate(${badge.x.toFixed(3)} ${badge.y.toFixed(3)}) scale(${badge.k})`}>
        <circle r=".17" className="isl-any" />
        <text y=".085" className="isl-any__n">
          ?
        </text>
      </g>
    </>
  );
}

/** One land: its front sides, painted ground, scenery and number, `h` above the sea. */
export function Tile({
  scene,
  board,
  i,
  uid,
  h = TILE,
  children,
}: {
  scene: Scene;
  board: Board;
  i: number;
  uid: string;
  h?: number;
  /** Laid over the ground, under the scenery. */
  children?: ReactNode;
}) {
  const t = board.tiles[i]!;
  const face = ring(scene.hex(i, 0.955, h));
  return (
    <>
      <path d={face} className={`isl-ground isl-ground--${t.terrain}`} />
      {groundArt(t.terrain) && (
        <path
          d={face}
          fill={`url(#${uid}-${t.terrain})`}
          className={`isl-paint isl-paint--${t.terrain}`}
        />
      )}
      {children}
      <path d={face} className="isl-rim" />
      {t.terrain === 'gold' && <Gold scene={scene} i={i} h={h} />}
      {sceneryOf(t.terrain, scene.v).map((s, n) => {
        const p = scene.tile(i, s.x, s.z, h);
        return (
          <g key={n} transform={`translate(${p.x.toFixed(3)} ${p.y.toFixed(3)})`}>
            <Sprite cut={s.cut} w={s.w * p.k} h={s.h * p.k} flip={s.flip} />
          </g>
        );
      })}
      {t.number ? (
        <Disc at={scene.tile(i, 0, 0.07, h + 0.13)} r={scene.v.disc} n={t.number} />
      ) : null}
    </>
  );
}

/** A land's sides that face us, from `h` down to `low`. */
export function TileSides({
  scene,
  board,
  i,
  h,
  low,
}: {
  scene: Scene;
  board: Board;
  i: number;
  h: number;
  low: number;
}) {
  const up = scene.hex(i, 0.955, h);
  const down = scene.hex(i, 0.955, low);
  return (
    <path
      d={ring([up[1]!, up[2]!, up[3]!, up[4]!, up[5]!, down[4]!, down[3]!, down[2]!])}
      className={`isl-sides isl-sides--${board.tiles[i]!.terrain}`}
    />
  );
}

function Pier({ scene, harbour }: { scene: Scene; harbour: Harbour }) {
  const res = harbour.kind === 'any' ? null : harbour.kind;
  return (
    <g className="isl-harbour">
      {harbour.piers.map((p, n) => (
        <g key={n}>
          {p.posts.map((q, k) => (
            <rect
              key={k}
              x={q.x - 0.028 * q.k}
              y={q.y - 0.2 * q.k}
              width={0.056 * q.k}
              height={0.22 * q.k}
              className="isl-post"
            />
          ))}
          <path d={p.side} className="isl-pier__side" />
          <path d={p.deck} className="isl-pier" />
        </g>
      ))}
      <Plaque scene={scene} harbour={harbour} />
      <title>{res ? `Harbor: 2 ${res} for 1` : 'Harbor: 3 of a kind for 1'}</title>
    </g>
  );
}

/** What a harbor trades. */
export function Plaque({ scene, harbour }: { scene: Scene; harbour: Harbour }) {
  const res = harbour.kind === 'any' ? null : harbour.kind;
  const { at } = harbour;
  const land = res ? LAND_OF[res]! : 'any';
  return (
    <g
      transform={`translate(${at.x.toFixed(3)} ${at.y.toFixed(3)}) scale(${(at.k * scene.v.disc * 1.08).toFixed(4)})`}
    >
      <ellipse cx=".18" cy=".24" rx="1" ry=".9" className="isl-shade" />
      <circle r="1" className={`isl-plaque isl-plaque--${land}`} />
      <circle r=".8" className="isl-plaque__face" />
      {res ? (
        <>
          <g transform={`translate(-.36 -.7) scale(${0.72 / 24})`} className="isl-plaque__art">
            {resourceArt(res)}
          </g>
          <text y=".56" className="isl-plaque__n isl-plaque__n--two">
            2:1
          </text>
        </>
      ) : (
        <text y=".25" className="isl-plaque__n">
          3:1
        </text>
      )}
    </g>
  );
}
const LAND_OF: Record<string, Terrain> = Object.fromEntries(
  Object.entries(YIELD).flatMap(([t, r]) => (r ? [[r, t as Terrain]] : [])),
);

export const Land = memo(function Land({
  scene,
  board,
  uid,
}: {
  scene: Scene;
  board: Board;
  uid: string;
}) {
  // One path for every coast: islands' shallows run together, and lakes come out as holes.
  const all = (k: keyof Scene['shores'][number]) => scene.shores.map((s) => s[k]).join('');
  return (
    <>
      <Grounds uid={uid} />
      <path d={all('outline')} className="isl-sounding" />
      <path d={all('deep')} className="isl-deep" />
      <path d={all('shallow')} className="isl-shallow" />
      {board.tiles.map((t, i) =>
        t.terrain === 'sea' ? (
          <path key={i} d={ring(scene.hex(i, 1))} className="ctn-sea-hex" />
        ) : null,
      )}
      <path d={all('sandSide')} className="isl-sand-side" />
      <path d={all('sand')} className="isl-sand" />
      {scene.harbours.map((h) =>
        h.behind ? <Pier key={h.edge} scene={scene} harbour={h} /> : null,
      )}
      <path d={all('cliff')} className="isl-cliff" />
      <path d={all('shade')} className="isl-cliff-shade" />
      <path d={all('hatch')} className="isl-hatch" />
      <path d={all('edges')} className="isl-cliff-edge" />
      <path d={all('top')} className="isl-top" />
      {board.tiles.map((t, i) =>
        t.terrain === 'sea' ? null : (
          <g key={i} className="isl-land" data-ctn-tile={i}>
            <TileSides scene={scene} board={board} i={i} h={TILE} low={TILE - 0.07} />
            <Tile scene={scene} board={board} i={i} uid={uid} />
            <title>{tileName(board, i)}</title>
          </g>
        ),
      )}
      {scene.harbours.map((h) =>
        h.behind ? null : <Pier key={h.edge} scene={scene} harbour={h} />,
      )}
    </>
  );
});
