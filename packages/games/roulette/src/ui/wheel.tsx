'use client';

import { useId } from 'react';
import { pocketColor, WHEEL_ORDER } from '../rules';
import { Artwork } from './artwork';

export interface WheelProps {
  /** Landed pocket number (0..36) once betting closes, or null before the first spin. */
  pocket: number | null;
  /** Monotonic spin count driving the wheel rotation transition. */
  settledCount: number;
  /** True while actively spinning/settling after a result arrives. */
  spinning?: boolean;
  /** Player's relative standing on the wheel from 0 (last / bottom) to 1 (first / top). */
  myStanding?: number | null;
  /** Optional short label beneath the hub (e.g. "Spin 3"). */
  caption?: string;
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

/** Small crowned medieval figure perched around the rim of the Wheel of Fortune. */
function RimFigure({
  angleDeg,
  pose,
  highlighted,
}: {
  angleDeg: number;
  pose: 'reign' | 'fall' | 'fallen' | 'rise';
  highlighted?: boolean;
}) {
  const [x, y] = polar(OUTER_R + 28, angleDeg);
  const tilt = pose === 'reign' ? 0 : pose === 'fall' ? 52 : pose === 'fallen' ? 180 : -52;
  return (
    <g transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${tilt})`}>
      {highlighted && (
        <circle
          cx="0"
          cy="-2"
          r="20"
          fill="var(--rlt-marker-bg)"
          stroke="var(--rlt-marker-edge)"
          strokeWidth="2.4"
        />
      )}
      {/* Cloak / tunic */}
      <path
        d="M-9 12L-6 -3Q0 -6 6 -3L9 12Z"
        fill={highlighted ? 'var(--rlt-accent)' : 'var(--rlt-figure)'}
        stroke="var(--rlt-ink)"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      {/* Head */}
      <circle
        cx="0"
        cy="-9"
        r="5"
        fill="var(--rlt-skin)"
        stroke="var(--rlt-ink)"
        strokeWidth="1.4"
      />
      {/* Crown */}
      <path
        d="M-5 -12L-5 -17L-2 -14L0 -18L2 -14L5 -17L5 -12Z"
        fill="var(--rlt-brass)"
        stroke="var(--rlt-ink)"
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      {/* Tiny hands gripping the rim */}
      <path
        d="M-7 1L-12 7M7 1L12 7"
        stroke="var(--rlt-ink)"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </g>
  );
}

/**
 * Illuminated-manuscript Wheel of Fortune with authentic single-zero European pocket order.
 * Fortune turns the wheel from the center; four crowned riders mark rising, reigning, falling, fallen.
 */
export function FortuneWheel({
  pocket,
  settledCount,
  spinning,
  myStanding,
  caption,
  className,
}: WheelProps) {
  const uid = useId().replace(/:/g, '');
  const pVellum = `${uid}-vellum`;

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

  const ballRadius = POCKET_IN + 23;
  const ariaPocket =
    pocket !== null
      ? `Wheel of Fortune landed on ${pocket} (${pocketColor(pocket) === 'green' ? 'zero' : pocketColor(pocket)})`
      : 'Wheel of Fortune ready to spin';

  return (
    <svg
      className={className ? `rlt-wheel ${className}` : 'rlt-wheel'}
      viewBox="0 0 520 520"
      role="img"
      aria-label={ariaPocket}
    >
      <defs>
        {/* Dusky blue-green medieval vellum with subtle lozenge rulings */}
        <pattern id={pVellum} width="44" height="44" patternUnits="userSpaceOnUse">
          <rect width="44" height="44" fill="var(--rlt-vellum)" />
          <path
            d="M0 22L22 0L44 22L22 44Z"
            fill="none"
            stroke="var(--rlt-vellum-line)"
            strokeWidth="0.9"
            opacity="0.48"
          />
          <circle cx="22" cy="22" r="1.4" fill="var(--rlt-vellum-dot)" opacity="0.52" />
          <circle cx="0" cy="0" r="1.1" fill="var(--rlt-vellum-dot)" opacity="0.38" />
        </pattern>
      </defs>

      <Artwork slot="ground" width="520" height="520" preserveAspectRatio="xMidYMid slice">
        <rect width="520" height="520" fill={`url(#${pVellum})`} />
        {/* Manuscript border frame */}
        <rect
          x="10"
          y="10"
          width="500"
          height="500"
          fill="none"
          stroke="var(--rlt-border-ink)"
          strokeWidth="2"
          opacity="0.5"
        />
        <rect
          x="18"
          y="18"
          width="484"
          height="484"
          fill="none"
          stroke="var(--rlt-brass)"
          strokeWidth="1.2"
          opacity="0.45"
        />
      </Artwork>

      {/* Four crowned figures riding the outer cardinal points of the wheel */}
      <RimFigure angleDeg={0} pose="reign" highlighted={standSlot === 'reign'} />
      <RimFigure angleDeg={90} pose="fall" highlighted={standSlot === 'fall'} />
      <RimFigure angleDeg={180} pose="fallen" highlighted={standSlot === 'fallen'} />
      <RimFigure angleDeg={270} pose="rise" highlighted={standSlot === 'rise'} />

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
        <Artwork
          slot="wheel"
          x={CX - POCKET_OUT}
          y={CY - POCKET_OUT}
          width={POCKET_OUT * 2}
          height={POCKET_OUT * 2}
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
            const [tx, ty] = polar((POCKET_OUT + POCKET_IN) / 2, mid);
            const active = pocket === num && settledCount > 0;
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

          {/* Inner spoke wheel */}
          <circle
            cx={CX}
            cy={CY}
            r={POCKET_IN}
            fill="var(--rlt-wood-inner)"
            stroke="var(--rlt-brass)"
            strokeWidth="3"
          />
          {Array.from({ length: 8 }, (_, i) => {
            const [x1, y1] = polar(HUB_R - 4, i * 45);
            const [x2, y2] = polar(POCKET_IN - 2, i * 45);
            return (
              <line
                key={i}
                x1={x1.toFixed(1)}
                y1={y1.toFixed(1)}
                x2={x2.toFixed(1)}
                y2={y2.toFixed(1)}
                stroke="var(--rlt-spoke)"
                strokeWidth="7"
                strokeLinecap="round"
              />
            );
          })}
          {Array.from({ length: 8 }, (_, i) => {
            const [x1, y1] = polar(HUB_R - 4, i * 45);
            const [x2, y2] = polar(POCKET_IN - 2, i * 45);
            return (
              <line
                key={`trim-${i}`}
                x1={x1.toFixed(1)}
                y1={y1.toFixed(1)}
                x2={x2.toFixed(1)}
                y2={y2.toFixed(1)}
                stroke="var(--rlt-brass)"
                strokeWidth="1.4"
              />
            );
          })}
          <circle
            cx={CX}
            cy={CY}
            r={POCKET_IN - 16}
            fill="none"
            stroke="var(--rlt-fret)"
            strokeWidth="1.4"
            strokeDasharray="6 6"
          />
        </Artwork>
      </g>

      {/* Center fixed medallion: Dame Fortune turning the wheel */}
      <circle
        cx={CX}
        cy={CY}
        r={HUB_R}
        fill="var(--rlt-hub-bg)"
        stroke="var(--rlt-ink)"
        strokeWidth="3"
      />
      <circle
        cx={CX}
        cy={CY}
        r={HUB_R - 7}
        fill="none"
        stroke="var(--rlt-brass)"
        strokeWidth="1.8"
      />
      <Artwork slot="fortune" x={CX - 76} y={CY - 76} width="152" height="152">
        <g transform={`translate(${CX} ${CY + 6})`}>
          {/* Stylized arched robe & cloak of Dame Fortune */}
          <path
            d="M-36 52C-34 10 -24 -12 -14 -20L14 -20C24 -12 34 10 36 52Z"
            fill="var(--rlt-fortune-robe)"
            stroke="var(--rlt-ink)"
            strokeWidth="2.2"
          />
          <path
            d="M-20 52L-8 -16L8 -16L20 52Z"
            fill="var(--rlt-fortune-trim)"
            stroke="var(--rlt-ink)"
            strokeWidth="1.4"
          />
          {/* Arms reaching out to turn the wheel spokes */}
          <path
            d="M-16 -6C-36 -10 -56 -20 -72 -32M16 -6C36 -10 56 -20 72 -32"
            fill="none"
            stroke="var(--rlt-fortune-robe)"
            strokeWidth="10"
            strokeLinecap="round"
          />
          <path
            d="M-16 -6C-36 -10 -56 -20 -72 -32M16 -6C36 -10 56 -20 72 -32"
            fill="none"
            stroke="var(--rlt-ink)"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle
            cx="-72"
            cy="-32"
            r="5"
            fill="var(--rlt-skin)"
            stroke="var(--rlt-ink)"
            strokeWidth="1.4"
          />
          <circle
            cx="72"
            cy="-32"
            r="5"
            fill="var(--rlt-skin)"
            stroke="var(--rlt-ink)"
            strokeWidth="1.4"
          />
          {/* Head & blindfold ribbon */}
          <circle
            cx="0"
            cy="-38"
            r="16"
            fill="var(--rlt-skin)"
            stroke="var(--rlt-ink)"
            strokeWidth="2"
          />
          <path
            d="M-16 -41Q0 -36 16 -41L16 -34Q0 -29 -16 -34Z"
            fill="var(--rlt-vellum-dot)"
            stroke="var(--rlt-ink)"
            strokeWidth="1.2"
          />
          {/* Crown */}
          <path
            d="M-13 -51L-11 -66L-4 -57L0 -69L4 -57L11 -66L13 -51Z"
            fill="var(--rlt-brass)"
            stroke="var(--rlt-ink)"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </g>
      </Artwork>

      {/* Top carved brass pointer & ivory ball seat */}
      <path
        d={`M${CX - 14} ${CY - OUTER_R - 8}L${CX + 14} ${CY - OUTER_R - 8}L${CX} ${CY - POCKET_OUT + 10}Z`}
        fill="var(--rlt-brass)"
        stroke="var(--rlt-ink)"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      {pocket !== null && settledCount > 0 && (
        <circle
          cx={CX}
          cy={CY - ballRadius}
          r="9"
          fill="var(--rlt-ball)"
          stroke="var(--rlt-ink)"
          strokeWidth="2"
          className="rlt-ball"
        />
      )}

      {/* Optional compact caption ribbon at bottom of wheel */}
      {caption && (
        <g transform={`translate(${CX} ${CY + 58})`}>
          <rect
            x="-48"
            y="-14"
            width="96"
            height="28"
            fill="var(--rlt-surface)"
            stroke="var(--rlt-ink)"
            strokeWidth="1.8"
          />
          <text y="1" textAnchor="middle" dominantBaseline="central" className="rlt-caption">
            {caption}
          </text>
        </g>
      )}
    </svg>
  );
}
