'use client';

import { RollingDie } from '@jackdaw/ui';
import type { CSSProperties } from 'react';
import type { Dice, Point } from '../rules';

const PIPS: Record<number, [number, number][]> = {
  1: [[50, 50]],
  2: [
    [28, 28],
    [72, 72],
  ],
  3: [
    [26, 26],
    [50, 50],
    [74, 74],
  ],
  4: [
    [28, 28],
    [72, 28],
    [28, 72],
    [72, 72],
  ],
  5: [
    [27, 27],
    [73, 27],
    [50, 50],
    [27, 73],
    [73, 73],
  ],
  6: [
    [28, 24],
    [72, 24],
    [28, 50],
    [72, 50],
    [28, 76],
    [72, 76],
  ],
};

/** A bone die, cut a little unevenly like the ones on the painted table. */
export function Die({ n }: { n: number }) {
  return (
    <svg viewBox="0 0 100 100" className="crp-die" aria-hidden="true">
      <path d="M5 8 94 4 97 93 8 97Z" className="crp-die__bone" />
      {PIPS[n]!.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="8.500" />
      ))}
    </svg>
  );
}

export const ROLL_MS = 1500;

/** The painted table. New dice tumble out of the cup and come to rest on it. */
export function Hall({
  dice,
  roll,
  point,
  settled,
}: {
  dice: Dice | null;
  /** Counts rolls; the dice are thrown when it goes up. */
  roll: number;
  /** The point to show on the table, once the dice have stopped. */
  point: Point | null;
  settled: boolean;
}) {
  // Where they come to rest changes from roll to roll, always clear of each other and the cup.
  const at = (i: number): CSSProperties =>
    ({
      '--x': `${(i ? 55.5 : 39) + ((roll * 7 + i * 5) % 6)}%`,
      '--y': `${76.5 + ((roll * 5 + i * 9) % 9)}%`,
      '--a': `${((roll * 37 + i * 61) % 50) - 25}deg`,
      '--i': i,
    }) as CSSProperties;
  return (
    <div className="crp-hall">
      <img src="/games/craps/hall.webp" alt="" data-chips="house" />
      {dice && (
        <div
          className="crp-dice"
          role="img"
          aria-label={settled ? `Dice: ${dice[0]} and ${dice[1]}` : 'The dice are rolling'}
        >
          {dice.map((n, i) => (
            <span key={`${roll}-${i}`} style={at(i)}>
              <RollingDie
                value={n}
                face={(f) => <Die n={f} />}
                roll={roll}
                i={i}
                from={[0, 0]}
                ms={1200}
              />
            </span>
          ))}
        </div>
      )}
      <p className="crp-point" data-on={point !== null || undefined}>
        {point === null ? 'No point yet' : `Point ${point}`}
      </p>
    </div>
  );
}
