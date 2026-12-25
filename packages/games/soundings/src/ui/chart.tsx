import type { CSSProperties, ReactNode } from 'react';

/** A pennant on a mast, stuck in a little heap of sand. `planted` drops it in; it flies while up. */
export const Flag = ({ wrong, planted }: { wrong?: boolean; planted?: boolean }) => (
  <svg
    className={`snd-flag${wrong ? ' is-wrong' : ''}${planted ? ' is-planted' : ''}`}
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <path className="snd-flag__pole" d="M8 3v17" />
    <path
      className="snd-flag__cloth"
      d="M8 3.500C11 2 13.500 6 19.500 6.800 15 8.500 12 14 8 12.800Z"
    />
    <path className="snd-flag__heap" d="M2.500 21.500Q5 17 8 17.500T14.500 21.500Z" />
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
  sea,
  children,
  label,
}: {
  cols: number;
  rows: number;
  turned?: boolean;
  /** The drawn chart under the squares. */
  sea?: ReactNode;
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
      {sea}
      {children}
    </div>
  );
}
