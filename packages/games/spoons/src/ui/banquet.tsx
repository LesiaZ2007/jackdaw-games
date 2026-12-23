'use client';

import { useId } from 'react';
import { Artwork } from './artwork';

export interface SpoonRingProps {
  spoonsCount: number;
  /** Map of spoonIndex -> player name (when grabbed). */
  grabbedBy: Record<number, { name: string; isMe: boolean; seatFrac: number }>;
  /** True during live grab phase (or player holds four of a kind). */
  grabLive: boolean;
  /** True if current player can still tap to grab. */
  canGrab: boolean;
  onGrabSpoon?: (spoonIndex: number) => void;
  className?: string;
}

const CARVINGS = ['Heart', 'Chain', 'Wheel', 'Key', 'Twist', 'Lattice', 'Anchor'] as const;

/** Traditional Welsh wooden love spoon carving along a vertical axis (y: -58..58). */
function CarvedSpoon({ kind, taken }: { kind: number; taken: boolean }) {
  const motif = kind % 7;
  return (
    <g className={`spn-spoon-art${taken ? ' is-taken' : ''}`}>
      {/* Contact shadow on the oak runner */}
      <ellipse cx="3" cy="-35" rx="13" ry="18" fill="var(--spn-shadow)" opacity="0.34" />
      <rect x="-3" y="-20" width="9" height="76" rx="4" fill="var(--spn-shadow)" opacity="0.28" />

      {/* Spoon bowl (top) */}
      <ellipse
        cx="0"
        cy="-38"
        rx="13"
        ry="19"
        fill="var(--spn-wood-light)"
        stroke="var(--spn-ink)"
        strokeWidth="1.8"
      />
      <ellipse cx="0" cy="-39" rx="8.5" ry="13" fill="var(--spn-wood-deep)" opacity="0.52" />

      {/* Neck */}
      <rect
        x="-4"
        y="-20"
        width="8"
        height="16"
        fill="var(--spn-wood)"
        stroke="var(--spn-ink)"
        strokeWidth="1.5"
      />

      {/* Distinct carved handle motifs (17th-19th c. Welsh love spoons) */}
      {motif === 0 && (
        /* Heart & keyhole */
        <g>
          <path
            d="M0 10C-10 -2 -16 10 -12 20L0 34L12 20C16 10 10 -2 0 10Z"
            fill="var(--spn-wood-light)"
            stroke="var(--spn-ink)"
            strokeWidth="1.6"
          />
          <circle
            cx="0"
            cy="18"
            r="3.4"
            fill="var(--spn-runner)"
            stroke="var(--spn-ink)"
            strokeWidth="1.1"
          />
          <path
            d="M-4 34H4L3 52L0 56L-3 52Z"
            fill="var(--spn-wood)"
            stroke="var(--spn-ink)"
            strokeWidth="1.4"
          />
        </g>
      )}
      {motif === 1 && (
        /* Carved chain links */
        <g>
          <rect
            x="-7"
            y="-2"
            width="14"
            height="19"
            rx="7"
            fill="none"
            stroke="var(--spn-wood-light)"
            strokeWidth="5.5"
          />
          <rect
            x="-7"
            y="-2"
            width="14"
            height="19"
            rx="7"
            fill="none"
            stroke="var(--spn-ink)"
            strokeWidth="1.4"
          />
          <rect
            x="-7"
            y="16"
            width="14"
            height="19"
            rx="7"
            fill="none"
            stroke="var(--spn-wood)"
            strokeWidth="5.5"
          />
          <rect
            x="-7"
            y="16"
            width="14"
            height="19"
            rx="7"
            fill="none"
            stroke="var(--spn-ink)"
            strokeWidth="1.4"
          />
          <path
            d="M-6 36H6L4 54H-4Z"
            fill="var(--spn-wood-light)"
            stroke="var(--spn-ink)"
            strokeWidth="1.4"
          />
        </g>
      )}
      {motif === 2 && (
        /* Spinning wheel finial */
        <g>
          <rect
            x="-3.5"
            y="-4"
            width="7"
            height="26"
            fill="var(--spn-wood)"
            stroke="var(--spn-ink)"
            strokeWidth="1.4"
          />
          <circle
            cx="0"
            cy="34"
            r="14"
            fill="var(--spn-wood-light)"
            stroke="var(--spn-ink)"
            strokeWidth="1.6"
          />
          <circle
            cx="0"
            cy="34"
            r="8"
            fill="var(--spn-runner)"
            stroke="var(--spn-ink)"
            strokeWidth="1.2"
          />
          <path
            d="M0 20V48M-14 34H14M-10 24L10 44M10 24L-10 44"
            stroke="var(--spn-wood-light)"
            strokeWidth="2.4"
          />
          <circle
            cx="0"
            cy="34"
            r="3"
            fill="var(--spn-wood)"
            stroke="var(--spn-ink)"
            strokeWidth="1"
          />
        </g>
      )}
      {motif === 3 && (
        /* Twin keys */
        <g>
          <rect
            x="-10"
            y="-2"
            width="20"
            height="16"
            fill="var(--spn-wood-light)"
            stroke="var(--spn-ink)"
            strokeWidth="1.5"
          />
          <circle cx="-4" cy="6" r="2.8" fill="var(--spn-runner)" />
          <circle cx="4" cy="6" r="2.8" fill="var(--spn-runner)" />
          <rect
            x="-4"
            y="14"
            width="8"
            height="30"
            fill="var(--spn-wood)"
            stroke="var(--spn-ink)"
            strokeWidth="1.4"
          />
          <path
            d="M4 34H11V40H7V44H11V50H4Z"
            fill="var(--spn-wood-light)"
            stroke="var(--spn-ink)"
            strokeWidth="1.4"
          />
          <circle
            cx="0"
            cy="49"
            r="5"
            fill="var(--spn-wood-light)"
            stroke="var(--spn-ink)"
            strokeWidth="1.4"
          />
        </g>
      )}
      {motif === 4 && (
        /* Twisted stem & ball cage */
        <g>
          <path
            d="M-6 0Q6 8 -6 16Q6 24 -6 32L6 32Q-6 24 6 16Q-6 8 6 0Z"
            fill="var(--spn-wood-light)"
            stroke="var(--spn-ink)"
            strokeWidth="1.5"
          />
          <rect
            x="-8"
            y="32"
            width="16"
            height="22"
            rx="4"
            fill="var(--spn-wood)"
            stroke="var(--spn-ink)"
            strokeWidth="1.5"
          />
          <circle
            cx="0"
            cy="43"
            r="4.5"
            fill="var(--spn-pewter)"
            stroke="var(--spn-ink)"
            strokeWidth="1.2"
          />
        </g>
      )}
      {motif === 5 && (
        /* Diamond lattice panel */
        <g>
          <path
            d="M-11 0H11L13 42L0 55L-13 42Z"
            fill="var(--spn-wood-light)"
            stroke="var(--spn-ink)"
            strokeWidth="1.6"
          />
          <polygon
            points="0,8 6,16 0,24 -6,16"
            fill="var(--spn-runner)"
            stroke="var(--spn-ink)"
            strokeWidth="1"
          />
          <polygon
            points="0,28 6,36 0,44 -6,36"
            fill="var(--spn-runner)"
            stroke="var(--spn-ink)"
            strokeWidth="1"
          />
        </g>
      )}
      {motif === 6 && (
        /* Anchor & scroll */
        <g>
          <rect
            x="-3.5"
            y="-4"
            width="7"
            height="44"
            fill="var(--spn-wood)"
            stroke="var(--spn-ink)"
            strokeWidth="1.4"
          />
          <rect
            x="-11"
            y="6"
            width="22"
            height="6"
            rx="2"
            fill="var(--spn-wood-light)"
            stroke="var(--spn-ink)"
            strokeWidth="1.4"
          />
          <path
            d="M-15 34C-12 52 12 52 15 34L11 36C8 46 -8 46 -11 36Z"
            fill="var(--spn-wood-light)"
            stroke="var(--spn-ink)"
            strokeWidth="1.5"
          />
          <circle
            cx="0"
            cy="49"
            r="3"
            fill="var(--spn-wood)"
            stroke="var(--spn-ink)"
            strokeWidth="1.1"
          />
        </g>
      )}
    </g>
  );
}

