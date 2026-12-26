'use client';

import {
  STONES,
  transformCells,
  pieceBounds,
  PIECE_BY_ID,
  type Coord,
  type StoneId,
} from '../pieces';

export const stoneInfo = (id: StoneId) => STONES.find((s) => s.id === id) ?? STONES[0];

/** Each stone's own inlay, drawn once per square, so color is never the only cue. */
function Inlay({ stone }: { stone: StoneId }) {
  if (stone === 'porphyry') return <path d="M.5 .16 .84 .5 .5 .84 .16 .5Z" className="is-lit" />;
  if (stone === 'serpentine')
    return (
      <>
        <path d="M0 0H1L0 1Z" className="is-lit" />
        <path d="M.5 .5H1V1Z" className="is-lit" />
      </>
    );
  if (stone === 'ochre')
    return (
      <>
        <circle cx=".5" cy=".5" r=".3" className="is-lit" />
        <circle cx=".5" cy=".5" r=".13" className="is-base" />
      </>
    );
  return <path d="M0 .18H1V.38H0ZM0 .64H1V.84H0Z" className="is-lit" />;
}

/** Cells of one stone, joined into solid slabs: inlay inside, a dark cut line only around the edge. */
function Slabs({
  cells,
  stone,
  className = '',
}: {
  cells: readonly Coord[];
  stone: StoneId;
  className?: string;
}) {
  return (
    <g className={`crnst-slab crnst-slab--${stone} ${className}`}>
      {cells.map(([x, y]) => (
        <g key={coordKey(x, y)} transform={`translate(${x} ${y})`}>
          <rect width="1.01" height="1.01" className="is-base" />
          <Inlay stone={stone} />
        </g>
      ))}
      <Outline cells={cells} className="crnst-slab__edge" />
    </g>
  );
}

/** Small stone swatch showing both color and its inlay. */
export function StoneSwatch({ stone }: { stone: StoneId }) {
  return (
    <svg
      className="crnst-swatch"
      viewBox="-.06 -.06 1.12 1.12"
      role="img"
      aria-label={stoneInfo(stone).name}
    >
      <Slabs cells={[[0, 0]]} stone={stone} />
    </svg>
  );
}

/** One piece from the tray, all drawn to the same scale. The long five may stick out a little. */
export function PieceGlyph({ pieceId, stone }: { pieceId: string; stone: StoneId }) {
  const def = PIECE_BY_ID[pieceId];
  if (!def) return null;
  let cells = transformCells(def.cells, 0, false);
  if (pieceBounds(cells).height > pieceBounds(cells).width)
    cells = transformCells(def.cells, 1, false);
  const { width, height } = pieceBounds(cells);
  return (
    <svg viewBox={`${(width - 4.2) / 2} ${(height - 3.2) / 2} 4.2 3.2`} aria-hidden="true">
      <Slabs cells={cells} stone={stone} />
    </svg>
  );
}

/** Rotate 90° clockwise icon. */
export function RotateIcon() {
  return (
    <svg viewBox="0 0 24 24" width={22} height={22} aria-hidden="true">
      <path
        d="M17.5 8A7 7 0 1 0 19 13M17.5 4v4.5H13"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="square"
      />
    </svg>
  );
}

/** Mirror horizontally icon. */
export function FlipIcon() {
  return (
    <svg viewBox="0 0 24 24" width={22} height={22} aria-hidden="true">
      <path
        d="M12 3v18M8 7L4 12l4 5V7zM16 7l4 5-4 5V7z"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="miter"
      />
    </svg>
  );
}

export const coordKey = (x: number, y: number): string => `${x},${y}`;

