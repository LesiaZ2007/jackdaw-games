'use client';

import { useId, useState, type ReactNode } from 'react';
import { useTheme } from '@jackdaw/ui';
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
  /** Crop the hanging ring on phones so the beam and two wide pans span full width. */
  cropped?: boolean;
  /** Phase label below the pans (desktop/TV full scale). */
  plinthLabel?: string;
  className?: string;
}

/** Keep the engraving visible until the current theme's transparent cutout loads. */
function Illustration({
  href,
  children,
  ...bounds
}: {
  href: string;
  children: ReactNode;
  x?: number;
  y?: number;
  width: number | string;
  height: number | string;
  preserveAspectRatio?: string;
}) {
  const [loaded, setLoaded] = useState('');
  return (
    <>
      {loaded !== href && children}
      <image
        href={href}
        preserveAspectRatio="none"
        {...bounds}
        opacity={loaded === href ? 1 : 0}
        onLoad={() => setLoaded(href)}
        onError={() => setLoaded('')}
      />
    </>
  );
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
  const suffix = useTheme() === 'dark' ? '-dark' : '';
  const art = (part: string) => `/games/balance/${part}${suffix}.webp`;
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

  // Phone crop hides the suspension ring so the beam and pans fill edge-to-edge with large type.
  const viewBox = cropped ? '4 86 592 296' : '0 0 600 410';
  const chainLen = cropped ? 182 : 134;
  const plateW = cropped ? 212 : 186;
  const plateH = cropped ? 146 : 88;
  const plateTop = cropped ? 32 : 42;

  const chains = (
    <g fill="none" strokeLinecap="round">
      {[-1, 0, 1].map((side) => (
        <g key={side} opacity={side === 0 ? 0.72 : 1}>
          <line
            x1="0"
            y1="0"
            x2={side * plateW * 0.47}
            y2={chainLen}
            stroke="#221e1d"
            strokeWidth="4"
          />
          <line
            x1="0"
            y1="0"
            x2={side * plateW * 0.47}
            y2={chainLen}
            stroke="var(--ob-chain)"
            strokeWidth="2.2"
            strokeDasharray="4 2.5"
          />
        </g>
      ))}
    </g>
  );
  const pan = (
    <Illustration
      href={art('pan')}
      x={-plateW * 0.55}
      y={chainLen - 8}
      width={plateW * 1.1}
      height={40}
    >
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
    </Illustration>
  );

  const stackLayers = Math.min(4, Math.max(0, submittedCount));

  return (
    <svg
      className={
        className
          ? `onbal-scale${cropped ? ' onbal-scale--crop' : ''} ${className}`
          : `onbal-scale${cropped ? ' onbal-scale--crop' : ''}`
      }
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

      <Illustration
        href={art('ground')}
        width="100%"
        height="100%"
        preserveAspectRatio="xMidYMid slice"
      >
        <rect width="100%" height="100%" fill={`url(#${pWool})`} />
      </Illustration>
      <svg viewBox={viewBox} overflow="visible">
        {/* The shank shares the weight sheet. Its lower eye stays behind the pivot. */}
        <path d="M300 -1200V33" stroke="#251f1b" strokeWidth="8" />
        <path d="M300 -1200V33" stroke="var(--ob-chain)" strokeWidth="5" strokeDasharray="6 2" />
        <svg
          x="265"
          y="19"
          width="70"
          height="114"
          viewBox="862 0 328 520"
          preserveAspectRatio="none"
        >
          <Illustration href={art('weight')} x={0} y={0} width={1200} height={520}>
            <circle
              cx="1026"
              cy="166"
              r="136"
              stroke="var(--ob-pewter-light)"
              strokeWidth="42"
              fill="none"
            />
            <path d="M1026 295V511" stroke="var(--ob-pewter-light)" strokeWidth="48" />
          </Illustration>
        </svg>
        {!cropped && plinthLabel && (
          <g transform="translate(300 358)">
            <path d="M-92 0H-65M65 0H92" stroke="var(--ob-chain)" strokeWidth="2" />
            <text y="5" textAnchor="middle" className="onbal-plinth-label">
              {plinthLabel}
            </text>
          </g>
        )}
        {/* Tilting engraved cross-beam */}
        <g
          className={`onbal-beam${settled ? ' is-settled' : ''}`}
          style={{
            transformOrigin: `${pivotX}px ${pivotY}px`,
            transform: `rotate(${tiltDeg}deg)`,
          }}
        >
          <Illustration
            href={art('beam')}
            x={pivotX - arm - 12}
            y={pivotY - 31}
            width={arm * 2 + 24}
            height={62}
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
          </Illustration>
        </g>

        {/* Left pan (plumb below left hook): Lead Describing Weight */}
        <g
          className={`onbal-pan${settled ? ' is-settled' : ''}`}
          style={{ transform: `translate(${leftHookX.toFixed(2)}px, ${leftHookY.toFixed(2)}px)` }}
        >
          {chains}

          {/* Lead weight block holding large, crisp describing word + synonyms */}
          <g transform={`translate(0 ${plateTop})`}>
            {/* Scale the handle independently to leave the full face for the text. */}
            <svg
              x="-25"
              y="-21"
              width="50"
              height="22"
              viewBox="156 16 380 160"
              preserveAspectRatio="none"
            >
              <Illustration href={art('weight')} x={0} y={0} width={1200} height={520}>
                <circle
                  cx="346"
                  cy="156"
                  r="118"
                  fill="none"
                  stroke="var(--ob-pewter-light)"
                  strokeWidth="28"
                />
              </Illustration>
            </svg>
            <svg
              x={-plateW / 2}
              width={plateW}
              height={plateH + 5}
              viewBox="0 176 692 336"
              preserveAspectRatio="none"
            >
              <Illustration href={art('weight')} x={0} y={0} width={1200} height={520}>
                <rect x="0" y="176" width="692" height="336" fill="var(--ob-lead)" />
                <rect
                  x="12"
                  y="188"
                  width="668"
                  height="312"
                  stroke="var(--ob-lead-rim)"
                  strokeWidth="6"
                  fill="none"
                />
              </Illustration>
            </svg>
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

          {pan}
        </g>

        {/* Right pan (plumb below right hook): Face-down stack OR chosen/revealed card */}
        <g
          className={`onbal-pan${settled ? ' is-settled' : ''}`}
          style={{ transform: `translate(${rightHookX.toFixed(2)}px, ${rightHookY.toFixed(2)}px)` }}
        >
          {chains}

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

          {pan}
        </g>
      </svg>
    </svg>
  );
}
