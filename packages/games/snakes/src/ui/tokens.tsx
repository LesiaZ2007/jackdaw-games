'use client';

import { RollingDie } from '@jackdaw/ui';

/**
 * Carved ivory/boxwood die with inset dark bevel and recessed pips, thrown when a new roll arrives.
 * (No white box with a ring; disabled animation under prefers-reduced-motion.)
 */
export function DieFace({
  value,
  size = 58,
  rollKey,
}: {
  value: number | null;
  size?: number | string;
  /** Incrementing key triggers the tumble animation when a roll arrives. */
  rollKey?: number;
}) {
  const pips: Record<number, [number, number][]> = {
    1: [[50, 50]],
    2: [
      [27, 27],
      [73, 73],
    ],
    3: [
      [27, 27],
      [50, 50],
      [73, 73],
    ],
    4: [
      [27, 27],
      [73, 27],
      [27, 73],
      [73, 73],
    ],
    5: [
      [27, 27],
      [73, 27],
      [50, 50],
      [27, 73],
      [73, 73],
    ],
    6: [
      [27, 23],
      [73, 23],
      [27, 50],
      [73, 50],
      [27, 77],
      [73, 77],
    ],
  };
  const shown = value && pips[value] ? value : 1;
  const face = (n: number) => (
    <svg
      viewBox="3 2 94 95"
      preserveAspectRatio="none"
      width="100%"
      height="100%"
      className="snkpt-die"
      aria-hidden="true"
    >
      {/* Turned wood/bone cube with flat bottom bevel */}
      <rect x="4" y="6" width="92" height="90" rx="14" fill="var(--snkpt-die-edge)" />
      <rect
        x="4"
        y="3"
        width="92"
        height="88"
        rx="14"
        fill="var(--snkpt-die-bg)"
        stroke="var(--snkpt-die-ink)"
        strokeWidth="3.5"
      />
      <rect
        x="10"
        y="9"
        width="80"
        height="76"
        rx="10"
        fill="none"
        stroke="var(--snkpt-die-edge)"
        strokeWidth="2"
        opacity="0.45"
      />
      {pips[n]!.map(([cx, cy], i) => (
        <g key={i}>
          <circle
            cx={cx}
            cy={cy - 1}
            r="9.8"
            fill={n === 1 && value ? 'var(--snkpt-accent)' : 'var(--snkpt-die-ink)'}
            opacity={value ? 1 : 0.35}
          />
          <circle cx={cx - 2} cy={cy - 3.2} r="2" fill="var(--snkpt-die-bg)" opacity="0.22" />
        </g>
      ))}
    </svg>
  );
  return (
    <span
      key={rollKey ?? 0}
      className="snkpt-die-wrap"
      style={{ width: size, height: size }}
      role="img"
      aria-label={value ? `Die showing ${value}` : 'Die ready to roll'}
    >
      {rollKey && value ? (
        <RollingDie value={value} face={face} roll={rollKey} ms={850} from={[2.4, -1.2]} />
      ) : (
        face(shown)
      )}
    </span>
  );
}