/** The pavement: five roundels joined by bands, as on a medieval inlaid church floor. */
function Pavement({ n }: { n: number }) {
  const c = n / 2;
  const far = n * 0.27;
  const ring = (cx: number, cy: number, r: number, key: string) => (
    <g key={key}>
      <circle cx={cx} cy={cy} r={r} className="crnst-floor__disc" />
      <circle cx={cx} cy={cy} r={r} className="crnst-floor__band" />
      <circle cx={cx} cy={cy} r={r} className="crnst-floor__chips" />
      <circle cx={cx} cy={cy} r={r * 0.52} className="crnst-floor__eye" />
      <circle cx={cx} cy={cy} r={r * 0.52} className="crnst-floor__chips is-fine" />
    </g>
  );
  return (
    <g className="crnst-floor">
      <rect width={n} height={n} className="crnst-floor__marble" />
      <path
        d={`M${c} ${n * 0.04}L${n * 0.96} ${c} ${c} ${n * 0.96} ${n * 0.04} ${c}Z`}
        className="crnst-floor__band"
      />
      <path
        d={`M${c} ${n * 0.04}L${n * 0.96} ${c} ${c} ${n * 0.96} ${n * 0.04} ${c}Z`}
        className="crnst-floor__chips"
      />
      {ring(c - far, c - far, n * 0.17, 'nw')}
      {ring(c + far, c - far, n * 0.17, 'ne')}
      {ring(c - far, c + far, n * 0.17, 'sw')}
      {ring(c + far, c + far, n * 0.17, 'se')}
      {ring(c, c, n * 0.205, 'mid')}
      <path
        d={Array.from({ length: n - 1 }, (_, i) => `M${i + 1} 0V${n}M0 ${i + 1}H${n}`).join('')}
        className="crnst-floor__grid"
      />
    </g>
  );
}

export interface Ghost {
  cells: readonly Coord[];
  legal: boolean;
  stone: StoneId;
}

export function MarbleBoard({
  size,
  board,
  stones,
  starts,
  anchors,
  dot,
  ghost,
  last,
  label,
}: {
  size: number;
  board: readonly number[];
  stones: readonly StoneId[];
  starts?: readonly Coord[];
  anchors?: readonly Coord[];
  /** The stone those corners belong to. */
  dot?: StoneId;
  ghost?: Ghost | null;
  last?: readonly Coord[];
  label?: string;
}) {
  const laid = stones.map((_, seat) =>
    board.flatMap((o, i): Coord[] => (o === seat ? [[i % size, Math.floor(i / size)]] : [])),
  );
  return (
    <svg
      className="crnst-board"
      viewBox={`-.12 -.12 ${size + 0.24} ${size + 0.24}`}
      role="img"
      aria-label={
        label ??
        `The floor, ${size} by ${size}. ${stones.map((s, i) => `${stoneInfo(s).name}: ${laid[i]!.length} squares`).join(', ')}.`
      }
    >
      <Pavement n={size} />
      {starts?.map(([x, y], i) =>
        board[y * size + x] === -1 ? (
          <g key={i} className={`crnst-slab--${stones[i]}`}>
            <rect x={x + 0.14} y={y + 0.14} width=".72" height=".72" className="crnst-start" />
          </g>
        ) : null,
      )}
      {laid.map((cells, i) =>
        cells.length ? <Slabs key={i} cells={cells} stone={stones[i]!} /> : null,
      )}
      {last?.length ? <Outline cells={last} className="crnst-last" /> : null}
      {anchors?.map(([x, y]) => (
        <circle
          key={coordKey(x, y)}
          cx={x + 0.5}
          cy={y + 0.5}
          r=".21"
          className={`crnst-dot crnst-slab--${dot ?? stones[0]}`}
        />
      ))}
      {ghost && (
        <>
          <Slabs
            cells={ghost.cells}
            stone={ghost.stone}
            className={ghost.legal ? 'is-legal' : 'is-illegal'}
          />
          {!ghost.legal &&
            ghost.cells.map(([x, y]) => (
              <path
                key={coordKey(x, y)}
                d={`M${x + 0.2} ${y + 0.2}l.6 .6m0 -.6l-.6 .6`}
                className="crnst-cross"
              />
            ))}
        </>
      )}
    </svg>
  );
}

function Outline({ cells, className }: { cells: readonly Coord[]; className: string }) {
  const has = new Set(cells.map(([x, y]) => coordKey(x, y)));
  const d = cells
    .map(
      ([x, y]) =>
        (has.has(coordKey(x, y - 1)) ? '' : `M${x} ${y}h1`) +
        (has.has(coordKey(x, y + 1)) ? '' : `M${x} ${y + 1}h1`) +
        (has.has(coordKey(x - 1, y)) ? '' : `M${x} ${y}v1`) +
        (has.has(coordKey(x + 1, y)) ? '' : `M${x + 1} ${y}v1`),
    )
    .join('');
  return <path d={d} className={className} />;
}
