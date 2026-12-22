import type { CSSProperties, ReactNode } from 'react';

/** A classic Minesweeper flag: mast, pedestal, and triangular pennant. */
export const Flag = ({ wrong }: { wrong?: boolean }) => (
  <svg className={`snd-flag${wrong ? ' is-wrong' : ''}`} viewBox="0 0 24 24" aria-hidden="true">
    <path className="snd-flag__pole" d="M8 4v15M5 19h10" />
    <path className="snd-flag__cloth" d="M8 4.5l10.5 4.2L8 13z" />
    {wrong && <path className="snd-flag__x" d="M4 4l16 16M20 4L4 20" />}
  </svg>
);

/** A classic pronged naval mine. */
export const Mine = () => (
  <svg className="snd-mine" viewBox="-12 -12 24 24" aria-hidden="true">
    {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
      <path key={a} d="M-1.3-5.8h2.6v-3.5a1.3 1.3 0 0 0-2.6 0z" transform={`rotate(${a})`} />
    ))}
    <circle r="6.6" />
    <circle className="snd-mine__dot" cx="-2.2" cy="-2.2" r="1.4" />
  </svg>
);

/** A small ship hull silhouette for the lives counter and TV progress track. */
export const Ship = ({ sunk }: { sunk?: boolean }) => (
  <svg className={`snd-ship${sunk ? ' is-sunk' : ''}`} viewBox="0 0 40 16" aria-hidden="true">
    <path d="M1 3.2Q1 1 4 1H24Q34 2 39.4 8 34 14 24 15H4Q1 15 1 12.8Z" />
    <path className="snd-ship__deck" d="M7 5h8v6H7zM19 4.4h5v7.2h-5z" />
  </svg>
);

export function Chart({
  cols,
  rows,
  turned,
  children,
  label,
}: {
  cols: number;
  rows: number;
  turned?: boolean;
  children?: ReactNode;
  label?: string;
}) {
  const w = turned ? rows : cols;
  const h = turned ? cols : rows;
  return (
    <div
      className="snd-chart"
      style={{ '--cols': w, '--rows': h } as CSSProperties}
      role="group"
      aria-label={label}
    >
      {children}
    </div>
  );
}
