import type { CSSProperties } from 'react';
import { SIZE, STAR_POINTS, colOf, rowOf, type Color } from '../board';

/** A pearl in flat print: its body, two bands of nacre along the shaded side, and a light. */
export function Pearl({ v, tint = 0 }: { v: Color; tint?: number }) {
  return (
    <svg
      viewBox="0 0 50 50"
      className="rnj-pearl"
      data-pearl={v === 1 ? 'black' : 'white'}
      data-tint={tint % 3}
      aria-hidden="true"
    >
      <circle cx="25" cy="25" r="23" className="rnj-body" />
      <path d="M45.5 14.6A23 23 0 1 1 7.4 39.8A29 29 0 0 0 45.5 14.6Z" className="rnj-nacre" />
      <path d="M47.6 20.2A23 23 0 0 1 14 45.2A31 31 0 0 0 47.6 20.2Z" className="rnj-shade" />
      <ellipse
        cx="17"
        cy="15.5"
        rx="6.4"
        ry="4"
        transform="rotate(-38 17 15.5)"
        className="rnj-light"
      />
      <circle cx="25" cy="25" r="23" className="rnj-rim" />
    </svg>
  );
}

const at = (i: number) => ({ x: colOf(i) + 0.5, y: rowOf(i) + 0.5 });

/** One pearl's flame, after the ones the dragons chase on the cloth under the tray. */
export const FLAME =
  'M-.5 .2C-.78-.05-.7-.42-.44-.62C-.46-.4-.38-.32-.28-.3C-.36-.62-.16-.86.1-1.04C.04-.8.12-.66.24-.56C.3-.68.3-.78.27-.9C.56-.66.74-.3.56.06C.62.02.68-.04.72-.12C.78.3.42.62 0 .62C-.24.62-.42.44-.5 .2Z';

/**
 * Everything inlaid in the tray or lying on it under the pearls: the lines, the cords that string
 * a four or a five together, and the flames of a winning five.
 */
export function Inlay({
  threats,
  won,
  litAt,
}: {
  threats: number[][];
  /** The winning line, in the order the dragon passes it. */
  won?: number[];
  /** When the dragon passes each of its pearls, in ms. */
  litAt: number[];
}) {
  const cords = won ? [won] : threats;
  return (
    <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="rnj-inlay" aria-hidden="true">
      <g className="rnj-lines">
        {Array.from({ length: SIZE }, (_, j) => (
          <path key={j} d={`M0.5 ${j + 0.5}H${SIZE - 0.5}M${j + 0.5} 0.5V${SIZE - 0.5}`} />
        ))}
        <path d={`M0.32 0.32H${SIZE - 0.32}V${SIZE - 0.32}H0.32Z`} />
      </g>
      {STAR_POINTS.map((i) => (
        <path
          key={i}
          className="rnj-star"
          transform={`translate(${at(i).x} ${at(i).y})`}
          d="M0-.24C.1-.12.1-.1 0 0C-.1-.1-.1-.12 0-.24ZM0 .24C.1.12.1.1 0 0C-.1.1-.1.12 0 .24ZM-.24 0C-.12.1-.1.1 0 0C-.1-.1-.12-.1-.24 0ZM.24 0C.12.1.1.1 0 0C.1-.1.12-.1.24 0Z"
        />
      ))}
      {cords.map((line) => {
        const a = at(line[0]!);
        const b = at(line.at(-1)!);
        const far = Math.hypot(b.x - a.x, b.y - a.y);
        const dx = ((b.x - a.x) / far) * 0.62;
        const dy = ((b.y - a.y) / far) * 0.62;
        return (
          <g key={line.join()} className="rnj-cord">
            <path pathLength="1" d={`M${a.x - dx} ${a.y - dy}L${b.x + dx} ${b.y + dy}`} />
            <circle cx={a.x - dx} cy={a.y - dy} r="0.1" />
            <circle cx={b.x + dx} cy={b.y + dy} r="0.1" style={{ animationDelay: '0.38s' }} />
          </g>
        );
      })}
      {won?.map((i, k) => (
        <g key={i} transform={`translate(${at(i).x} ${at(i).y})`}>
          <g className="rnj-flame" style={{ '--lit': `${litAt[k]}ms` } as CSSProperties}>
            <g className="rnj-flicker">
              <path d={FLAME} />
              <path d={FLAME} transform="translate(0 .06) scale(.76)" />
            </g>
          </g>
        </g>
      ))}
    </svg>
  );
}
