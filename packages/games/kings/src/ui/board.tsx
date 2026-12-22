'use client';

import { useRef, type CSSProperties, type PointerEvent } from 'react';
import { clashes, edges, ruledOut, type Mark } from '../marks';
import type { Puzzle } from '../puzzle';

const vars = (v: Record<string, string | number>) => v as CSSProperties;

/** A hint on the board: squares it's about, ringed, and squares that explain it, shaded. */
export interface BoardHint {
  cells: readonly number[];
  area: readonly number[];
  mistake?: boolean;
}

/**
 * The king is the cover's: a heavy K wearing a crown (the letter is from Bowlby One, SIL Open Font
 * License). `hollow` outlines it (a king not yet placed) and `gold` colors it (a finished set).
 */
export function KingMark({
  size,
  hollow = false,
  gold = false,
}: {
  size?: number | string;
  hollow?: boolean;
  gold?: boolean;
}) {
  return (
    <svg
      viewBox="0 0 32 32"
      width={size}
      height={size}
      aria-hidden="true"
      className={`kg-king${hollow ? ' is-hollow' : ''}${gold ? ' is-gold' : ''}`}
    >
      <path className="kg-king__crown" d="M6 2.2l4.6 3.6L16 .8l5.4 5 4.6-3.6-1.6 9.6H7.6z" />
      <path
        className="kg-king__k"
        d="M5.6 15.5 5.5 14.6Q5.5 14 5.7 13.8Q6 13.8 7 13.8Q8 13.8 8.8 13.8L10.6 13.8Q11.2 13.8 12.1 13.8Q13.1 13.8 13.4 14Q13.3 16.7 13.3 20.4L13.8 20.5Q14 20 14.5 19.2Q15 18.3 15.1 18.2L15.3 17.9Q15.3 17.8 15.7 17.1Q16.2 16.3 16.6 15.4Q17.1 14.4 17.6 13.9Q18.5 13.9 19.9 13.9Q21.2 13.9 23 13.9Q24.7 14 25.6 14Q21.9 19.6 20.3 21.8L20.6 22.2Q21.1 22.8 22.9 25.4Q24.8 28 25.6 29.1L25.9 29.6Q26.5 30.4 26.5 30.5Q26.5 30.6 26.4 30.7H26.3Q25.6 30.6 25.1 30.6Q24.7 30.6 23.9 30.7H18Q15.9 27.5 13.7 23.8Q13.6 24.7 13.4 28V28.1L13.4 30.6Q13.3 30.8 12 30.8L11.8 30.8H11L7.3 30.8H6.1Q5.7 30.8 5.5 30.6L5.5 30.5V28.9L5.5 27.1V20.9Z"
      />
    </svg>
  );
}

const name = (p: Puzzle, i: number) =>
  `Row ${Math.floor(i / p.size) + 1}, column ${(i % p.size) + 1}, color ${p.regions[i]! + 1}`;

/**
 * The printed board. Tap a square to cross it out, again for a king, again to clear it. Drag
 * from an empty square to cross out every empty square you pass (crossing from a crossed one
 * clears instead). Read-only without `onMarks` (the TV, results).
 */
export function Board({
  puzzle,
  marks,
  onMarks,
  auto = false,
  solved = false,
  hint,
  label,
  className,
}: {
  puzzle: Puzzle;
  marks: readonly Mark[];
  onMarks?: (next: Mark[]) => void;
  auto?: boolean;
  solved?: boolean;
  hint?: BoardHint | null;
  label: string;
  className?: string;
}) {
  const { size } = puzzle;
  const bad = clashes(puzzle, marks);
  const faint = auto ? ruledOut(puzzle, marks) : [];
  const drag = useRef<{ from: number; paint: Mark; moved: boolean; seen: Set<number> } | null>(
    null,
  );

  const cellAt = (e: PointerEvent) => {
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-cell]');
    return el && e.currentTarget.contains(el) ? Number(el.dataset.cell) : null;
  };

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (!onMarks || e.button > 0) return;
    const at = cellAt(e);
    if (at === null) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drag.current = { from: at, paint: marks[at] === 1 ? 0 : 1, moved: false, seen: new Set([at]) };
  };

  const move = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || !onMarks) return;
    const at = cellAt(e);
    if (at === null || d.seen.has(at)) return;
    const next = [...marks];
    const paint = (i: number) => {
      if (next[i] !== 2 && next[i] !== d.paint) next[i] = d.paint;
    };
    if (!d.moved) paint(d.from);
    d.moved = true;
    d.seen.add(at);
    paint(at);
    onMarks(next);
  };

  const up = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    drag.current = null;
    if (!d || !onMarks || d.moved) return;
    const at = cellAt(e) ?? d.from;
    if (at !== d.from) return;
    const next = [...marks];
    next[at] = ((next[at]! + 1) % 3) as Mark;
    onMarks(next);
  };

  return (
    <div
      className={`kg-board${solved ? ' is-solved' : ''}${onMarks ? ' is-live' : ''}${hint?.mistake ? ' is-mistake' : ''}${className ? ` ${className}` : ''}`}
      role="grid"
      aria-label={label}
      style={vars({ '--n': size })}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={() => (drag.current = null)}
    >
      {puzzle.regions.map((g, i) => {
        const e = edges(puzzle, i);
        const m = marks[i] ?? 0;
        const k = marks.slice(0, i).filter((x) => x === 2).length;
        return (
          <button
            key={i}
            type="button"
            data-cell={i}
            tabIndex={onMarks ? 0 : -1}
            disabled={!onMarks}
            aria-label={`${name(puzzle, i)}: ${m === 2 ? 'king' : m === 1 ? 'crossed out' : 'empty'}`}
            className={[
              'kg-cell',
              `kg-f${g % 10}`,
              e.t && 'kg-t',
              e.b && 'kg-b',
              e.l && 'kg-l',
              e.r && 'kg-r',
              bad.has(i) && 'is-bad',
              m === 0 && faint[i] && 'is-faint',
              hint?.cells.includes(i) && 'is-hint',
              hint?.area.includes(i) && 'is-area',
            ]
              .filter(Boolean)
              .join(' ')}
            style={vars({ '--fill': `var(--kg-r${g % 10})`, '--k': k })}
            onKeyDown={(ev) => {
              if (!onMarks || (ev.key !== 'Enter' && ev.key !== ' ')) return;
              ev.preventDefault();
              const next = [...marks];
              next[i] = ((next[i]! + 1) % 3) as Mark;
              onMarks(next);
            }}
          >
            {m === 2 ? (
              <KingMark size="82%" />
            ) : m === 1 || (auto && faint[i]) ? (
              <span className="kg-cross" aria-hidden="true" />
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
