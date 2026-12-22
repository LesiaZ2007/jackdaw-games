'use client';

import { createContext, type CSSProperties } from 'react';
import { DEFAULT_HOUSE, cardOf, isJoker, isRed, type House, type Suit } from '../cards';

/** The house rules in force, for scoring the revealed hands. Screens provide it. */
export function numbered(text: string) {
  return text.split(/(\d+)/).map((part, index) =>
    index % 2 ? (
      <span className="cmb-number" key={index}>
        {part}
      </span>
    ) : (
      part
    ),
  );
}

export const HouseContext = createContext<House>(DEFAULT_HOUSE);

const RANK = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'] as const;
export const rankOf = (id: number) => (isJoker(id) ? 'Jk' : RANK[cardOf(id).rank - 1]!);

/** One plain suit, drawn flat in currentColor on a 24-unit square. */
const SUIT_PATH: Record<Suit, string> = {
  H: 'M12 21.5C5 16 2.5 12 2.5 8.3A5.3 5.3 0 0 1 12 5.6 5.3 5.3 0 0 1 21.5 8.3C21.5 12 19 16 12 21.5Z',
  D: 'M12 2.5L20 12 12 21.5 4 12Z',
  S: 'M12 2.5C17 8 21 11 21 14.6A4.6 4.6 0 0 1 13.2 18c.1 1.8.7 2.8 1.8 3.5H9c1.1-.7 1.7-1.7 1.8-3.5A4.6 4.6 0 0 1 3 14.6C3 11 7 8 12 2.5Z',
  C: 'M12 2.4a4.3 4.3 0 0 1 3.4 6.9 4.3 4.3 0 1 1-1.2 7.4c.1 1.9.7 3.2 1.9 4.8H7.9c1.2-1.6 1.8-2.9 1.9-4.8a4.3 4.3 0 1 1-1.2-7.4A4.3 4.3 0 0 1 12 2.4Z',
};

export function SuitMark({ suit, className }: { suit: Suit; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={SUIT_PATH[suit]} fill="currentColor" />
    </svg>
  );
}

/** The watching eye of a peek or a spy, in a small rubber-stamp ring. */
export function EyeMark({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path
        d="M2 12c3-5 6.5-7.5 10-7.5S19 7 22 12c-3 5-6.5 7.5-10 7.5S5 17 2 12Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12" r="3.4" fill="currentColor" />
    </svg>
  );
}

/** A joker's one large mark: a plain five-point star. */
export function StarMark({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path
        d="M12 2.5l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8-6.1-3.4-6.1 3.4 1.4-6.8L2.2 9.6l6.9-.8z"
        fill="currentColor"
      />
    </svg>
  );
}

function LockMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M6 10.5h12v10H6z" fill="currentColor" />
      <path
        d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
      />
    </svg>
  );
}

export interface CardProps {
  /** The face to draw when it is turned up. Leave it out for a card you can't see. */
  id?: number | null;
  /** Turned face up. */
  up?: boolean;
  /** Its width, as any CSS length. */
  w?: string;
  /** A card you know, noted on its back as a small chip. */
  note?: number | null;
  /** A rubber-stamped eye over the card, with the words for screen readers. */
  eye?: string;
  /** A caller's card: locked. */
  lock?: boolean;
  /** A legal target. */
  can?: boolean;
  /** The one you've picked. */
  picked?: boolean;
  slotKey?: string;
  className?: string;
  style?: CSSProperties;
  onClick?: () => void;
  disabled?: boolean;
  label?: string;
}

/** All backs share the same cut of velvet, regardless of the card underneath. */
export function GameCard({
  id,
  up = false,
  w,
  note,
  eye,
  lock,
  can,
  picked,
  slotKey,
  className,
  style,
  onClick,
  disabled,
  label,
}: CardProps) {
  const known = id !== undefined && id !== null;
  const c = known ? cardOf(id) : null;
  const classes = [
    'cmb-card',
    up && known && 'is-up',
    known && isRed(id) && 'cmb-card--red',
    can && 'cmb-card--can',
    picked && 'cmb-card--picked',
    className,
  ]
    .filter(Boolean)
    .join(' ');
  const vars = {
    ...(w ? { '--w': w } : {}),
    ...style,
  } as CSSProperties;
  const inner = (
    <>
      <span className="cmb-card__in" aria-hidden="true">
        <span className="cmb-card__back">
          {note !== undefined && note !== null && (
            <span className={`cmb-note${isRed(note) ? ' cmb-note--red' : ''}`}>
              {rankOf(note)}
              {!isJoker(note) && <SuitMark suit={cardOf(note).suit} />}
            </span>
          )}
        </span>
        {known && c && (
          <span className="cmb-card__face">
            <span className="cmb-card__corner">
              <b>{rankOf(id)}</b>
            </span>
            {isJoker(id) ? (
              <StarMark className="cmb-card__big" />
            ) : (
              <SuitMark suit={c.suit} className="cmb-card__big" />
            )}
          </span>
        )}
      </span>
      {eye && (
        <span className="cmb-card__eye" title={eye} aria-hidden="true">
          <EyeMark />
        </span>
      )}
      {lock && (
        <span className="cmb-card__lock" aria-hidden="true">
          <LockMark />
        </span>
      )}
    </>
  );
  const data = slotKey ? { 'data-cmb-slot': slotKey } : {};
  if (onClick) {
    return (
      <button
        type="button"
        className={classes}
        style={vars}
        onClick={onClick}
        disabled={disabled}
        aria-label={label}
        {...data}
      >
        {inner}
      </button>
    );
  }
  return (
    <span className={classes} style={vars} role="img" aria-label={label} {...data}>
      {inner}
    </span>
  );
}
