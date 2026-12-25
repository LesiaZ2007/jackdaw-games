'use client';

import { useEffect, useRef } from 'react';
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
