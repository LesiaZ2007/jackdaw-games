'use client';

import type { CSSProperties } from 'react';
import { REEL, type Line, type Symbol } from '../rules';

const art = (s: Symbol) => `/games/slots/s-${s}.webp`;
/** Which symbols pass by, and which sit above and below the line, are only for show. */
const passing = (pull: number, reel: number, i: number): Symbol =>
  REEL[(pull * 7 + reel * 11 + i * 5) % REEL.length]!;

export function Symbols({ line, dim }: { line: Line; dim?: boolean }) {
  return (
    <span className="slt-mini" data-dim={dim || undefined} aria-label={line.join(', ')} role="img">
      {line.map((s, i) => (
        <img key={i} src={art(s)} alt="" />
      ))}
    </span>
  );
}

export const SPIN_MS = 1900;

/** The elephant clock with a reel behind each arch. A new `pull` sets them turning. */
export function Machine({
  line,
  pull,
  win,
  children,
}: {
  line: Line | null;
  /** Counts pulls; the reels turn when it goes up. */
  pull: number;
  /** The reels have stopped on something that pays. */
  win?: boolean;
  children?: React.ReactNode;
}) {
  const now: Line = line ?? ['bird', 'elephant', 'dragon'];
  return (
    <div className="slt-machine" data-win={win || undefined}>
      <img
        key={`b${pull}`}
        className="slt-bird"
        src={art('bird')}
        alt=""
        data-turn={pull || undefined}
      />
      <div
        className="slt-reels"
        role="img"
        aria-label={line ? `Reels: ${line.join(', ')}` : 'Reels'}
      >
        {now.map((s, r) => {
          const n = 10 + r * 5;
          const strip = [
            passing(pull, r, 1),
            s,
            passing(pull, r, 2),
            ...Array.from({ length: n }, (_, i) => passing(pull, r, i + 3)),
          ];
          return (
            <div key={r} className="slt-reel">
              <div
                key={pull}
                className="slt-strip"
                data-turn={pull || undefined}
                style={{ '--n': n, '--r': r } as CSSProperties}
              >
                {strip.map((x, i) => (
                  <img key={i} src={art(x)} alt="" data-line={i === 1 || undefined} />
                ))}
              </div>
            </div>
          );
        })}
      </div>
      <img className="slt-elephant" src="/games/slots/elephant.webp" alt="" />
      <img className="slt-tower" src="/games/slots/tower.webp" alt="" />
      {children}
    </div>
  );
}
