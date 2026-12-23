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
  /** Where this player's chips put them, from 0 (last) to 1 (first); null marks nobody. */
  myStanding?: number | null;
  className?: string;
}

const CX = 300;
const CY = 300;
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

/**
 * The six riders of the Hortus Deliciarum's wheel, where the painter put them: [x, y, width,
 * height], then the middle of the head, which wears the ring when the rider is you.
 */
const RIDERS = {
  climb: [71.5, 103.2, 107.1, 149.7, 108, 123.3],
  hang: [69, 339.8, 95.8, 142.6, 83.1, 365.8],
  fall: [413.3, 103.3, 142.1, 142.6, 523.9, 128.3],
  drop: [449.2, 337, 80, 168.2, 514.3, 466.2],
  fallen: [262.1, 478.1, 93.2, 126.1, 307.7, 579.2],
  reign: [220.2, -72.5, 160.1, 168.9, 300.8, -44.3],
} as const;
type Rider = keyof typeof RIDERS;

/** The richest reigns, the next still climb, then come the ones losing their hold. */
const riderFor = (standing: number): Rider =>
  standing >= 0.95
    ? 'reign'
    : standing >= 0.7
      ? 'climb'
      : standing >= 0.5
        ? 'fall'
        : standing >= 0.3
          ? 'hang'
          : standing > 0.05
            ? 'drop'
            : 'fallen';

const SPOKES = [0, 60, 120, 180, 240, 300];

/**
 * Illuminated-manuscript Wheel of Fortune with authentic single-zero European pocket order.
 * Fortune turns the wheel from the center; six riders climb it, reign over it and fall from it.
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

  const mine = myStanding === null || myStanding === undefined ? null : riderFor(myStanding);

  const ballRadius = POCKET_IN + 10;
  const ariaPocket =
    pocket !== null && landed
      ? `Wheel of Fortune landed on ${pocket} (${pocketColor(pocket) === 'green' ? 'zero' : pocketColor(pocket)})`
      : 'Wheel of Fortune';

  return (
    <svg
      className={className ? `rlt-wheel ${className}` : 'rlt-wheel'}
      viewBox="54 -78 512 692"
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

        <circle cx={CX} cy={CY} r={POCKET_IN} className="rlt-well" />
        {SPOKES.map((deg) => (
          <g key={deg} transform={`rotate(${deg} ${CX} ${CY})`} className="rlt-spoke">
            <rect x={CX - 6} y={CY - POCKET_IN} width="12" height={POCKET_IN} />
            <path d={`M${CX + 2.5} ${CY - POCKET_IN}V${CY}`} />
          </g>
        ))}
        <circle cx={CX} cy={CY} r={POCKET_IN} className="rlt-ring" />
      </g>

      {/* Fortune herself, who never turns with her wheel */}
      <circle cx={CX} cy={CY} r={HUB_R + 7} className="rlt-hub" />
      <circle cx={CX} cy={CY} r={HUB_R} className="rlt-hub is-inner" />
      <image
        href="/games/roulette/fortune.webp"
        x={CX - HUB_R}
        y={CY - HUB_R}
        width={HUB_R * 2}
        height={HUB_R * 2}
      />

      {(Object.keys(RIDERS) as Rider[]).map((rider) => {
        const [x, y, width, height, hx, hy] = RIDERS[rider];
        return (
          <g key={rider}>
            {mine === rider && <circle cx={hx} cy={hy} r="33" className="rlt-mine" />}
            <image href={`/games/roulette/${rider}.webp`} {...{ x, y, width, height }} />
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
