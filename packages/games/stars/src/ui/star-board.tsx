'use client';

import { prefersReducedMotion } from '@jackdaw/ui';
import { useRef, useState, type MouseEvent } from 'react';
import { HOLES, POINTS, POINT_TIPS, reachableMoves } from '../board';
import type { StarsMove } from '../rules';
import { Flight } from './flight';
import { EngravedRing, stoneOf } from './stones';

/** Star silhouette polygon points (six-pointed inlaid veneer outline). */
function starOutline(): string {
  const R_OUT = 7.72;
  const R_IN = 4.46;
  const pts: string[] = [];
  for (let i = 0; i < 12; i++) {
    const deg = i * 30 - 90;
    const rad = (deg * Math.PI) / 180;
    const r = i % 2 === 0 ? R_OUT : R_IN;
    pts.push(`${(r * Math.cos(rad)).toFixed(3)},${(r * Math.sin(rad)).toFixed(3)}`);
  }
  return pts.join(' ');
}

/** Six alternating walnut/maple marquetry wedges forming a cabinet hexagon around the star. */
function cabinetWedges(): { pts: string; alt: boolean }[] {
  const R = 7.72;
  const out: { pts: string; alt: boolean }[] = [];
  for (let i = 0; i < 6; i++) {
    const a1 = ((i * 60 - 90) * Math.PI) / 180;
    const a2 = (((i + 1) * 60 - 90) * Math.PI) / 180;
    const x1 = R * Math.cos(a1);
    const y1 = R * Math.sin(a1);
    const x2 = R * Math.cos(a2);
    const y2 = R * Math.sin(a2);
    out.push({
      pts: `0,0 ${x1.toFixed(3)},${y1.toFixed(3)} ${x2.toFixed(3)},${y2.toFixed(3)}`,
      alt: i % 2 === 1,
    });
  }
  return out;
}

const OUTLINE = starOutline();
const WEDGES = cabinetWedges();
const STONE_R = 0.395; // ~79% of socket pitch
const SOCKET_R = 0.31;

/** Triangle overlay polygon for each 10-hole point (used to lightly tint home & target points). */
function pointPolygon(pointIdx: number): string {
  const ids = POINTS[pointIdx]!;
  const hs = ids.map((i) => HOLES[i]!);
  const cx = hs.reduce((s, h) => s + h.x, 0) / hs.length;
  const cy = hs.reduce((s, h) => s + h.y, 0) / hs.length;
  const corners = hs
    .filter((h) => {
      const distFromCenter = Math.hypot(h.x, h.y);
      return distFromCenter > 6.8 || Math.abs(h.x - cx) > 1.2 || Math.abs(h.y - cy) > 1.1;
    })
    .sort((a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx));
  return corners
    .map((h) => {
      const dx = h.x - cx;
      const dy = h.y - cy;
      const len = Math.hypot(dx, dy) || 1;
      return `${(h.x + (dx / len) * 0.5).toFixed(3)},${(h.y + (dy / len) * 0.5).toFixed(3)}`;
    })
    .join(' ');
}

const POINT_POLYS = [0, 1, 2, 3, 4, 5].map(pointPolygon);

