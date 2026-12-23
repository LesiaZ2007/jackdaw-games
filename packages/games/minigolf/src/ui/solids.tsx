'use client';

import { memo, useEffect, useState, type ReactNode } from 'react';
import { BALL_R, CUP_R, type Bumper, type HoleDef, type Point, type WallSeg } from '../courses';
import { clockTick, moverBars } from '../physics';

/*
 * What stands up from the carpet. The course is seen from above and a little in front, so a
 * height is a step up the screen: every solid is its own outline drawn again and again, each
 * copy a little higher. The course lies on its side on laptops and TVs, so "up" is asked for
 * in screen terms and turned into the course's own.
 */
export type Up = (screenX: number, screenY: number) => string;

export const upFor =
  (landscape: boolean): Up =>
  (x, y) =>
    landscape ? `translate(${-y} ${x})` : `translate(${x} ${y})`;

/** Turns something drawn upright so it stands upright on the screen. */
const upright = (landscape: boolean) => (landscape ? 'rotate(90)' : undefined);

/** How far down the screen a point is: whatever is lower stands in front. */
export const depthOf = (p: Point, landscape: boolean) => (landscape ? -p.x : p.y);
const acrossOf = (p: Point, landscape: boolean) => (landscape ? p.y : p.x);

/** The depth of a wall where it passes the ball. */
export function wallDepth(w: WallSeg, ball: Point | null, landscape: boolean): number {
  const a = { x: w.x1, y: w.y1 };
  const b = { x: w.x2, y: w.y2 };
  const [ax, bx] = [acrossOf(a, landscape), acrossOf(b, landscape)];
  const [ad, bd] = [depthOf(a, landscape), depthOf(b, landscape)];
  if (!ball || ax === bx) return Math.max(ad, bd);
  const t = Math.max(0, Math.min(1, (acrossOf(ball, landscape) - ax) / (bx - ax)));
  return ad + (bd - ad) * t;
}

const line = (w: WallSeg) => ({ x1: w.x1, y1: w.y1, x2: w.x2, y2: w.y2 });
const steps = (from: number, to: number, by = 2.5) =>
  Array.from({ length: Math.floor((to - from) / by) + 1 }, (_, i) => from + i * by);

/** A bar with a side and a top: a curb, a gate or a paddle. */
function Slab({
  w,
  up,
  from = 0,
  to,
  side,
  top,
  children,
}: {
  w: WallSeg;
  up: Up;
  from?: number;
  to: number;
  side: string;
  top: string;
  children?: ReactNode;
}) {
  const wide = (w.thick ?? 8) * 2;
  return (
    <g strokeLinecap="round">
      <line
        {...line(w)}
        stroke="var(--mg-wall-shadow)"
        strokeWidth={wide + 3}
        transform={up(5, 5)}
        opacity="0.3"
      />
      {steps(from, to).map((z) => (
        <line key={z} {...line(w)} stroke={side} strokeWidth={wide} transform={up(0, -z)} />
      ))}
      <g transform={up(0, -to)}>
        <line {...line(w)} stroke="var(--mg-wall-shadow)" strokeWidth={wide} />
        <line {...line(w)} stroke={top} strokeWidth={wide - 3} />
        {children}
      </g>
    </g>
  );
}

export const Curb = memo(function Curb({ w, landscape }: { w: WallSeg; landscape: boolean }) {
  return (
    <Slab w={w} up={upFor(landscape)} to={15} side="var(--mg-walnut)" top="var(--mg-wall-ridge)">
      <line
        {...line(w)}
        stroke="var(--mg-ivory-trim)"
        strokeWidth="1.6"
        strokeDasharray="2 9"
        strokeLinecap="round"
        opacity="0.6"
      />
    </Slab>
  );
});

function lobed(r: number, lobes: number, turn: number): string {
  return `M${Array.from({ length: lobes * 2 }, (_, i) => {
    const rr = i % 2 ? r * 0.84 : r * 1.05;
    const a = (i * Math.PI) / lobes + turn;
    return `${(Math.cos(a) * rr).toFixed(1)},${(Math.sin(a) * rr).toFixed(1)}`;
  }).join('L')}Z`;
}

