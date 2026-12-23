'use client';

import { useId } from 'react';
import type { PublicDesc } from '../rules';

export interface BalanceScaleProps {
  /** Current lead describing card on the left pan. */
  desc: PublicDesc | null;
  /** Number of cards laid face down on the right pan (drawn as a stack before a choice). */
  submittedCount: number;
  /** Text shown on the right pan when considering a card or on reveal. */
  rightLabel?: string | null;
  /** Optional subtitle on right pan (winner name on reveal, or "Considering"). */
  rightSub?: string | null;
  /** Beam rotation in degrees: negative tilts left (lead weight down), positive tilts right. */
  tiltDeg: number;
  /** True when winner has been chosen and right pan settles downward. */
  settled?: boolean;
  /** Crop away the pedestal on phones so the beam and two wide pans span full width. */
  cropped?: boolean;
  /** Phase label engraved subtly on the base plinth (desktop/TV full scale). */
  plinthLabel?: string;
  className?: string;
}

/** Shrinks the lead word so its longest word never breaks across lines. */
function longWord(text: string): string | undefined {
  const longest = Math.max(...text.split(/[\s-]/).map((w) => w.length));
  return longest > 11 ? 'is-longest' : longest > 8 ? 'is-long' : undefined;
}

/**
 * Layered engraved SVG medieval balance scale, after a painted book of trades.
 * Both hanging pans counter-translate so their chains remain plumb vertically.
 */
