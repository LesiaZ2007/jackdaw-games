'use client';
import { memo } from 'react';
import { BALL_R, CUP_R, type HoleDef, type Point } from '../courses';
import { moverBars } from '../physics';
export type Up = (screenX: number, screenY: number) => string;

export const upFor =
  (landscape: boolean): Up =>
  (x, y) =>
    landscape ? `translate(${y} ${-x})` : `translate(${x} ${y})`;

/** Turns something drawn upright so it stands upright on the screen. */
const upright = (landscape: boolean) => (landscape ? 'rotate(-90)' : undefined);

export function Movers({
  hole,
  tick,
  landscape,
}: {
  hole: HoleDef;
  tick: number;
  landscape: boolean;
}) {
  const up = upFor(landscape);
  return hole.movers.map((m, i) => {
    const bars = moverBars(m, tick);
    if (m.kind === 'slide') {
      const w = bars[0]!;
      const line = { x1: w.x1, y1: w.y1, x2: w.x2, y2: w.y2 };
      return (
        <g key={i} strokeLinecap="round">
          <path
            d={'M' + m.x1 + ' ' + m.y1 + 'L' + m.x2 + ' ' + m.y2}
            stroke="#183446"
            strokeWidth="6"
            strokeDasharray="6 12"
          />
          <line {...line} stroke="#163347" opacity=".38" strokeWidth="28" transform={up(4, 7)} />
          <line {...line} stroke="#6f3321" strokeWidth="26" />
          <line {...line} stroke="#ffbf3c" strokeWidth="21" transform={up(0, -3)} />
          <line
            {...line}
            stroke="#fff8de"
            strokeDasharray="12 17"
            strokeWidth="15"
            transform={up(0, -3)}
            strokeLinecap="butt"
          />
        </g>
      );
    }
    const bar = bars[0]!;
    const angle = (Math.atan2(bar.y2 - m.y, bar.x2 - m.x) * 180) / Math.PI;
    return (
      <g key={i} transform={'translate(' + m.x + ' ' + m.y + ')'}>
        <circle
          r={m.arm + 12}
          fill="none"
          stroke="#fff"
          opacity=".56"
          strokeWidth="3"
          strokeDasharray="6 10"
        />
        {m.mill && (
          <g transform={upright(landscape)}>
            <path d="M-49 57L-32 -34H32L49 57Z" fill="#fff2ce" stroke="#744039" strokeWidth="5" />
            <path d="M-50 -34L0 -80L50 -34Z" fill="#df433d" stroke="#90362b" strokeWidth="5" />
            <path d="M-14 56V36a14 14 0 0 1 28 0V56" fill="#69352d" />
          </g>
        )}
        <g transform={'rotate(' + angle + ')'}>
          {[0, 90, 180, 270].map((a) => (
            <g key={a} transform={'rotate(' + a + ')'}>
              <rect
                x="0"
                y="-12"
                width={m.arm + 10}
                height="24"
                rx="9"
                fill={m.mill ? '#b35c32' : '#ffba30'}
                stroke="#693528"
                strokeWidth="4"
              />
              <rect
                x={m.arm * 0.36}
                y="-9"
                width={m.arm * 0.64 + 6}
                height="18"
                rx="6"
                fill={m.mill ? '#fff7cb' : '#ff6339'}
              />
              <path
                d={'M' + m.arm * 0.43 + ' 0H' + m.arm}
                stroke="#ffca56"
                strokeWidth="13"
                strokeDasharray="4 12"
              />
            </g>
          ))}
        </g>
        <circle r="21" fill="#ffb733" stroke="#723427" strokeWidth="5" />
        <circle r="9" fill="#fff6be" />
      </g>
    );
  });
}
/** The flag in the cup, hopping as a ball drops. */
export const Flag = memo(function Flag({
  cup,
  landscape,
  hop,
}: {
  cup: Point;
  landscape: boolean;
  hop: boolean;
}) {
  return (
    <g transform={`translate(${cup.x} ${cup.y})`}>
      <g transform={upright(landscape)}>
        <g className={`mgolf-flag${hop ? ' is-hop' : ''}`}>
          <path d="M0 0l34 20" stroke="#102334" strokeWidth="3" opacity="0.28" />
          <path d="M0 2V-92" stroke="#102334" strokeWidth="5.5" strokeLinecap="round" />
          <path d="M0 1V-91" stroke="#fff9dc" strokeWidth="2.6" strokeLinecap="round" />
          <path
            className="mgolf-flag__cloth"
            d="M1.5-90Q16-97 27-89T50-88L40-76 50-64Q38-59 27-65T1.5-65Z"
            fill="#ff3c43"
            stroke="#102334"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </g>
      </g>
    </g>
  );
});

export interface BallPose extends Point {
  /** How far it has rolled and which way it is going, which turn its dimples. */
  rolled?: number;
  heading?: number;
  /** 0 on the turf, 1 at the bottom of the cup or the canal. */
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
  const size = 1 - sink * 0.85;
  const fall = sink * 9;
  return (
    <g transform={`translate(${pose.x.toFixed(1)} ${pose.y.toFixed(1)})`} opacity={faint ? 0.6 : 1}>
      {sink === 0 && <circle r={BALL_R * 0.95} transform={up(5, 5)} fill="#102334" opacity="0.4" />}
      <g transform={`${up(0, fall - 5 * (1 - sink))} scale(${size.toFixed(3)})`} opacity={1 - sink}>
        <circle r={BALL_R} fill="#fffdf6" stroke={ring ?? '#162333'} strokeWidth="3" />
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
                fill="#162333"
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
      <circle r={CUP_R} fill="#fff9dc" />
      <g clipPath={`url(#${id})`}>
        <circle r={CUP_R} fill="#465569" />
        <circle r={CUP_R} transform={up(0, 11)} fill="#080f1b" />
      </g>
    </g>
  );
}
