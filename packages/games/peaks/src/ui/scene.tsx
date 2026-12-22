'use client';

import type { CSSProperties, ReactNode } from 'react';
import { bitsIn, isFree, SPOTS } from '../day';

export const NAMES = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const WORDS: Record<number, string> = { 1: 'ace', 11: 'jack', 12: 'queen', 13: 'king' };
export const say = (rank: number): string => WORDS[rank] ?? String(rank);

type Rgb = readonly [number, number, number];
const hex = (h: string): Rgb =>
  [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as unknown as Rgb;
/** The colors of the day by how much of it has gone: sky, sun, the lit rock and its far side. */
const LIGHT: readonly [at: number, sky: Rgb, sun: Rgb, lit: Rgb, edge: Rgb][] = (
  [
    [0, '#f5bfae', '#ff7d5a', '#fff0df', '#f0a98f'],
    [0.2, '#f3dcb4', '#ffb545', '#fff4dd', '#efc08b'],
    [0.45, '#a9d8e2', '#ffd64f', '#fffaf0', '#f3d3a0'],
    [0.7, '#c4d8c0', '#ffc63f', '#fff6dc', '#f1bf7f'],
    [0.88, '#f6a15f', '#ff6a3c', '#ffe9c9', '#ef8f5c'],
    [1, '#d9607a', '#ff5a44', '#ffdcc2', '#e2745f'],
    [1.2, '#232a55', '#f4ecd8', '#8d97c4', '#6a76ae'],
  ] as const
).map(([at, ...c]) => [at, ...c.map(hex)] as unknown as [number, Rgb, Rgb, Rgb, Rgb]);

/** The light at one moment, as CSS colors. 0 is dawn, 1 the last of the light, 1.2 night. */
export function lightAt(t: number): CSSProperties {
  const i = Math.max(
    1,
    LIGHT.findIndex(([at]) => at >= t),
  );
  const [a, b] = [LIGHT[i - 1]!, LIGHT[i]!];
  const f = Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0])));
  const mix = (k: 1 | 2 | 3 | 4) =>
    `rgb(${a[k].map((n, j) => Math.round(n + (b[k][j]! - n) * f)).join(' ')})`;
  return {
    '--t': Math.min(1, t),
    '--sky': mix(1),
    '--sun': mix(2),
    '--lit': mix(3),
    '--edge': mix(4),
  } as CSSProperties;
}
/** How much of the day has gone. Night falls only on those still up there. */
export const timeOf = (hour: number, hours: number, dark = false): number =>
  dark ? 1.2 : hour / (hours - 1);

/** The range behind, the same for everyone. */
function Range() {
  return (
    <svg className="tpk-range" viewBox="0 0 400 100" preserveAspectRatio="none" aria-hidden="true">
      <path
        className="is-far"
        d="M0 62l38-26 22 15 34-34 30 31 26-14 40 30 36-40 33 27 27-18 41 38 30-25 43 24v90H0z"
      />
      <path d="M0 84l52-22 40 17 48-26 44 28 58-19 44 16 50-24 64 30v36H0z" />
    </svg>
  );
}

/** The sky with its sun. What stands in front of it goes inside. */
export function Sky({
  hour,
  hours,
  dark,
  card,
  className = '',
  children,
}: {
  hour: number;
  hours: number;
  dark?: boolean;
  card?: ReactNode;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div
      className={`tpk-sky${dark ? ' is-dark' : ''} ${className}`}
      style={lightAt(timeOf(hour, hours, dark))}
    >
      <span className="tpk-sun">{card}</span>
      <Range />
      {children}
    </div>
  );
}

/** The mountains drawn small, without their numbers: for the TV and the end of the game. */
export function Mountains({ gone, hour, hours }: { gone: number; hour: number; hours: number }) {
  const step = 1.15;
  const tall = 1.9;
  const roof = 0.45;
  const morning = hour < hours / 2;
  return (
    <svg
      className="tpk-mini"
      viewBox={`0 0 10 ${3 * step + tall}`}
      preserveAspectRatio="xMidYMax meet"
      role="img"
      aria-label={`${28 - bitsIn(gone)} cards standing`}
    >
      {SPOTS.map(({ row, x }, i) => {
        const y = row * step;
        const free = isFree(gone, i);
        const side = (left: boolean) => (left ? x : x + 1);
        const face = (left: boolean) =>
          `M${x + 0.5} ${y}L${side(left)} ${y + roof}V${3 * step + tall}H${x + 0.5}z`;
        return (
          <g key={i} className={`${free ? 'is-free' : ''}${gone & (1 << i) ? ' is-gone' : ''}`}>
            <path className={morning ? 'is-lit' : 'is-edge'} d={face(true)} />
            <path className={morning ? 'is-edge' : 'is-lit'} d={face(false)} />
            {row === 0 && (
              <path
                className="is-snow"
                d={`M${x + 0.5} ${y}L${x} ${y + roof}v.42l.25-.2.25.3.25-.3.25.2v-.42z`}
              />
            )}
          </g>
        );
      })}
    </svg>
  );
}
