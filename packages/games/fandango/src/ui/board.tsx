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

const SUN_SRC = '/games/fandango/sun.webp';
const MOON_SRC = '/games/fandango/moon.webp';

export function SunMark({ size, className }: { size?: number | string; className?: string }) {
  return (
    <img
      src={SUN_SRC}
      width={size}
      height={size}
      alt=""
      aria-hidden="true"
      draggable={false}
      className={`fd-mark fd-mark--sun${className ? ` ${className}` : ''}`}
    />
  );
}

export function MoonMark({ size, className }: { size?: number | string; className?: string }) {
  return (
    <img
      src={MOON_SRC}
      width={size}
      height={size}
      alt=""
      aria-hidden="true"
      draggable={false}
      className={`fd-mark fd-mark--moon${className ? ` ${className}` : ''}`}
    />
  );
}

/** A sun and a moon side by side, for moments and the finished card. */
export function PairMark({ size }: { size?: number | string }) {
  const side = typeof size === 'number' ? Math.round(size * 0.48) : undefined;
  return (
    <span
      className="fd-pair"
      aria-hidden="true"
      style={
        typeof size === 'number'
          ? { width: size, height: Math.round(size / 2) }
          : size
            ? { width: size }
            : undefined
      }
    >
      <SunMark size={side} />
      <MoonMark size={side} />
    </span>
  );
}

/** The mark after a tap: empty, then sun, then moon, then empty again. */
export const nextMark = (v: number) => (v + 1) % 3;

const WORD = ['empty', 'sun', 'moon'];

/**
 * The board. Tap a square for a sun, again for a moon, again to clear it. Squares that came
 * filled in can't be changed. Marks that break a rule are flagged. Read-only without `onCells`
 * (the TV, the results, anyone watching). `cells` are the player's marks; the puzzle's own are
 * added. When `showCounts` is true, balanced sun and moon counts sit in the right margin.
 */
export function Board({
  puzzle,
  cells,
  onCells,
  solved = false,
  showCounts = false,
  hint,
  label,
  className,
}: {
  puzzle: Puzzle;
  cells: readonly number[];
  onCells?: (next: number[]) => void;
  solved?: boolean;
  showCounts?: boolean;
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

  const rowCounts = showCounts
    ? Array.from({ length: size }, (_, r) => {
        let suns = 0;
        let moons = 0;
        for (let c = 0; c < size; c++) {
          const v = board[r * size + c];
          if (v === SUN) suns++;
          else if (v === MOON) moons++;
        }
        return { suns, moons };
      })
    : null;

  const gridEl = (
    <div
      className={`fd-frame${solved ? ' is-solved' : ''}${className ? ` ${className}-frame` : ''}`}
    >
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
            const bw = across ? 0.3 : 0.38;
            const bh = across ? 0.38 : 0.3;
            const k = 0.082;
            return (
              <g key={`${s.a}-${s.b}`} className="fd-sign">
                <rect
                  className="fd-sign__bridge"
                  x={x - bw / 2}
                  y={y - bh / 2}
                  width={bw}
                  height={bh}
                  rx={0.03}
                />
                {s.same ? (
                  <path d={`M${x - k} ${y - 0.036}h${2 * k}M${x - k} ${y + 0.036}h${2 * k}`} />
                ) : (
                  <path
                    d={`M${x - k * 0.78} ${y - k * 0.78}l${1.56 * k} ${1.56 * k}M${x + k * 0.78} ${y - k * 0.78}l${-1.56 * k} ${1.56 * k}`}
                  />
                )}
              </g>
            );
          })}
        </svg>
      </div>
      <span className="fd-corner fd-corner--tl" aria-hidden="true" />
      <span className="fd-corner fd-corner--tr" aria-hidden="true" />
      <span className="fd-corner fd-corner--bl" aria-hidden="true" />
      <span className="fd-corner fd-corner--br" aria-hidden="true" />
    </div>
  );

  if (!rowCounts) return gridEl;

  return (
    <div className={`fd-sheet${solved ? ' is-solved' : ''}`} style={vars({ '--n': size })}>
      {gridEl}
      <ol className="fd-counts" aria-label="Balanced row counts">
        {rowCounts.map((rc, r) => (
          <li key={r} className="fd-count">
            <span className="fd-count__sun">{rc.suns}</span>
            <span className="fd-count__sep">/</span>
            <span className="fd-count__moon">{rc.moons}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
