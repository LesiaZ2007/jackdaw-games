'use client';

import { prefersReducedMotion } from '@jackdaw/ui';
import { useRef, useState, type MouseEvent } from 'react';
import { HOLES } from '../board';
import type { StarsMove } from '../rules';
import { Flight } from './flight';
import { LONG, WIDE } from './scene';
import { stoneOf } from './stones';

const at = (r: number, deg: number) => {
  const a = (deg * Math.PI) / 180;
  return `${(r * Math.cos(a)).toFixed(3)},${(r * Math.sin(a)).toFixed(3)}`;
};
/** The board round the star: six sides, each folded down its middle. */
const FACETS = Array.from({ length: 12 }, (_, i) =>
  ['0,0', at(i % 2 ? WIDE : LONG, i * 30 - 90), at(i % 2 ? LONG : WIDE, i * 30 - 60)].join(' '),
);

/** Star silhouette polygon points (its very tips cut off). */
function starOutline(): string {
  const at = (r: number, side: number, deg: number) => {
    const a = (deg * Math.PI) / 180;
    return `${(r * Math.cos(a) - side * Math.sin(a)).toFixed(3)},${(r * Math.sin(a) + side * Math.cos(a)).toFixed(3)}`;
  };
  return Array.from({ length: 6 }, (_, i) => i * 60 - 90)
    .flatMap((deg) => [at(7.47, -0.266, deg), at(7.47, 0.266, deg), at(4.577, 0, deg + 30)])
    .join(' ');
}

const OUTLINE = starOutline();
const STONE_R = 0.395; // ~79% of socket pitch
const SOCKET_R = 0.31;

/** The triangle of ten holes at each point, inside the star's edge. */
function pointPolygon(point: number): string {
  const a = ((90 - point * 60) * Math.PI) / 180;
  return [
    [3.95, -2.1],
    [3.95, 2.1],
    [7.3, 0.166],
    [7.3, -0.166],
  ]
    .map(
      ([out, side]) =>
        `${(out! * Math.cos(a) - side! * Math.sin(a)).toFixed(3)},${(out! * Math.sin(a) + side! * Math.cos(a)).toFixed(3)}`,
    )
    .join(' ');
}

const POINT_POLYS = [0, 1, 2, 3, 4, 5].map(pointPolygon);

export function StarBoard({
  board,
  owners,
  ways,
  selected,
  staged,
  lastMove,
  replay,
  live,
  label,
  onHoleTap,
}: {
  board: readonly number[];
  /** Whose color each point is painted, or -1. */
  owners: readonly number[];
  /** Where the picked stone can go, and how. */
  ways: Map<number, number[]>;
  selected?: number;
  staged?: number;
  lastMove: StarsMove | null;
  /** Play the last move out as the board first appears (the results). */
  replay: boolean;
  /** Whether tapping a hole would do something. */
  live: (hole: number) => boolean;
  label: (hole: number) => string;
  onHoleTap?: (hole: number) => void;
}) {
  const svgRef = useRef<SVGSVGElement>(null);

  // A move that arrives while the board is up is played out before its stone settles.
  const [seen, setSeen] = useState(replay ? undefined : lastMove?.seq);
  const [flying, setFlying] = useState<StarsMove | null>(null);
  if (lastMove?.seq !== seen) {
    setSeen(lastMove?.seq);
    setFlying(prefersReducedMotion() ? null : lastMove);
  }

  /** A tap that lands between holes goes to the nearest one that would do something. */
  const tapNearest = (e: MouseEvent<SVGSVGElement>) => {
    const svg = svgRef.current,
      ctm = svg?.getScreenCTM();
    if (!onHoleTap || !svg || !ctm) return;
    const at = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
    let nearest = -1;
    let bestDist = 1.25;
    for (const h of HOLES) {
      if (!live(h.index)) continue;
      const d = Math.hypot(h.x - at.x, h.y - at.y);
      if (d < bestDist) {
        bestDist = d;
        nearest = h.index;
      }
    }
    if (nearest >= 0) onHoleTap(nearest);
  };

  const way = selected !== undefined ? ways.get(staged ?? -1) : flying ? undefined : lastMove?.path;
  return (
    <>
      <svg
        ref={svgRef}
        className="strmq-flat"
        viewBox={`${-WIDE} ${-LONG} ${WIDE * 2} ${LONG * 2}`}
        role="group"
        aria-label="Board"
        onClick={tapNearest}
      >
        {FACETS.map((points, i) => (
          <polygon key={i} className="strmq-facet" data-lit={i >= 5 && i <= 10} points={points} />
        ))}
        <polygon className="strmq-marble" points={OUTLINE} />
        {POINT_POLYS.map(
          (poly, i) =>
            owners[i]! >= 0 && (
              <polygon
                key={i}
                className="strmq-point"
                points={poly}
                fill={stoneOf(owners[i]!).tint}
              />
            ),
        )}
        {way && (
          <polyline
            className="strmq-way"
            points={way.map((i) => `${HOLES[i]!.x.toFixed(3)},${HOLES[i]!.y.toFixed(3)}`).join(' ')}
          />
        )}
        {HOLES.map((h) => {
          const seat = board[h.index]!,
            canTap = live(h.index),
            reach = ways.has(h.index),
            picked = selected === h.index,
            ringed =
              picked ||
              staged === h.index ||
              (selected === undefined && !flying && lastMove?.to === h.index);
          return (
            <g
              key={h.index}
              data-hole={h.index}
              transform={`translate(${h.x} ${h.y})`}
              role={canTap ? 'button' : 'img'}
              tabIndex={canTap ? 0 : -1}
              aria-label={label(h.index)}
              className={`strmq-hole${picked ? ' is-sel' : ''}`}
              onClick={(e) => {
                if (!canTap) return;
                e.stopPropagation();
                onHoleTap?.(h.index);
              }}
              onKeyDown={(e) => {
                if (!canTap || (e.key !== 'Enter' && e.key !== ' ')) return;
                e.preventDefault();
                onHoleTap?.(h.index);
              }}
            >
              <circle r={SOCKET_R} className="strmq-socket" />
              {ringed && <circle r={0.47} className="strmq-ring" />}
              {reach && staged !== h.index && (
                <circle r={0.2} fill={stoneOf(board[selected!]!).tint} />
              )}
              {(seat >= 0 || staged === h.index) && (
                <g
                  className="strmq-stone"
                  opacity={seat < 0 ? 0.55 : undefined}
                  visibility={flying?.to === h.index ? 'hidden' : undefined}
                >
                  <image
                    href={stoneOf(seat < 0 ? board[selected!]! : seat).src}
                    x={-STONE_R}
                    y={-STONE_R}
                    width={STONE_R * 2}
                    height={STONE_R * 2}
                  />
                </g>
              )}
            </g>
          );
        })}
      </svg>
      {flying && (
        <Flight
          key={flying.seq}
          move={flying}
          board={svgRef}
          radius={STONE_R}
          onDone={() => setFlying(null)}
        />
      )}
    </>
  );
}
