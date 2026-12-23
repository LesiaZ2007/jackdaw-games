'use client';

import { pocketColor, WHEEL_ORDER } from '../rules';

export interface WheelProps {
  /** Landed pocket number (0..36) once betting closes, or null before the first spin. */
  pocket: number | null;
  /** Monotonic spin count driving the wheel rotation transition. */
  settledCount: number;
  /** True while actively spinning/settling after a result arrives. */
  spinning?: boolean;
  /** True once the wheel has come to rest, so the number may be shown. */
  landed: boolean;
  /** Player's relative standing on the wheel from 0 (last / bottom) to 1 (first / top). */
  myStanding?: number | null;
  className?: string;
}

const CX = 260;
const CY = 260;
const OUTER_R = 204;
const POCKET_OUT = 194;
const POCKET_IN = 148;
const HUB_R = 96;
const SLICE_DEG = 360 / WHEEL_ORDER.length;

function polar(r: number, deg: number): [number, number] {
  const rad = ((deg - 90) * Math.PI) / 180;
  return [CX + r * Math.cos(rad), CY + r * Math.sin(rad)];
}

function wedgePath(rIn: number, rOut: number, startDeg: number, endDeg: number): string {
  const [x1, y1] = polar(rOut, startDeg);
  const [x2, y2] = polar(rOut, endDeg);
  const [x3, y3] = polar(rIn, endDeg);
  const [x4, y4] = polar(rIn, startDeg);
  return `M${x1.toFixed(2)} ${y1.toFixed(2)}A${rOut} ${rOut} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}L${x3.toFixed(2)} ${y3.toFixed(2)}A${rIn} ${rIn} 0 0 0 ${x4.toFixed(2)} ${y4.toFixed(2)}Z`;
}

const FIGURES = [
  { pose: 'reign', deg: 0 },
  { pose: 'fall', deg: 90 },
  { pose: 'fallen', deg: 180 },
  { pose: 'rise', deg: 270 },
] as const;

/**
 * Illuminated-manuscript Wheel of Fortune with authentic single-zero European pocket order.
 * Fortune turns the wheel from the center; four crowned riders mark rising, reigning, falling, fallen.
 */
export function FortuneWheel({
  pocket,
  settledCount,
  spinning,
  landed,
  myStanding,
  className,
}: WheelProps) {
  const targetIdx = pocket !== null ? WHEEL_ORDER.indexOf(pocket) : 0;
  // Rotate wheel so target pocket centers directly under the top pointer (0 deg).
  // Add 3 full revolutions per spin count so each spin turns cleanly forward.
  const rotDeg =
    pocket !== null && settledCount > 0 ? settledCount * 1080 - targetIdx * SLICE_DEG : 0;

  // Map standing [0..1] to the four figure positions (bottom=0 -> 180°, left=0.33 -> 270°, top=1 -> 0°, right=0.66 -> 90°).
  const standSlot: 'reign' | 'fall' | 'fallen' | 'rise' | null =
    myStanding === null || myStanding === undefined
      ? null
      : myStanding >= 0.75
        ? 'reign'
        : myStanding >= 0.45
          ? 'rise'
          : myStanding >= 0.2
            ? 'fall'
            : 'fallen';

  const ballRadius = POCKET_IN + 10;
  const ariaPocket =
    pocket !== null && landed
      ? `Wheel of Fortune landed on ${pocket} (${pocketColor(pocket) === 'green' ? 'zero' : pocketColor(pocket)})`
      : 'Wheel of Fortune';

  return (
    <svg
      className={className ? `rlt-wheel ${className}` : 'rlt-wheel'}
      viewBox="-4 -4 528 528"
      role="img"
      aria-label={ariaPocket}
    >
      {/* Outer fixed timber & pewter rim */}
      <circle
        cx={CX}
        cy={CY}
        r={OUTER_R + 6}
        fill="var(--rlt-wood-dark)"
        stroke="var(--rlt-ink)"
        strokeWidth="3"
      />
      <circle
        cx={CX}
        cy={CY}
        r={OUTER_R}
        fill="var(--rlt-wood)"
        stroke="var(--rlt-brass)"
        strokeWidth="2"
      />

      {/* Rotating wheel body with 37 pockets in authentic European order */}
      <g
        className={`rlt-rotor${spinning ? ' is-spinning' : ''}`}
        style={{
          transformOrigin: `${CX}px ${CY}px`,
          transform: `rotate(${rotDeg.toFixed(2)}deg)`,
        }}
      >
        {WHEEL_ORDER.map((num, idx) => {
          const start = idx * SLICE_DEG - SLICE_DEG / 2;
          const end = start + SLICE_DEG;
          const mid = idx * SLICE_DEG;
          const color = pocketColor(num);
          const fill =
            color === 'green'
              ? 'var(--rlt-zero)'
              : color === 'red'
                ? 'var(--rlt-madder)'
                : 'var(--rlt-slate)';
          const [tx, ty] = polar(POCKET_IN + 29, mid);
          const active = landed && pocket === num && settledCount > 0;
          return (
            <g key={num}>
              <path
                d={wedgePath(POCKET_IN, POCKET_OUT, start, end)}
                fill={fill}
                stroke={active ? 'var(--rlt-ball)' : 'var(--rlt-fret)'}
                strokeWidth={active ? '2.4' : '1.1'}
              />
              <text
                x={tx.toFixed(1)}
                y={ty.toFixed(1)}
                textAnchor="middle"
                dominantBaseline="central"
                transform={`rotate(${mid.toFixed(2)} ${tx.toFixed(1)} ${ty.toFixed(1)})`}
                className="rlt-num"
              >
                {num}
              </text>
            </g>
          );
        })}

        <image
          href="/games/roulette/spokes.webp"
          x={CX - POCKET_IN}
          y={CY - POCKET_IN}
          width={POCKET_IN * 2}
          height={POCKET_IN * 2}
        />
        <circle cx={CX} cy={CY} r={POCKET_IN} className="rlt-ring" />
      </g>

      {/* Dame Fortune, who never turns with her wheel */}
      <image
        href="/games/roulette/fortune.webp"
        x={CX - HUB_R}
        y={CY - HUB_R}
        width={HUB_R * 2}
        height={HUB_R * 2}
      />

      {/* The four riders: rising, reigning, falling, fallen. Yours is ringed. */}
      {FIGURES.map(({ pose, deg }) => {
        const [x, y] = polar(OUTER_R + 24, deg);
        return (
          <g key={pose}>
            {standSlot === pose && <circle cx={x} cy={y} r="31" className="rlt-mine" />}
            <image
              href={`/games/roulette/${pose}.webp`}
              x={x - 32}
              y={y - 32}
              width="64"
              height="64"
            />
          </g>
        );
      })}

      {/* The pointer, just inside the rim */}
      <path
        d={`M${CX - 11} ${CY - OUTER_R - 3}L${CX + 11} ${CY - OUTER_R - 3}L${CX} ${CY - POCKET_OUT + 9}Z`}
        fill="var(--rlt-brass)"
        stroke="var(--rlt-ink)"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      {landed && pocket !== null && settledCount > 0 && (
        <circle
          cx={CX}
          cy={CY - ballRadius}
          r="7"
          fill="var(--rlt-ball)"
          stroke="var(--rlt-ink)"
          strokeWidth="2"
          className="rlt-ball"
        />
      )}
    </svg>
  );
}
