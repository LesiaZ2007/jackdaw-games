'use client';

import type { CSSProperties } from 'react';
import { faults, MOON, SUN, type Puzzle } from '../puzzle';

const vars = (v: Record<string, string | number>) => v as CSSProperties;

/** A hint on the board: squares it's about, ringed, and squares that explain it, shaded. */
export interface BoardHint {
  cells: readonly number[];
  area: readonly number[];
  mistake?: boolean;
}

/** The cover's sun: one flat disc. */
const SunArt = () => <circle className="fd-sun" cx="16" cy="16" r="13" />;

/** The cover's moon: a crescent as big as the sun, open to the right. */
const MoonArt = () => (
  <path className="fd-moon" d="M22.4 4.7A13 13 0 1 0 22.4 27.3 13.6 13.6 0 0 1 22.4 4.7z" />
);

export function SunMark({ size }: { size?: number | string }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
      <SunArt />
    </svg>
  );
}

export function MoonMark({ size }: { size?: number | string }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
      <MoonArt />
    </svg>
  );
}

/** A sun and a moon side by side, for moments and the finished card. */
export function PairMark({ size }: { size?: number | string }) {
  return (
    <svg
      viewBox="0 0 64 32"
      width={size}
      height={typeof size === 'number' ? size / 2 : size}
      aria-hidden="true"
      className="fd-pair"
    >
      <SunArt />
      <g transform="translate(32 0)">
        <MoonArt />
      </g>
    </svg>
  );
}

/** The mark after a tap: empty, then sun, then moon, then empty again. */
export const nextMark = (v: number) => (v + 1) % 3;

const WORD = ['empty', 'sun', 'moon'];

/**
 * The board. Tap a square for a sun, again for a moon, again to clear it. Squares that came
 * filled in can't be changed. Marks that break a rule turn red. Read-only without `onCells` (the
 * TV, the results, anyone watching). `cells` are the player's marks; the puzzle's own are added.
 */
export function Board({
  puzzle,
  cells,
  onCells,
  solved = false,
  hint,
  label,
  className,
}: {
  puzzle: Puzzle;
  cells: readonly number[];
  onCells?: (next: number[]) => void;
  solved?: boolean;
  hint?: BoardHint | null;
  label: string;
  className?: string;
}) {
  const { size } = puzzle;
  const board = puzzle.given.map((g, i) => g || cells[i] || 0);
  const bad = faults(puzzle, board);
  const signsAt = (i: number) =>
    puzzle.signs.flatMap((s) => {
      if (s.a !== i && s.b !== i) return [];
      const other = s.a === i ? s.b : s.a;
      const side =
        other === i - size
          ? 'above'
          : other === i + size
            ? 'below'
            : other === i - 1
              ? 'left'
              : 'right';
      return [`${s.same ? '=' : '×'} ${side}`];
    });

  const tap = (i: number) => {
    if (!onCells || puzzle.given[i]) return;
    const next = puzzle.given.map((g, k) => (g ? 0 : (cells[k] ?? 0)));
    next[i] = nextMark(next[i]!);
    onCells(next);
  };

  return (
    <div
      className={`fd-board${solved ? ' is-solved' : ''}${onCells ? ' is-live' : ''}${hint?.mistake ? ' is-mistake' : ''}${className ? ` ${className}` : ''}`}
      role="grid"
      aria-label={label}
      style={vars({ '--n': size })}
    >
      {board.map((v, i) => {
        const given = !!puzzle.given[i];
        const name = [
          `Row ${Math.floor(i / size) + 1}, column ${(i % size) + 1}`,
          ...signsAt(i),
        ].join(', ');
        return (
          <button
            key={i}
            type="button"
            data-cell={i}
            tabIndex={onCells && !given ? 0 : -1}
            disabled={!onCells || given}
            aria-label={`${name}: ${WORD[v]}${given ? ', given' : ''}`}
            className={`fd-cell${v === SUN ? ' is-sun' : v === MOON ? ' is-moon' : ''}${given ? ' is-given' : ''}${bad.has(i) ? ' is-bad' : ''}${hint?.cells.includes(i) ? ' is-hint' : ''}${hint?.area.includes(i) ? ' is-area' : ''}`}
            style={vars({ '--i': i })}
            onClick={() => tap(i)}
          >
            {v === SUN && <SunMark />}
            {v === MOON && <MoonMark />}
          </button>
        );
      })}
      <svg className="fd-ink" viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        {puzzle.signs.map((s) => {
          const r = Math.floor(s.a / size);
          const c = s.a % size;
          const across = s.b === s.a + 1;
          const x = across ? c + 1 : c + 0.5;
          const y = across ? r + 0.5 : r + 1;
          const k = 0.085;
          return (
            <g key={`${s.a}-${s.b}`} className="fd-sign">
              <circle cx={x} cy={y} r={0.19} />
              {s.same ? (
                <path d={`M${x - k} ${y - 0.035}h${2 * k}M${x - k} ${y + 0.035}h${2 * k}`} />
              ) : (
                <path
                  d={`M${x - k * 0.8} ${y - k * 0.8}l${1.6 * k} ${1.6 * k}M${x + k * 0.8} ${y - k * 0.8}l${-1.6 * k} ${1.6 * k}`}
                />
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