/**
 * Smoked oak banquet table from above with a faded blue cloth runner and a ring of
 * individually carved Welsh wooden love spoons.
 */
export function BanquetTable({
  spoonsCount,
  grabbedBy,
  grabLive,
  canGrab,
  onGrabSpoon,
  className,
}: SpoonRingProps) {
  const uid = useId().replace(/:/g, '');
  const pOak = `${uid}-oak`;
  const pCloth = `${uid}-cloth`;
  const cx = 220;
  const cy = 220;
  const ringR = spoonsCount <= 3 ? 88 : spoonsCount <= 5 ? 104 : 114;

  return (
    <div
      className={className ? `spn-table-wrap ${className}` : 'spn-table-wrap'}
      role="group"
      aria-label={`Carved wooden love spoons: ${spoonsCount - Object.keys(grabbedBy).length} remaining`}
    >
      <svg className="spn-table-svg" viewBox="0 0 440 440" aria-hidden="true">
        <defs>
          {/* Dark smoked oak planks */}
          <pattern id={pOak} width="80" height="88" patternUnits="userSpaceOnUse">
            <rect width="80" height="88" fill="var(--spn-oak)" />
            <path d="M0 44H80" stroke="var(--spn-oak-seam)" strokeWidth="2.2" />
            <path
              d="M0 12Q20 15 40 11T80 13M0 28Q28 25 52 30T80 27M0 58Q24 62 48 56T80 60M0 74Q20 71 46 75T80 73"
              fill="none"
              stroke="var(--spn-oak-grain)"
              strokeWidth="1.2"
              opacity="0.45"
            />
          </pattern>
          {/* Faded blue linen runner weave */}
          <pattern id={pCloth} width="14" height="14" patternUnits="userSpaceOnUse">
            <rect width="14" height="14" fill="var(--spn-runner)" />
            <path
              d="M0 7H14M7 0V14"
              stroke="var(--spn-runner-2)"
              strokeWidth="0.7"
              opacity="0.45"
            />
          </pattern>
        </defs>

        <Artwork slot="table" width="440" height="440" preserveAspectRatio="xMidYMid slice">
          <rect width="440" height="440" fill={`url(#${pOak})`} />
          {/* Faded blue cloth runner running diagonally/vertically */}
          <rect x="86" y="0" width="268" height="440" fill={`url(#${pCloth})`} />
          <line
            x1="94"
            y1="0"
            x2="94"
            y2="440"
            stroke="var(--spn-pewter)"
            strokeWidth="2"
            opacity="0.6"
          />
          <line
            x1="346"
            y1="0"
            x2="346"
            y2="440"
            stroke="var(--spn-pewter)"
            strokeWidth="2"
            opacity="0.6"
          />
          <line
            x1="102"
            y1="0"
            x2="102"
            y2="440"
            stroke="var(--spn-moss)"
            strokeWidth="3"
            opacity="0.48"
          />
          <line
            x1="338"
            y1="0"
            x2="338"
            y2="440"
            stroke="var(--spn-moss)"
            strokeWidth="3"
            opacity="0.48"
          />
          {/* Subtle pewter centerpiece ring */}
          <circle
            cx={cx}
            cy={cy}
            r={ringR + 36}
            fill="none"
            stroke="var(--spn-pewter)"
            strokeWidth="2.5"
            strokeDasharray="10 8"
            opacity="0.52"
          />
          <circle
            cx={cx}
            cy={cy}
            r="34"
            fill="var(--spn-moss)"
            stroke="var(--spn-pewter)"
            strokeWidth="2.2"
            opacity="0.82"
          />
          <circle
            cx={cx}
            cy={cy}
            r="22"
            fill="none"
            stroke="var(--spn-ink)"
            strokeWidth="1.2"
            opacity="0.5"
          />
          {/* Four corner moss sprigs / pewter studs */}
          {[
            [38, 38],
            [402, 38],
            [38, 402],
            [402, 402],
          ].map(([sx, sy], idx) => (
            <g key={idx}>
              <circle
                cx={sx}
                cy={sy}
                r="10"
                fill="var(--spn-pewter)"
                stroke="var(--spn-ink)"
                strokeWidth="1.6"
              />
              <circle cx={sx} cy={sy} r="4" fill="var(--spn-oak-seam)" />
            </g>
          ))}
        </Artwork>

        {/* Decorative SVG ring of spoons on TV/visual backdrop (interactive overlays sit on top) */}
        {Array.from({ length: spoonsCount }, (_, idx) => {
          const angleDeg = (idx * 360) / spoonsCount - 90;
          const rad = (angleDeg * Math.PI) / 180;
          const claim = grabbedBy[idx];
          const dist = claim ? ringR + 58 : ringR * 0.62;
          const x = cx + Math.cos(rad) * dist;
          const y = cy + Math.sin(rad) * dist;
          return (
            <g
              key={idx}
              className={`spn-ring-item${claim ? ' is-claimed' : ''}${grabLive && !claim ? ' is-live' : ''}`}
              transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(angleDeg + 90).toFixed(1)})`}
            >
              <CarvedSpoon kind={idx} taken={Boolean(claim)} />
            </g>
          );
        })}
      </svg>

      {/* Accessible, >=56px-wide tappable love spoon row overlaying the ring */}
      {onGrabSpoon && (
        <div className="spn-spoon-buttons">
          {Array.from({ length: spoonsCount }, (_, idx) => {
            const claim = grabbedBy[idx];
            return (
              <button
                key={idx}
                type="button"
                className={`spn-spoon-btn${claim ? ' is-claimed' : ''}${grabLive && !claim ? ' is-live' : ''}`}
                disabled={!canGrab || Boolean(claim)}
                onClick={() => onGrabSpoon(idx)}
                aria-label={
                  claim
                    ? `${CARVINGS[idx % 7]} spoon taken by ${claim.name}`
                    : `Grab ${CARVINGS[idx % 7]} spoon`
                }
              >
                <span className="spn-spoon-btn__name">{CARVINGS[idx % 7]}</span>
                {claim && <span className="spn-spoon-btn__tag">{claim.name}</span>}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