export function StarBoard({
  board,
  homePoints,
  targetPoints,
  winners,
  players,
  names,
  mySeat,
  interactive,
  selected,
  staged,
  lastMove,
  replay = false,
  onHoleTap,
  label = 'Chinese Checkers 121-hole star board',
}: {
  board: readonly number[];
  homePoints: readonly number[];
  targetPoints: readonly number[];
  winners: readonly string[];
  players: readonly string[];
  names: Record<string, string>;
  mySeat: number;
  interactive: boolean;
  selected: number | null;
  staged: number | null;
  lastMove: StarsMove | null;
  /** Play the last move out as the board first appears (the results). */
  replay?: boolean;
  onHoleTap?: (holeIndex: number) => void;
  label?: string;
}) {
  const svgRef = useRef<SVGSVGElement>(null);

  // A move that arrives while the board is up is played out before its stone settles.
  const [seen, setSeen] = useState(replay ? undefined : lastMove?.seq);
  const [flying, setFlying] = useState<StarsMove | null>(null);
  if (lastMove?.seq !== seen) {
    setSeen(lastMove?.seq);
    setFlying(prefersReducedMotion() ? null : lastMove);
  }

  const reachable =
    selected !== null ? reachableMoves(board, selected) : new Map<number, number[]>();
  const previewPath = staged !== null ? (reachable.get(staged) ?? null) : null;

  const homeOwner = new Map<number, number>();
  homePoints.forEach((pt, seat) => homeOwner.set(pt, seat));
  const targetOwner = new Map<number, number>();
  targetPoints.forEach((pt, seat) => targetOwner.set(pt, seat));

  const winningTargetPoints = new Set(
    winners.map((id) => {
      const seat = players.indexOf(id);
      return seat >= 0 ? targetPoints[seat]! : -1;
    }),
  );

  /** A tap that lands between holes goes to the nearest one. Taps on a hole stop there. */
  const tapNearest = (e: MouseEvent<SVGSVGElement>) => {
    if (!interactive || !onHoleTap || !svgRef.current) return;
    const svg = svgRef.current;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return;
    const local = pt.matrixTransform(ctm.inverse());
    let nearest = -1;
    let bestDist = 1.25;
    for (const h of HOLES) {
      // Only holes that would do something, so a near miss never lands on a dead one.
      if (board[h.index] !== mySeat && !reachable.has(h.index)) continue;
      const d = Math.hypot(h.x - local.x, h.y - local.y);
      if (d < bestDist) {
        bestDist = d;
        nearest = h.index;
      }
    }
    if (nearest >= 0) onHoleTap(nearest);
  };

  const pathToPoints = (ids: readonly number[]) =>
    ids.map((id) => `${HOLES[id]!.x.toFixed(3)},${HOLES[id]!.y.toFixed(3)}`).join(' ');

  // Own target arrow/label marker so players immediately see which triangle they're racing to.
  const myTargetPt = mySeat >= 0 ? targetPoints[mySeat] : undefined;
  const myTip = myTargetPt !== undefined ? POINT_TIPS[myTargetPt] : undefined;
  const myGoalLabel = (() => {
    if (!myTip) return null;
    const len = Math.hypot(myTip.x, myTip.y) || 1;
    const ux = myTip.x / len;
    const uy = myTip.y / len;
    // Place arrow just inside the outer edge pointing toward the tip, plus concise text.
    const ax = myTip.x + ux * 0.72;
    const ay = myTip.y + uy * 0.72;
    return { x: ax, y: ay, ux, uy };
  })();

  return (
    <div className="strmq-board-wrap">
      <svg
        ref={svgRef}
        className={`strmq-board${interactive ? ' is-live' : ''}`}
        viewBox="-7.9 -8.3 15.8 16.6"
        role="group"
        aria-label={label}
        onClick={tapNearest}
      >
        {/* Walnut and maple marquetry hexagon frame filling the space between star points */}
        {WEDGES.map((w, i) => (
          <polygon
            key={i}
            points={w.pts}
            className={w.alt ? 'strmq-wedge is-alt' : 'strmq-wedge'}
          />
        ))}
        <polygon points={OUTLINE} className="strmq-cabinet-edge" fill="none" />

        {/* Inlaid marquetry star center field */}
        <polygon className="strmq-star-outer" points={OUTLINE} />
        <polygon className="strmq-star-inner" points={OUTLINE} transform="scale(0.952)" />

        {/* Light tint on both home point and target point in each player's stone color */}
        {POINT_POLYS.map((poly, ptIdx) => {
          const tSeat = targetOwner.get(ptIdx);
          const hSeat = homeOwner.get(ptIdx);
          const seat = tSeat ?? hSeat;
          const isWin = winningTargetPoints.has(ptIdx);
          return (
            <polygon
              key={ptIdx}
              points={poly}
              className={`strmq-tri${tSeat !== undefined ? ' is-target' : hSeat !== undefined ? ' is-home' : ''}${isWin ? ' is-win' : ''}`}
              fill={seat !== undefined ? stoneOf(seat).tint : undefined}
            />
          );
        })}

        {/* Last move landing rings and route */}
        {lastMove && !flying && lastMove.path.length > 1 && (
          <g className="strmq-last-path" aria-hidden="true">
            <polyline
              points={pathToPoints(lastMove.path)}
              fill="none"
              stroke="var(--strmq-accent)"
              strokeWidth="0.11"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray="0.2 0.16"
            />
            {lastMove.path.map((hid, k) => {
              const hh = HOLES[hid]!;
              return (
                <circle
                  key={`${hid}-${k}`}
                  cx={hh.x}
                  cy={hh.y}
                  r={k === 0 || k === lastMove.path.length - 1 ? 0.45 : 0.16}
                  fill="none"
                  stroke="var(--strmq-accent)"
                  strokeWidth={k === lastMove.path.length - 1 ? 0.08 : 0.055}
                  opacity="0.9"
                />
              );
            })}
          </g>
        )}

        {/* Staged preview path */}
        {previewPath && previewPath.length > 1 && (
          <polyline
            points={pathToPoints(previewPath)}
            fill="none"
            stroke="var(--strmq-mark)"
            strokeWidth="0.12"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray="0.22 0.14"
            aria-hidden="true"
          />
        )}

        {/* Own target marker */}
        {myGoalLabel && (
          <g className="strmq-goal-tag" aria-hidden="true">
            <text
              x={myGoalLabel.x}
              y={myGoalLabel.y + (myGoalLabel.uy > 0 ? 0.48 : -0.22)}
              textAnchor="middle"
              fontSize="0.58"
              fontWeight="800"
              fill="var(--strmq-accent)"
              letterSpacing="0.06"
            >
              GOAL
            </text>
          </g>
        )}

        {/* 121 clean sockets and polished hardstone marbles */}
        {HOLES.map((h) => {
          const occ = board[h.index] ?? -1;
          const isReach = reachable.has(h.index);
          const isSelected = selected === h.index;
          const isStaged = staged === h.index;
          const targetSeat = h.point >= 0 ? targetOwner.get(h.point) : undefined;
          const homeSeat = h.point >= 0 ? homeOwner.get(h.point) : undefined;
          const pointSeat = targetSeat ?? homeSeat;
          const canTap = interactive && (occ === mySeat || isReach);
          const occName = occ >= 0 ? `${names[players[occ]!] ?? stoneOf(occ).name} stone` : 'empty';
          const pointDesc =
            targetSeat !== undefined
              ? `, target for ${names[players[targetSeat]!] ?? `seat ${targetSeat + 1}`}`
              : homeSeat !== undefined
                ? `, home for ${names[players[homeSeat]!] ?? `seat ${homeSeat + 1}`}`
                : '';
          return (
            <g
              key={h.index}
              data-hole={h.index}
              transform={`translate(${h.x} ${h.y})`}
              role={canTap ? 'button' : 'img'}
              tabIndex={canTap ? 0 : -1}
              aria-label={`Hole ${h.index + 1}${pointDesc}: ${occName}${isReach ? ', reachable' : ''}${isStaged ? ', selected destination' : ''}`}
              className={`strmq-hole${canTap ? ' is-tap' : ''}${isSelected ? ' is-sel' : ''}${isReach ? ' is-reach' : ''}${isStaged ? ' is-staged' : ''}`}
              onClick={(e) => {
                if (!canTap || !onHoleTap) return;
                e.stopPropagation();
                onHoleTap(h.index);
              }}
              onKeyDown={(ev) => {
                if (!interactive || !onHoleTap || (ev.key !== 'Enter' && ev.key !== ' ')) return;
                ev.preventDefault();
                onHoleTap(h.index);
              }}
            >
              {/* Clean recessed round socket */}
              <circle r={SOCKET_R} className="strmq-socket" />

              {/* One clean engraved ring pattern ONLY on home & target triangles */}
              {pointSeat !== undefined && occ === -1 && (
                <EngravedRing
                  ring={stoneOf(pointSeat).ring}
                  r={SOCKET_R + 0.065}
                  color={stoneOf(pointSeat).tint}
                  strokeWidth={0.045}
                />
              )}

              {/* Reachable hole indicator */}
              {isReach && occ === -1 && (
                <circle
                  r={isStaged ? 0.35 : 0.21}
                  className={isStaged ? 'strmq-staged-ring' : 'strmq-reach-dot'}
                />
              )}

              {/* Polished hardstone marble */}
              {occ >= 0 && (
                <g
                  className="strmq-stone"
                  visibility={flying?.to === h.index ? 'hidden' : undefined}
                >
                  {isSelected && <circle r={STONE_R} className="strmq-shade" />}
                  <image
                    className="strmq-marble"
                    href={stoneOf(occ).src}
                    x={-STONE_R}
                    y={-STONE_R}
                    width={STONE_R * 2}
                    height={STONE_R * 2}
                    aria-hidden="true"
                  />
                  {isSelected && <circle r={STONE_R + 0.08} className="strmq-sel-ring" />}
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
    </div>
  );
}