/** A clipped cypress, a round blossom tree or a tiered fountain stone, built in layers. */
export const Tree = memo(function Tree({
  b,
  landscape,
  skin,
}: {
  b: Bumper;
  landscape: boolean;
  skin: string;
}) {
  const up = upFor(landscape);
  const layers =
    b.kind === 'cypress'
      ? [1, 0.94, 0.85, 0.75, 0.64, 0.52, 0.4, 0.27, 0.14].map((s, i) => [s, 5 + i * 8] as const)
      : b.kind === 'blossom'
        ? [0.86, 1, 1.03, 0.98, 0.86, 0.66, 0.38].map((s, i) => [s, 8 + i * 6] as const)
        : [1, 1, 1, 0.66, 0.66, 0.66, 0.34, 0.34].map((s, i) => [s, i * 4.5] as const);
  const [dark, light] =
    b.kind === 'cypress'
      ? ['var(--mg-cypress)', 'var(--mg-cypress-2)']
      : b.kind === 'blossom'
        ? ['var(--mg-blossom)', 'var(--mg-blossom-2)']
        : ['var(--mg-stone)', 'var(--mg-stone)'];
  return (
    <g transform={`translate(${b.x} ${b.y})`}>
      <circle r={b.r * 1.05} transform={up(9, 8)} fill="var(--mg-wall-shadow)" opacity="0.3" />
      <circle r={b.kind === 'stone' ? b.r : 6} fill="var(--mg-walnut)" />
      {layers.map(([s, z], i) => (
        <path
          key={i}
          transform={up(0, -z)}
          d={lobed(b.r * s, b.kind === 'stone' ? 8 : 10, i * 0.31)}
          fill={i % 2 ? light : dark}
          stroke="var(--mg-wall-shadow)"
          strokeWidth="1.3"
          strokeOpacity="0.55"
        />
      ))}
      {b.kind === 'blossom' && (
        <path transform={up(0, -32)} d={lobed(b.r * 0.84, 10, 0)} fill={`url(#${skin})`} />
      )}
    </g>
  );
});

