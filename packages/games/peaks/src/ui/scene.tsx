'use client';

import type { ReactNode } from 'react';
import { bitsIn, isFree, SPOTS } from '../day';

export const NAMES = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const WORDS: Record<number, string> = { 1: 'ace', 11: 'jack', 12: 'queen', 13: 'king' };
export const say = (rank: number): string => WORDS[rank] ?? String(rank);

/** The two neighboring ranks (wrapping king to ace). */
export const neighbors = (rank: number): [number, number] => [
  rank === 1 ? 13 : rank - 1,
  rank === 13 ? 1 : rank + 1,
];

/** Quiet ink-wash mountain scroll ground. */
export function Sky({
  dark,
  className = '',
  children,
}: {
  hour?: number;
  hours?: number;
  dark?: boolean;
  card?: ReactNode;
  className?: string;
  children?: ReactNode;
}) {
  return <div className={`tpk-sky${dark ? ' is-dark' : ''} ${className}`}>{children}</div>;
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

/** The mountains drawn small as flat tiles for TV and results. */
export function Mountains({ gone }: { gone: number; hour?: number; hours?: number }) {
  const step = 1.1;
  const tall = 1.5;
  const w = 0.88;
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
        const rx = x + (1 - w) / 2;
        return (
          <g key={i} className={`${free ? 'is-free' : ''}${gone & (1 << i) ? ' is-gone' : ''}`}>
            <rect x={rx} y={y} width={w} height={tall} rx="0.1" />
            {row === 0 && (
              <rect
                className="is-top-seal"
                x={rx + w - 0.22}
                y={y + 0.1}
                width="0.14"
                height="0.14"
              />
            )}
          </g>
        );
      })}
    </svg>
  );
}
