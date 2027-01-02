'use client';

import type { CSSProperties } from 'react';
import { cardName, cardOf, type Colour, type Face } from '../cards';

/** Skip: a ring struck through. Reverse: two arrows chasing round. */
function Mark({ face }: { face: Face }) {
  if (face === 'skip') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="8.2" fill="none" stroke="currentColor" strokeWidth="2.8" />
        <path d="M6.3 17.7L17.7 6.3" stroke="currentColor" strokeWidth="2.8" />
      </svg>
    );
  }
  if (face === 'rev') {
    return (
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.6"
      >
        <path d="M5 10a7 7 0 0 1 12.2-3.6" strokeLinecap="round" />
        <path d="M19 14a7 7 0 0 1-12.2 3.6" strokeLinecap="round" />
        <path d="M18.6 2.6l-.6 4.8-4.6-1.2" fill="none" strokeLinejoin="round" />
        <path d="M5.4 21.4l.6-4.8 4.6 1.2" fill="none" strokeLinejoin="round" />
      </svg>
    );
  }
  return null;
}

/** What's printed in the corners and the middle. */
function Index({ face }: { face: Face }) {
  if (face === 'skip' || face === 'rev') return <Mark face={face} />;
  if (face === 'draw2') return <>+2</>;
  if (face === 'wild4') return <>+4</>;
  if (face === 'wild') return <>W</>;
  return <span className={face === '6' || face === '9' ? 'uno-under' : undefined}>{face}</span>;
}

/**
 * A printed card: white border, its color, and the number or mark in a tilted white oval and
 * small in the corners. A wild is black with an oval in all four colors. Face down it shows the
 * game's name on a red oval. `w` is its width.
 */
export function GameCard({
  id,
  w,
  down = false,
  /** Called color, shown on a wild that's been played. */
  called,
  can,
  dim,
  className,
  style,
  onClick,
  label,
}: {
  id?: number;
  w?: string;
  down?: boolean;
  called?: Colour | null;
  can?: boolean;
  dim?: boolean;
  className?: string;
  style?: CSSProperties;
  onClick?: () => void;
  label?: string;
}) {
  const vars = { ...(w ? { '--w': w } : {}), ...style } as CSSProperties;
  if (down || id === undefined) {
    return (
      <span
        className={['uno-card uno-card--back', className].filter(Boolean).join(' ')}
        style={vars}
        role="img"
        aria-label={label ?? 'A face-down card'}
      >
        <span className="uno-card__field">
          <span className="uno-card__oval" aria-hidden="true" />
          <span className="uno-card__name" aria-hidden="true">
            UNO
          </span>
        </span>
      </span>
    );
  }
  const c = cardOf(id);
  const wild = c.colour === null;
  const classes = [
    'uno-card',
    `uno-card--${c.colour ?? 'w'}`,
    wild && called && `uno-card--called-${called}`,
    can && 'uno-card--can',
    dim && 'uno-card--dim',
    className,
  ]
    .filter(Boolean)
    .join(' ');
  const inner = (
    <>
      <span className="uno-card__field">
        <span className="uno-card__corner" aria-hidden="true">
          <Index face={c.face} />
        </span>
        <span
          className={wild ? 'uno-card__oval uno-card__oval--wild' : 'uno-card__oval'}
          aria-hidden="true"
        >
          {wild && [0, 1, 2, 3].map((k) => <i key={k} />)}
        </span>
        <span
          className={c.face === 'draw2' ? 'uno-card__big uno-card__big--two' : 'uno-card__big'}
          aria-hidden="true"
        >
          {c.face === 'wild' ? null : <Index face={c.face} />}
        </span>
        <span className="uno-card__corner uno-card__corner--end" aria-hidden="true">
          <Index face={c.face} />
        </span>
      </span>
    </>
  );
  const name = label ?? cardName(id);
  if (onClick) {
    return (
      <button type="button" className={classes} style={vars} onClick={onClick} aria-label={name}>
        {inner}
      </button>
    );
  }
  return (
    <span className={classes} style={vars} role="img" aria-label={name}>
      {inner}
    </span>
  );
}

/** A small round swatch in a color, for the color picker and the color in play. */
export function Swatch({ colour }: { colour: Colour }) {
  return <span className={`uno-swatch uno-swatch--${colour}`} aria-hidden="true" />;
}
