'use client';

import { useId, type CSSProperties, type ReactNode } from 'react';
import { bitsIn, isFree, SPOTS } from '../day';

export const NAMES = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const WORDS: Record<number, string> = { 1: 'ace', 11: 'jack', 12: 'queen', 13: 'king' };
export const say = (rank: number): string => WORDS[rank] ?? String(rank);

/** The two neighboring ranks (wrapping king to ace). */
export const neighbors = (rank: number): [number, number] => [
  rank === 1 ? 13 : rank - 1,
  rank === 13 ? 1 : rank + 1,
];

/** The silk behind the mountains, which goes from morning to dusk as the hours are turned. */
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
  card?: ReactNode;
  className?: string;
  children?: ReactNode;
}) {
  const late = Math.round((100 * hour) / Math.max(1, hours - 1));
  return (
    <div
      className={`tpk-sky${dark ? ' is-dark' : ''} ${className}`}
      style={{ '--late': `${late}%` } as CSSProperties}
    >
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

/** The mountains drawn small for the TV and the results: the painting, less the cards taken. */
export function Mountains({ gone }: { gone: number; hour?: number; hours?: number }) {
  const step = 1.1;
  const tall = 1.5;
  const w = 0.94;
  const id = useId();
  const tall4 = 3 * step + tall;
  return (
    <svg
      className="tpk-mini"
      viewBox={`0 0 10 ${3 * step + tall}`}
      preserveAspectRatio="xMidYMax meet"
      role="img"
      aria-label={`${28 - bitsIn(gone)} cards standing`}
    >
      <clipPath id={id}>
        {SPOTS.map(({ row, x }, i) =>
          gone & (1 << i) ? null : (
            <rect key={i} x={x + (1 - w) / 2} y={row * step} width={w} height={tall} rx="0.08" />
          ),
        )}
      </clipPath>
      <image
        href="/games/peaks/scroll.webp"
        width="10"
        height={tall4}
        preserveAspectRatio="xMidYMax slice"
        clipPath={`url(#${id})`}
      />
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