export function BalanceScale({
  desc,
  submittedCount,
  rightLabel,
  rightSub,
  tiltDeg,
  settled,
  cropped,
  plinthLabel,
  className,
}: BalanceScaleProps) {
  const uid = useId().replace(/:/g, '');
  const pWool = `${uid}-wool`;

  // Pivot sits at (300, 128). Beam arms extend +/- 184px horizontally.
  const pivotX = 300;
  const pivotY = 128;
  const arm = cropped ? 172 : 186;

  const rad = (tiltDeg * Math.PI) / 180;
  const leftHookX = pivotX - Math.cos(rad) * arm;
  const leftHookY = pivotY - Math.sin(rad) * arm;
  const rightHookX = pivotX + Math.cos(rad) * arm;
  const rightHookY = pivotY + Math.sin(rad) * arm;

  // Phone crop hides the lower pedestal so the beam and pans fill edge-to-edge with large type.
  const viewBox = cropped ? '4 86 592 296' : '0 0 600 410';
  const chainLen = cropped ? 182 : 134;
  const plateW = cropped ? 212 : 186;
  const plateH = cropped ? 146 : 88;
  const plateTop = cropped ? 32 : 42;

  const stackLayers = Math.min(4, Math.max(0, submittedCount));

  return (
    <svg
      className={
        className
          ? `onbal-scale${cropped ? ' onbal-scale--crop' : ''} ${className}`
          : `onbal-scale${cropped ? ' onbal-scale--crop' : ''}`
      }
      viewBox={viewBox}
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label={
        desc
          ? `Balance scale weighing ${desc.word} (${desc.syn[0]}, ${desc.syn[1]})`
          : 'Balance scale'
      }
    >
      <defs>
        {/* Woven wool tapestry with small, quiet millefleurs blossoms */}
        <pattern id={pWool} width="64" height="64" patternUnits="userSpaceOnUse">
          <rect width="64" height="64" fill="var(--ob-wool)" />
          <path
            d="M0 8h64M0 24h64M0 40h64M0 56h64"
            stroke="var(--ob-wool-2)"
            strokeWidth="0.7"
            opacity="0.34"
          />
          <path
            d="M8 0v64M24 0v64M40 0v64M56 0v64"
            stroke="var(--ob-wool-2)"
            strokeWidth="0.5"
            opacity="0.24"
          />
          <g transform="translate(14 16)" opacity="0.44">
            <ellipse
              cx="-3"
              cy="5"
              rx="3.2"
              ry="1.4"
              transform="rotate(-25 -3 5)"
              fill="var(--ob-leaf)"
            />
            <ellipse
              cx="3"
              cy="5"
              rx="3.2"
              ry="1.4"
              transform="rotate(25 3 5)"
              fill="var(--ob-leaf)"
            />
            <circle cx="0" cy="0" r="2.2" fill="var(--ob-flower-a)" />
            <circle cx="0" cy="0" r="0.8" fill="var(--ob-oat)" />
          </g>
          <g transform="translate(46 38)" opacity="0.38">
            <ellipse
              cx="-3"
              cy="4"
              rx="2.8"
              ry="1.3"
              transform="rotate(-20 -3 4)"
              fill="var(--ob-leaf)"
            />
            <ellipse
              cx="3"
              cy="4"
              rx="2.8"
              ry="1.3"
              transform="rotate(20 3 4)"
              fill="var(--ob-leaf)"
            />
            <circle cx="0" cy="0" r="1.9" fill="var(--ob-flower-b)" />
            <circle cx="0" cy="0" r="0.7" fill="var(--ob-oat)" />
          </g>
          <circle cx="30" cy="54" r="1.3" fill="var(--ob-flower-a)" opacity="0.3" />
          <circle cx="52" cy="12" r="1.1" fill="var(--ob-oat)" opacity="0.24" />
        </pattern>
      </defs>

      {/* Seamless millefleurs wool ground */}
      <rect x="-1200" y="-1200" width="3000" height="3000" fill={`url(#${pWool})`} />

      {/* Full-scale base pedestal (hidden on cropped phone view) */}
      {!cropped && (
        <>
          <ellipse cx="300" cy="378" rx="116" ry="13" fill="var(--ob-shadow)" opacity="0.28" />
          <g className="onbal-plinth">
            <path
              d="M192 368h216l-10-16H202z"
              fill="var(--ob-pewter-dark)"
              stroke="var(--ob-ink)"
              strokeWidth="2.4"
            />
            <rect
              x="218"
              y="334"
              width="164"
              height="20"
              fill="var(--ob-pewter)"
              stroke="var(--ob-ink)"
              strokeWidth="2.2"
            />
            <path
              d="M242 334l12-18h92l12 18z"
              fill="var(--ob-pewter-light)"
              stroke="var(--ob-ink)"
              strokeWidth="2.2"
            />
            {plinthLabel && (
              <text x="300" y="348" textAnchor="middle" className="onbal-plinth-label">
                {plinthLabel}
              </text>
            )}
          </g>
        </>
      )}

      {/* Central fluted turned column */}
      <g className="onbal-column">
        <rect
          x="287"
          y="128"
          width="26"
          height={cropped ? 900 : 190}
          fill="var(--ob-pewter)"
          stroke="var(--ob-ink)"
          strokeWidth="2.4"
        />
        <line
          x1="293"
          y1="136"
          x2="293"
          y2="310"
          stroke="var(--ob-pewter-dark)"
          strokeWidth="1.8"
        />
        <line
          x1="300"
          y1="136"
          x2="300"
          y2="310"
          stroke="var(--ob-pewter-light)"
          strokeWidth="2.2"
        />
        <line
          x1="307"
          y1="136"
          x2="307"
          y2="310"
          stroke="var(--ob-pewter-dark)"
          strokeWidth="1.8"
        />
        <rect
          x="278"
          y="290"
          width="44"
          height="10"
          fill="var(--ob-pewter-dark)"
          stroke="var(--ob-ink)"
          strokeWidth="2"
        />
        <rect
          x="280"
          y="206"
          width="40"
          height="8"
          fill="var(--ob-pewter-light)"
          stroke="var(--ob-ink)"
          strokeWidth="2"
        />
        <rect
          x="276"
          y="138"
          width="48"
          height="10"
          fill="var(--ob-pewter-dark)"
          stroke="var(--ob-ink)"
          strokeWidth="2"
        />
        <path
          d="M266 130a34 34 0 0 1 68 0"
          fill="none"
          stroke="var(--ob-pewter-light)"
          strokeWidth="3"
        />
        <path
          d="M276 130v-7M288 112l-2-5M300 96v-6M312 112l2-5M324 130v-7"
          stroke="var(--ob-ink)"
          strokeWidth="1.6"
        />
        {!cropped && (
          <>
            <path
              d="M300 54l11 22-5 4 9 18h-30l9-18-5-4z"
              fill="var(--ob-pewter-light)"
              stroke="var(--ob-ink)"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            <circle cx="300" cy="68" r="3.5" fill="var(--ob-plum)" />
          </>
        )}
      </g>

      {/* Tilting engraved cross-beam */}
      <g
        className={`onbal-beam${settled ? ' is-settled' : ''}`}
        style={{
          transformOrigin: `${pivotX}px ${pivotY}px`,
          transform: `rotate(${tiltDeg}deg)`,
        }}
      >
        <path
          d={`M${pivotX - arm - 12} ${pivotY}l14-9h${arm * 2 - 4}l14 9-14 9H${pivotX - arm + 2}z`}
          fill="var(--ob-pewter-light)"
          stroke="var(--ob-ink)"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <path
          d={`M${pivotX - arm + 20} ${pivotY}h${arm * 2 - 40}`}
          stroke="var(--ob-plum)"
          strokeWidth="4.5"
          strokeLinecap="round"
          opacity="0.78"
        />
        <circle
          cx={pivotX - arm}
          cy={pivotY}
          r="7"
          fill="var(--ob-pewter-dark)"
          stroke="var(--ob-ink)"
          strokeWidth="2"
        />
        <circle
          cx={pivotX + arm}
          cy={pivotY}
          r="7"
          fill="var(--ob-pewter-dark)"
          stroke="var(--ob-ink)"
          strokeWidth="2"
        />
        <polygon
          points={`${pivotX - 96},${pivotY} ${pivotX - 88},${pivotY - 5} ${pivotX - 80},${pivotY} ${pivotX - 88},${pivotY + 5}`}
          fill="var(--ob-ink)"
        />
        <polygon
          points={`${pivotX + 96},${pivotY} ${pivotX + 88},${pivotY - 5} ${pivotX + 80},${pivotY} ${pivotX + 88},${pivotY + 5}`}
          fill="var(--ob-ink)"
        />
        <path
          d={`M${pivotX - 5} ${pivotY}l5-${cropped ? 30 : 48} 5 ${cropped ? 30 : 48}z`}
          fill="var(--ob-plum)"
          stroke="var(--ob-ink)"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      </g>

      {/* Center fulcrum boss */}
      <circle
        cx={pivotX}
        cy={pivotY}
        r="13"
        fill="var(--ob-pewter-dark)"
        stroke="var(--ob-ink)"
        strokeWidth="2.4"
      />
      <circle
        cx={pivotX}
        cy={pivotY}
        r="5.5"
        fill="var(--ob-plum)"
        stroke="var(--ob-ink)"
        strokeWidth="1.4"
      />

      {/* Left pan (plumb below left hook): Lead Describing Weight */}
      <g
        className={`onbal-pan${settled ? ' is-settled' : ''}`}
        style={{ transform: `translate(${leftHookX.toFixed(2)}px, ${leftHookY.toFixed(2)}px)` }}
      >
        <line
          x1="0"
          y1="6"
          x2={-plateW * 0.42}
          y2={chainLen}
          stroke="var(--ob-chain)"
          strokeWidth="2.4"
          strokeDasharray="6 3"
        />
        <line
          x1="0"
          y1="6"
          x2={plateW * 0.42}
          y2={chainLen}
          stroke="var(--ob-chain)"
          strokeWidth="2.4"
          strokeDasharray="6 3"
        />
        <line
          x1="0"
          y1="6"
          x2="0"
          y2={chainLen - 6}
          stroke="var(--ob-chain)"
          strokeWidth="1.8"
          strokeDasharray="5 4"
          opacity="0.6"
        />

        {/* Lead weight block holding large, crisp describing word + synonyms */}
        <g transform={`translate(0 ${plateTop})`}>
          <rect
            x={-plateW / 2}
            y="0"
            width={plateW}
            height={plateH}
            fill="var(--ob-lead)"
            stroke="var(--ob-ink)"
            strokeWidth="2.8"
          />
          <rect
            x={-plateW / 2 + 6}
            y="6"
            width={plateW - 12}
            height={plateH - 12}
            fill="none"
            stroke="var(--ob-lead-rim)"
            strokeWidth="1.4"
            opacity="0.7"
          />
          <path d="M-16 0a16 16 0 0 1 32 0" fill="none" stroke="var(--ob-ink)" strokeWidth="3.2" />
          {desc && (
            <foreignObject x={-plateW / 2 + 8} y="8" width={plateW - 16} height={plateH - 16}>
              <div className={`onbal-weight-html${cropped ? ' is-crop' : ''}`}>
                <strong className={longWord(desc.word)}>{desc.word}</strong>
                <span>
                  {desc.syn[0]} · {desc.syn[1]}
                </span>
              </div>
            </foreignObject>
          )}
        </g>

        {/* Hammered pewter saucer */}
        <path
          d={`M${-plateW * 0.52} ${chainLen}h${plateW * 1.04}c-14 22-44 30-${plateW * 0.52} 30s-${plateW * 0.52 - 14}-8-${plateW * 0.52}-30z`}
          fill="var(--ob-pewter)"
          stroke="var(--ob-ink)"
          strokeWidth="2.4"
        />
        <ellipse
          cx="0"
          cy={chainLen}
          rx={plateW * 0.52}
          ry="8"
          fill="var(--ob-pewter-light)"
          stroke="var(--ob-ink)"
          strokeWidth="2.2"
        />
      </g>

      {/* Right pan (plumb below right hook): Face-down stack OR chosen/revealed card */}
      <g
        className={`onbal-pan${settled ? ' is-settled' : ''}`}
        style={{ transform: `translate(${rightHookX.toFixed(2)}px, ${rightHookY.toFixed(2)}px)` }}
      >
        <line
          x1="0"
          y1="6"
          x2={-plateW * 0.42}
          y2={chainLen}
          stroke="var(--ob-chain)"
          strokeWidth="2.4"
          strokeDasharray="6 3"
        />
        <line
          x1="0"
          y1="6"
          x2={plateW * 0.42}
          y2={chainLen}
          stroke="var(--ob-chain)"
          strokeWidth="2.4"
          strokeDasharray="6 3"
        />
        <line
          x1="0"
          y1="6"
          x2="0"
          y2={chainLen - 6}
          stroke="var(--ob-chain)"
          strokeWidth="1.8"
          strokeDasharray="5 4"
          opacity="0.6"
        />

        <g transform={`translate(0 ${plateTop})`}>
          {rightLabel ? (
            <>
              {stackLayers > 1 && (
                <rect
                  x={-plateW / 2 + 5}
                  y="-6"
                  width={plateW}
                  height={plateH}
                  fill="var(--ob-oat-2)"
                  stroke="var(--ob-ink)"
                  strokeWidth="1.8"
                />
              )}
              <rect
                x={-plateW / 2}
                y="0"
                width={plateW}
                height={plateH}
                fill={settled ? 'var(--ob-card-win)' : 'var(--ob-oat)'}
                stroke={settled ? 'var(--ob-plum)' : 'var(--ob-ink)'}
                strokeWidth={settled ? 3.4 : 2.6}
              />
              <rect
                x={-plateW / 2 + 6}
                y="6"
                width={plateW - 12}
                height={plateH - 12}
                fill="none"
                stroke={settled ? 'var(--ob-plum)' : 'var(--ob-rule-frame)'}
                strokeWidth="1.3"
              />
              <foreignObject x={-plateW / 2 + 10} y="8" width={plateW - 20} height={plateH - 16}>
                <div className={`onbal-pan-text${cropped ? ' is-crop' : ''}`}>
                  <strong>{rightLabel}</strong>
                  {rightSub && <span>{rightSub}</span>}
                </div>
              </foreignObject>
            </>
          ) : stackLayers > 0 ? (
            /* Face-down card stack before the judge picks a card */
            <>
              {Array.from({ length: stackLayers }, (_, i) => {
                const rev = stackLayers - 1 - i;
                const ox = rev * 6 - (stackLayers - 1) * 3;
                const oy = -rev * 6;
                const rot = (rev - (stackLayers - 1) / 2) * 2.5;
                return (
                  <g
                    key={`fd-${i}`}
                    transform={`translate(${ox} ${oy}) rotate(${rot} 0 ${plateH / 2})`}
                  >
                    <rect
                      x={-plateW / 2 + 14}
                      y="6"
                      width={plateW - 28}
                      height={plateH - 8}
                      fill="var(--ob-back)"
                      stroke="var(--ob-ink)"
                      strokeWidth="2.2"
                    />
                    <rect
                      x={-plateW / 2 + 22}
                      y="14"
                      width={plateW - 44}
                      height={plateH - 24}
                      fill="none"
                      stroke="var(--ob-back-line)"
                      strokeWidth="1.6"
                    />
                    <polygon
                      points={`0,${plateH / 2 - 14} 16,${plateH / 2 + 2} 0,${plateH / 2 + 18} -16,${plateH / 2 + 2}`}
                      fill="var(--ob-back-line)"
                      opacity="0.72"
                    />
                  </g>
                );
              })}
            </>
          ) : (
            /* Empty saucer awaiting first card */
            <rect
              x={-plateW / 2 + 18}
              y={plateH - 22}
              width={plateW - 36}
              height="18"
              fill="none"
              stroke="var(--ob-ink-2)"
              strokeWidth="1.4"
              strokeDasharray="6 4"
              opacity="0.55"
            />
          )}
        </g>

        {/* Hammered pewter saucer */}
        <path
          d={`M${-plateW * 0.52} ${chainLen}h${plateW * 1.04}c-14 22-44 30-${plateW * 0.52} 30s-${plateW * 0.52 - 14}-8-${plateW * 0.52}-30z`}
          fill="var(--ob-pewter)"
          stroke="var(--ob-ink)"
          strokeWidth="2.4"
        />
        <ellipse
          cx="0"
          cy={chainLen}
          rx={plateW * 0.52}
          ry="8"
          fill="var(--ob-pewter-light)"
          stroke="var(--ob-ink)"
          strokeWidth="2.2"
        />
      </g>
    </svg>
  );
}
