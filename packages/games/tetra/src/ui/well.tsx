'use client';

import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { cellsOf, type Kind } from '../sim';
import { fitCanvas, loadGlass, paintWell } from './paint';

/** Rows of the window behind that are lit: one for every two rows cleared, round and round. */
export function litRows(lines: number): number {
  return lines === 0 ? 0 : ((lines - 1) % 40) / 2 + 0.5;
}

/** A well that repaints when its panes change: other players' wells, and the TV's. */
export function Well({
  well,
  dim,
  lines = 0,
  label,
  className,
}: {
  well: string;
  dim?: boolean;
  lines?: number;
  label: string;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const paint = () =>
      paintWell(c, well, fitCanvas(c), { dim: Boolean(dim), lit: litRows(lines) });
    paint();
    const ro = new ResizeObserver(paint);
    ro.observe(c);
    const off = loadGlass(paint);
    return () => {
      ro.disconnect();
      off();
    };
  }, [well, dim, lines]);
  return <canvas ref={ref} className={className ?? 'ttr-well'} role="img" aria-label={label} />;
}

/**
 * The stone window a well stands in: a four-centred arch over the two rows where glass appears,
 * a sill, and in the left jamb a red block for every row of rubble that player is owed. Its size
 * comes from `--cell`, set by whatever holds it.
 */
export function Lancet({
  owing = 0,
  high,
  className,
  children,
}: {
  owing?: number;
  /** The glass is near the top. */
  high?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={`ttr-win${className ? ` ${className}` : ''}`} data-high={high || undefined}>
      <div className="ttr-win__light">
        {children}
        <svg
          className="ttr-win__head"
          viewBox="0 0 100 20"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            className="ttr-win__spandrel"
            d="M-1 21V-1H101V21C101 9 84 4.5 50 0C16 4.5-1 9-1 21Z"
          />
          <path className="ttr-win__rib" d="M0 20C0 9 16 4.5 50 .6C84 4.5 100 9 100 20" />
        </svg>
      </div>
      <span
        className="ttr-owe"
        style={{ '--n': Math.min(20, owing) } as CSSProperties}
        role={owing > 0 ? 'img' : undefined}
        aria-label={owing > 0 ? `${owing} rows of rubble owed` : undefined}
      />
    </div>
  );
}

/** True when the glass has reached the top six rows. */
export const isHigh = (well: string) => /[^.]/.test(well.slice(0, 80));

const NAMES: Record<Kind, string> = {
  I: 'Bar',
  J: 'Left hook',
  L: 'Right hook',
  O: 'Square',
  S: 'Right step',
  T: 'Tee',
  Z: 'Left step',
};
const ROW = 'IJLOSTZ';

/** One shape, drawn small from the same glass (hold and next). */
export function Shape({ kind, faded }: { kind: Kind | null; faded?: boolean }) {
  if (!kind) return <span className="ttr-shape ttr-shape--empty" aria-hidden="true" />;
  const cells = cellsOf(kind, 0);
  const xs = cells.map(([x]) => x);
  const ys = cells.map(([, y]) => y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const w = Math.max(...xs) - minX + 1;
  const h = Math.max(...ys) - minY + 1;
  return (
    <span
      className={`ttr-shape${faded ? ' ttr-shape--faded' : ''}`}
      role="img"
      aria-label={NAMES[kind]}
    >
      {cells.map(([x, y], i) => (
        <i
          key={`${x}-${y}`}
          style={{
            left: `${((4 - w) / 2 + x - minX) * 25}%`,
            top: `${((2 - h) / 2 + y - minY) * 50}%`,
            backgroundPosition: `${(i / 3) * 100}% ${(ROW.indexOf(kind) / 7) * 100}%`,
          }}
        />
      ))}
    </span>
  );
}