/** Everything on the hole that keeps moving, drawn from the shared clock on every frame. */
export function Movers({
  hole,
  clock,
  landscape,
}: {
  hole: HoleDef;
  clock: () => number;
  landscape: boolean;
}) {
  const [tick, setTick] = useState(0);
  const movers = hole.movers;
  useEffect(() => {
    if (!movers) return;
    // Someone who asked for less motion sees them step along instead of glide.
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    let timer = 0;
    const frame = () => {
      setTick(clockTick(clock()));
      if (still) timer = window.setTimeout(frame, 250);
      else raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  }, [movers, clock]);
  if (!movers) return null;
  const up = upFor(landscape);
  return movers.map((m, i) => {
    const bars = moverBars(m, tick);
    if (m.kind === 'slide') {
      const w = bars[0]!;
      return (
        <g key={i}>
          <line
            {...line(m as unknown as WallSeg)}
            stroke="var(--mg-wall-shadow)"
            strokeWidth="5"
            strokeLinecap="round"
            opacity="0.45"
          />
          <Slab w={w} up={up} to={20} side="var(--mg-walnut)" top="var(--mg-madder)">
            <line
              {...line(w)}
              stroke="var(--mg-ivory-trim)"
              strokeWidth="2.4"
              strokeDasharray="8 7"
            />
          </Slab>
        </g>
      );
    }
    return (
      <g key={i}>
        <circle
          cx={m.x}
          cy={m.y}
          r={m.arm + m.thick}
          fill="none"
          stroke="var(--mg-wall-shadow)"
          strokeWidth="2"
          strokeDasharray="3 8"
          opacity="0.45"
        />
        {bars.map((w, j) => (
          <Slab
            key={j}
            w={w}
            up={up}
            from={3}
            to={15}
            side="var(--mg-walnut)"
            top="var(--mg-madder)"
          />
        ))}
        <g transform={`translate(${m.x} ${m.y})`}>
          {steps(12, 24).map((z) => (
            <circle key={z} r="11" transform={up(0, -z)} fill="var(--mg-walnut)" />
          ))}
          <g transform={up(0, -24)}>
            <circle
              r="11"
              fill="var(--mg-ivory-trim)"
              stroke="var(--mg-wall-shadow)"
              strokeWidth="2"
            />
            <circle r="4" fill="var(--mg-madder)" />
          </g>
        </g>
      </g>
    );
  });
}

/** The flag in the cup, lifted out of the way when a ball comes near. */
export const Flag = memo(function Flag({
  cup,
  landscape,
  out,
}: {
  cup: Point;
  landscape: boolean;
  out: boolean;
}) {
  return (
    <g transform={`translate(${cup.x} ${cup.y})`}>
      <g transform={upright(landscape)}>
        <g className={`mgolf-flag${out ? ' is-out' : ''}`}>
          <path d="M0 0l34 20" stroke="var(--mg-wall-shadow)" strokeWidth="3" opacity="0.28" />
          <path
            d="M0 2V-92"
            stroke="var(--mg-wall-shadow)"
            strokeWidth="5.5"
            strokeLinecap="round"
          />
          <path
            d="M0 1V-91"
            stroke="var(--mg-ivory-trim)"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <path
            className="mgolf-flag__cloth"
            d="M1.5-90Q16-97 27-89T50-88L40-76 50-64Q38-59 27-65T1.5-65Z"
            fill="var(--mg-madder)"
            stroke="var(--mg-wall-shadow)"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </g>
      </g>
    </g>
  );
});

/** Tulips standing in a flower bed. */
export const Tulips = memo(
  function Tulips({ hole, landscape }: { hole: HoleDef; landscape: boolean }) {
    return hole.rough.flatMap((r, k) => {
      const cols = Math.max(2, Math.round(r.w / 38));
      const rows = Math.max(2, Math.round(r.h / 38));
      return Array.from({ length: cols * rows }, (_, i) => {
        const row = Math.floor(i / cols);
        const x = r.x + (((i % cols) + (row % 2 ? 0.72 : 0.28)) * r.w) / cols;
        const y = r.y + ((row + 0.5) * r.h) / rows;
        return (
          <g key={`${k}-${i}`} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
            <g transform={upright(landscape)}>
              <path
                d="M0 0V-13M0-2Q-8-5-8-11M0-2Q8-5 8-11"
                fill="none"
                stroke="var(--mg-cypress)"
                strokeWidth="2.6"
                strokeLinecap="round"
              />
              <path
                d="M-6-13Q-7-22-5-25L-2-20 0-26 2-20 5-25Q7-22 6-13Q0-9-6-13Z"
                fill={(i + k) % 3 ? 'var(--mg-madder)' : 'var(--mg-blossom-2)'}
                stroke="var(--mg-wall-shadow)"
                strokeWidth="1.2"
              />
            </g>
          </g>
        );
      });
    });
  },
  (a, b) => a.hole === b.hole && a.landscape === b.landscape,
);

export interface BallPose extends Point {
  /** How far it has rolled and which way it is going, which turn its dimples. */
  rolled?: number;
  heading?: number;
  /** 0 on the carpet, 1 at the bottom of the cup or the canal. */
  sink?: number;
}

/** Dimples on the ball, as angles around it (along its roll, then across). */
const DIMPLES: readonly (readonly [number, number])[] = [0, 1, 2, 3, 4, 5].flatMap((i) => [
  [(i * Math.PI) / 3, 0] as const,
  [((i + 0.5) * Math.PI) / 3, 0.62] as const,
  [((i + 0.5) * Math.PI) / 3, -0.62] as const,
]);

export function Ball({
  pose,
  landscape,
  ring,
  faint,
}: {
  pose: BallPose;
  landscape: boolean;
  /** Another player's color. */
  ring?: string;
  /** Another player's ball beside your own. */
  faint?: boolean;
}) {
  const up = upFor(landscape);
  const { rolled = 0, heading = 0, sink = 0 } = pose;
  const size = 1 - sink * 0.42;
  const fall = sink * 20;
  return (
    <g transform={`translate(${pose.x.toFixed(1)} ${pose.y.toFixed(1)})`} opacity={faint ? 0.6 : 1}>
      {sink === 0 && (
        <circle r={BALL_R * 0.95} transform={up(5, 5)} fill="var(--mg-wall-shadow)" opacity="0.4" />
      )}
      <g
        transform={`${up(0, fall - 5 * (1 - sink))} scale(${size.toFixed(3)})`}
        opacity={1 - sink * 0.35}
      >
        <circle
          r={BALL_R}
          fill="var(--mg-ball)"
          stroke={ring ?? 'var(--mg-ball-ink)'}
          strokeWidth="3"
        />
        <g transform={`rotate(${((heading * 180) / Math.PI).toFixed(1)})`}>
          {DIMPLES.map(([along, across], i) => {
            const a = along + rolled / BALL_R;
            const front = Math.cos(a) * Math.cos(across);
            if (front < 0.25) return null;
            return (
              <circle
                key={i}
                cx={(Math.sin(a) * Math.cos(across) * (BALL_R - 2)).toFixed(1)}
                cy={(Math.sin(across) * (BALL_R - 2)).toFixed(1)}
                r={(1.9 * front).toFixed(2)}
                fill="var(--mg-ball-ink)"
                opacity="0.32"
              />
            );
          })}
        </g>
        <circle r="3" transform={up(-4.5, -5)} fill="#fff" />
      </g>
    </g>
  );
}

/** The cup's hole: its far wall shows above the floor. */
export function CupHole({ cup, landscape, id }: { cup: Point; landscape: boolean; id: string }) {
  const up = upFor(landscape);
  return (
    <g transform={`translate(${cup.x} ${cup.y})`}>
      <clipPath id={id}>
        <circle r={CUP_R - 2} />
      </clipPath>
      <circle r={CUP_R} fill="var(--mg-ivory-trim)" />
      <g clipPath={`url(#${id})`}>
        <circle r={CUP_R} fill="var(--mg-walnut)" />
        <circle r={CUP_R} transform={up(0, 11)} fill="var(--mg-cup-deep)" />
      </g>
    </g>
  );
}
