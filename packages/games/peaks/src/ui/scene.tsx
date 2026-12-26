'use client';

import { type CSSProperties, type ReactNode } from 'react';
import { bitsIn, isFree, SPOTS } from '../day';

const WORDS: Record<number, string> = { 1: 'ace', 11: 'jack', 12: 'queen', 13: 'king' };
export const say = (rank: number): string => WORDS[rank] ?? String(rank);

/** The two neighboring ranks (wrapping king to ace). */
export const neighbors = (rank: number): [number, number] => [
  rank === 1 ? 13 : rank - 1,
  rank === 13 ? 1 : rank + 1,
];

/** Mountains in the mist, with a sun that sinks behind them as the hours are turned. */
export function Sky({
  hour = 0,
  hours = 1,
  dark,
  className = '',
  children,
}: {
  hour?: number;
  hours?: number;
  dark?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div
      className={`tpk-sky${dark ? ' is-dark' : ''} ${className}`}
      style={{ '--late': hour / Math.max(1, hours - 1) } as CSSProperties}
    >
      <span className="tpk-orb" aria-hidden="true" />
      <span className="tpk-hills" aria-hidden="true" />
      <span className="tpk-mist" aria-hidden="true" />
      {children}
    </div>
  );
}

/** Three stamped summit seals shown when a day is cleared. */
export function SummitSeals({ small }: { small?: boolean }) {
  return (
    <span className={small ? 'tpk-reveal-seals' : 'tpk-seals'} aria-label="Three summit seals">
      {[1, 2, 3].map((n) => (
        <i
          key={n}
          className="tpk-seal"
          style={small ? { width: 20, height: 20, fontSize: 12 } : undefined}
        >
          ▲
        </i>
      ))}
    </span>
  );
}

/** The peaks drawn small for the TV and the results: the backs of the cards still standing. */
export function Mountains({ gone }: { gone: number }) {
  const step = 1;
  const tall = 1.4;
  const w = 0.94;
  return (
    <svg
      className="tpk-mini"
      viewBox={`-0.1 -0.1 10.2 ${3 * step + tall + 0.2}`}
      preserveAspectRatio="xMidYMax meet"
      role="img"
      aria-label={`${28 - bitsIn(gone)} cards standing`}
    >
      {SPOTS.map(({ row, x }, i) => {
        const at = { x: x + (1 - w) / 2, y: row * step };
        return (
          <g
            key={i}
            className={`${isFree(gone, i) ? 'is-free' : ''}${gone & (1 << i) ? ' is-gone' : ''}`}
          >
            <rect className="tpk-mini__edge" {...at} width={w} height={tall} rx="0.08" />
            <rect x={at.x + 0.07} y={at.y + 0.07} width={w - 0.14} height={tall - 0.14} rx="0.04" />
          </g>
        );
      })}
    </svg>
  );
}
