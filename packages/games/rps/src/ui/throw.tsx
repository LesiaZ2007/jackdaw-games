'use client';

import type { CSSProperties, ReactNode } from 'react';
import type { Pick } from '../rules';
import './ring.css';

export const THROW_NAME: Record<Pick, string> = {
  rock: 'Rock',
  paper: 'Paper',
  scissors: 'Scissors',
};

const ART_SRC: Record<Pick, string> = {
  rock: '/games/rps/rock.webp',
  paper: '/games/rps/paper.webp',
  scissors: '/games/rps/scissors.webp',
};

const line = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 3.6,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

/** The three throws as crisp compact line symbols, used on small controls and the rules triangle. */
const GLYPH: Record<Pick, ReactNode> = {
  rock: (
    <g {...line}>
      <path d="M9 44c-2-8 2-17 9-22 4-7 12-10 19-8 9 1 17 8 19 17 2 8-1 15-8 18-10 4-30 4-39-5z" />
      <path d="M17 40c6 1 11 4 14 9M37 15c-1 5 1 9 6 12" strokeWidth="2.8" />
    </g>
  ),
  paper: (
    <g {...line}>
      <path d="M17 7h21l10 10v40H17z" />
      <path d="M38 7v10h10M24 28h17M24 36h17M24 44h11" strokeWidth="3" />
    </g>
  ),
  scissors: (
    <g {...line}>
      <circle cx="17" cy="45" r="7" />
      <circle cx="17" cy="19" r="7" />
      <path d="M23 41L55 18M23 23l32 23" />
      <circle cx="35" cy="32" r="1.8" fill="currentColor" />
    </g>
  ),
};

export type DiscOutcome = 'win' | 'loss' | 'draw';

/** Engraved geometric reverse for hidden throws (no bird marks). */
function MatBack() {
  return (
    <svg viewBox="0 0 64 64" focusable="false" aria-hidden="true">
      <rect
        x="14"
        y="14"
        width="36"
        height="36"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        transform="rotate(45 32 32)"
      />
      <line x1="32" y1="10" x2="32" y2="54" stroke="currentColor" strokeWidth="1.5" opacity="0.7" />
      <line x1="10" y1="32" x2="54" y2="32" stroke="currentColor" strokeWidth="1.5" opacity="0.7" />
      <circle cx="32" cy="32" r="4" fill="currentColor" />
    </svg>
  );
}

/**
 * A throw token: uses the engraved French encyclopedia objects when `art` is true (larger wells,
 * revealed ring slots, TV result history) and compact line glyphs on small controls. Face-down
 * tokens stay private until the third beat turns them over together.
 */
export function ThrowDisc({
  pick,
  up = true,
  size,
  outcome,
  selected,
  art = false,
  className,
}: {
  pick?: Pick | null;
  up?: boolean;
  size?: number | string;
  outcome?: DiscOutcome | null;
  selected?: boolean;
  art?: boolean;
  className?: string;
}) {
  const down = !up || !pick;
  const cls = [
    'rps-disc',
    art && 'rps-disc--art',
    pick && `rps-disc--${pick}`,
    down && 'is-down',
    outcome && `rps-disc--${outcome}`,
    selected && 'is-selected',
    className,
  ]
    .filter(Boolean)
    .join(' ');
  const style =
    size === undefined
      ? undefined
      : ({ '--d': typeof size === 'number' ? `${size}px` : size } as CSSProperties);
  return (
    <span className={cls} style={style} aria-hidden="true">
      <span className="rps-disc__in">
        {pick && (
          <span className="rps-disc__face rps-disc__front">
            {art ? (
              <img src={ART_SRC[pick]} alt="" draggable={false} className="rps-disc__img" />
            ) : (
              <svg viewBox="0 0 64 64" focusable="false">
                {GLYPH[pick]}
              </svg>
            )}
          </span>
        )}
        <span className="rps-disc__face rps-disc__back">
          <MatBack />
        </span>
      </span>
    </span>
  );
}
