'use client';

import { useId, useState, type SVGProps, type PointerEvent as ReactPointerEvent } from 'react';
import { useTheme } from '@jackdaw/ui';
import { BALL_R, BORDER, COURSE_H, COURSE_W, CUP_R, type HoleDef, type Point } from '../courses';
import { gateSegment } from '../physics';

/** Some browsers draw a broken-image icon over the woven fallback on error. */
function Texture({ href, ...bounds }: SVGProps<SVGImageElement>) {
  const [loaded, setLoaded] = useState('');
  return (
    <image
      {...bounds}
      href={href}
      opacity={loaded === href ? 1 : 0}
      onLoad={() => setLoaded(href ?? '')}
      onError={() => setLoaded('')}
    />
  );
}

export interface GhostBall {
  id: string;
  x: number;
  y: number;
  tint: string;
  label: string;
  done: boolean;
  sunk: boolean;
}

export interface AimState {
  /** Angle in tenths of a degree (0..3599). */
  angle: number;
  /** Power 1..100. */
  power: number;
  /** Active drag flag to highlight power arc and aiming line. */
  active: boolean;
}

export interface CarpetBoardProps {
  hole: HoleDef;
  /** Landscape rotates the hole -90° (tee on left, cup on right). */
  landscape: boolean;
  /** Current player's ball position (animated or resting). */
  myBall: Point | null;
  myBallSunk?: boolean;
  myBallWater?: boolean;
  /** Stroke number (1-indexed) driving the deterministic gate phase. */
  gateStroke: number;
  /** Current animation tick for the gate (0 when idle). */
  gateTick: number;
  /** Other players' balls shown faintly. */
  ghosts: GhostBall[];
  /** Aiming preview (only on player's own active screen). */
  aim?: AimState | null;
  /** Trail points from the most recent animated putt. */
  trail?: Point[];
  /** Pointer handlers for slingshot aiming on the carpet itself. */
  onPointerDown?: (e: ReactPointerEvent<SVGSVGElement>) => void;
  onPointerMove?: (e: ReactPointerEvent<SVGSVGElement>) => void;
  onPointerUp?: (e: ReactPointerEvent<SVGSVGElement>) => void;
  onPointerCancel?: (e: ReactPointerEvent<SVGSVGElement>) => void;
  className?: string;
}

/** Eight-pointed Persian star path centered at (cx, cy). */
function star8Path(cx: number, cy: number, outerR: number, innerR: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 16; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i * Math.PI) / 8 - Math.PI / 2;
    pts.push(`${(cx + Math.cos(a) * r).toFixed(1)},${(cy + Math.sin(a) * r).toFixed(1)}`);
  }
  return `M${pts.join('L')}Z`;
}

/** Scalloped botanical tree rosette path. */
function treePath(cx: number, cy: number, r: number, lobes = 10): string {
  const pts: string[] = [];
  for (let i = 0; i < lobes * 2; i++) {
    const rr = i % 2 === 0 ? r * 1.06 : r * 0.84;
    const a = (i * Math.PI) / lobes;
    pts.push(`${(cx + Math.cos(a) * rr).toFixed(1)},${(cy + Math.sin(a) * rr).toFixed(1)}`);
  }
  return `M${pts.join('L')}Z`;
}

/** Convert a screen client point into canonical portrait hole coordinates (600×1000). */
export function clientToCourse(
  svg: SVGSVGElement,
  clientX: number,
  clientY: number,
  landscape: boolean,
): Point | null {
  const ctm = svg.getScreenCTM();
  if (!ctm) return null;
  const inv = ctm.inverse();
  const sx = inv.a * clientX + inv.c * clientY + inv.e;
  const sy = inv.b * clientX + inv.d * clientY + inv.f;
  if (!landscape) {
    return { x: sx, y: sy };
  }
  // Inverse of transform="translate(0, 600) rotate(-90)":
  // screenX = y, screenY = 600 - x  =>  x = 600 - screenY, y = screenX
  return { x: COURSE_W - sy, y: sx };
}

export function CarpetBoard({
  hole,
  landscape,
  myBall,
  myBallSunk,
  myBallWater,
  gateStroke,
  gateTick,
  ghosts,
  aim,
  trail,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  className,
}: CarpetBoardProps) {
  const uid = useId().replace(/:/g, '');
  const suffix = useTheme() === 'dark' ? '-dark' : '';
  const texture = (name: string) => `/games/minigolf/${name}${suffix}.webp`;
  const pTrim = `${uid}-trim`;
  const pBed = `${uid}-bed`;
  const pWeave = `${uid}-weave`;
  const pBorder = `${uid}-border`;
  const pFlower = `${uid}-flower`;
  const pWater = `${uid}-water`;
  const pSlope = `${uid}-slope`;

  const vw = landscape ? COURSE_H : COURSE_W;
  const vh = landscape ? COURSE_W : COURSE_H;

  const gate = hole.gate ? gateSegment(hole.gate, gateStroke, gateTick) : null;

  // Aiming line geometry in canonical course coordinates.
  const aimRad = aim ? (aim.angle * Math.PI) / 1800 : 0;
  const aimLen = aim ? 42 + aim.power * 1.9 : 0;
  const aimEnd =
    myBall && aim
      ? { x: myBall.x + Math.cos(aimRad) * aimLen, y: myBall.y + Math.sin(aimRad) * aimLen }
      : null;

  // Slingshot pullback indicator (short tail behind the ball).
  const pullLen = aim?.active ? 22 + aim.power * 0.85 : 0;
  const pullEnd =
    myBall && aim?.active
      ? { x: myBall.x - Math.cos(aimRad) * pullLen, y: myBall.y - Math.sin(aimRad) * pullLen }
      : null;

  const innerW = COURSE_W - BORDER * 2;
  const innerH = COURSE_H - BORDER * 2;

  return (
    <svg
      className={className ? `mgolf-carpet ${className}` : 'mgolf-carpet'}
      viewBox={`0 0 ${vw} ${vh}`}
      role="img"
      aria-label={`${hole.name}, par ${hole.par}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
    >
      <defs>
        {/* Fine woven carpet warp/weft texture */}
        <pattern id={pWeave} width="8" height="8" patternUnits="userSpaceOnUse">
          <rect width="8" height="8" fill="var(--mg-field)" />
          <path d="M0 0h4v4H0zM4 4h4v4H4z" fill="var(--mg-field-2)" opacity="0.55" />
          <path d="M0 2h8M0 6h8" stroke="var(--mg-weave)" strokeWidth="0.6" opacity="0.45" />
          <path d="M2 0v8M6 0v8" stroke="var(--mg-weave)" strokeWidth="0.4" opacity="0.28" />
        </pattern>

        {/* Repeating geometric border rosette pattern */}
        <pattern id={pBorder} width="32" height="32" patternUnits="userSpaceOnUse">
          <rect width="32" height="32" fill="var(--mg-border)" />
          <path
            d="M16 3L29 16L16 29L3 16Z"
            fill="var(--mg-border-2)"
            stroke="var(--mg-border-line)"
            strokeWidth="1"
          />
          <path d="M16 9L23 16L16 23L9 16Z" fill="var(--mg-madder)" opacity="0.88" />
          <circle cx="16" cy="16" r="2.8" fill="var(--mg-ivory-trim)" />
          <circle cx="0" cy="0" r="2.2" fill="var(--mg-sage-trim)" />
          <circle cx="32" cy="0" r="2.2" fill="var(--mg-sage-trim)" />
          <circle cx="0" cy="32" r="2.2" fill="var(--mg-sage-trim)" />
          <circle cx="32" cy="32" r="2.2" fill="var(--mg-sage-trim)" />
        </pattern>

        {/* Woven flower-bed rough */}
        <pattern id={pFlower} width="26" height="26" patternUnits="userSpaceOnUse">
          <rect width="26" height="26" fill="var(--mg-rough)" />
          <path d="M0 13h26M13 0v26" stroke="var(--mg-rough-2)" strokeWidth="0.7" opacity="0.5" />
          {/* Left flower */}
          <circle cx="7" cy="7" r="3.4" fill="var(--mg-blossom)" opacity="0.9" />
          <circle cx="7" cy="7" r="1.2" fill="var(--mg-ivory-trim)" />
          {/* Right flower */}
          <circle cx="20" cy="19" r="3.1" fill="var(--mg-madder)" opacity="0.82" />
          <circle cx="20" cy="19" r="1.1" fill="var(--mg-ivory-trim)" />
          {/* Small sage leaves */}
          <ellipse
            cx="18"
            cy="7"
            rx="3.4"
            ry="1.8"
            transform="rotate(-30 18 7)"
            fill="var(--mg-leaf)"
            opacity="0.8"
          />
          <ellipse
            cx="8"
            cy="20"
            rx="3.2"
            ry="1.7"
            transform="rotate(28 8 20)"
            fill="var(--mg-leaf)"
            opacity="0.8"
          />
        </pattern>

        {/* A single repeat follows all four sides, including the mitered corners. */}
        <pattern id={pTrim} width="200" height={BORDER} patternUnits="userSpaceOnUse">
          <Texture
            href={texture('border')}
            width="200"
            height={BORDER}
            preserveAspectRatio="none"
          />
        </pattern>
        <pattern id={pBed} width="156" height="208" patternUnits="userSpaceOnUse">
          <rect width="156" height="208" fill={`url(#${pFlower})`} />
          <Texture href={texture('bed')} width="156" height="208" preserveAspectRatio="none" />
        </pattern>
        {/* The two halves of the tree sheet share the original scalloped outlines. */}
        {['cypress', 'blossom'].map((kind, row) => (
          <pattern
            key={kind}
            id={`${uid}-${kind}`}
            width="1"
            height="1"
            viewBox="0 0 1 1"
            preserveAspectRatio="none"
          >
            <Texture
              href={texture('tree')}
              y={-row}
              width="1"
              height="2"
              preserveAspectRatio="none"
            />
          </pattern>
        ))}

        {/* Water channel woven ripple pattern */}
        <pattern id={pWater} width="32" height="24" patternUnits="userSpaceOnUse">
          <rect width="32" height="24" fill="var(--mg-water)" />
          <path
            d="M0 6c4-3 8-3 12 0s8 3 12 0 8-3 12 0M-4 18c4-3 8-3 12 0s8 3 12 0 8-3 12 0"
            fill="none"
            stroke="var(--mg-water-line)"
            strokeWidth="1.2"
            opacity="0.5"
          />
        </pattern>

        {/* Subtle woven chevron for slope direction (oriented along +X, rotated per slope) */}
        <pattern id={pSlope} width="22" height="22" patternUnits="userSpaceOnUse">
          <path
            d="M5 4l8 7-8 7"
            fill="none"
            stroke="var(--mg-slope-line)"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity="0.65"
          />
        </pattern>
      </defs>

      <g transform={landscape ? `translate(0, ${COURSE_W}) rotate(-90)` : undefined}>
        {/* Outer woven carpet border (acts as the perimeter wall) */}
        <rect x="0" y="0" width={COURSE_W} height={COURSE_H} fill={`url(#${pBorder})`} />
        {/* Inner framed guard stripes */}
        <rect
          x="10"
          y="10"
          width={COURSE_W - 20}
          height={COURSE_H - 20}
          fill="none"
          stroke="var(--mg-ivory-trim)"
          strokeWidth="2.5"
          opacity="0.7"
        />
        <rect
          x={BORDER - 12}
          y={BORDER - 12}
          width={innerW + 24}
          height={innerH + 24}
          fill="var(--mg-walnut)"
          stroke="var(--mg-ivory-trim)"
          strokeWidth="1.6"
        />
        <rect
          x={BORDER - 5}
          y={BORDER - 5}
          width={innerW + 10}
          height={innerH + 10}
          fill="var(--mg-madder)"
          opacity="0.82"
        />

        {[COURSE_W, COURSE_H, COURSE_W, COURSE_H].map((length, side) => (
          <path
            key={side}
            transform={`translate(${side === 1 || side === 2 ? COURSE_W : 0} ${side >= 2 ? COURSE_H : 0}) rotate(${side * 90})`}
            d={`M0 0H${length}l-${BORDER} ${BORDER}H${BORDER}Z`}
            fill={`url(#${pTrim})`}
          />
        ))}

        {/* Main woven garden carpet field */}
        <rect
          x={BORDER}
          y={BORDER}
          width={innerW}
          height={innerH}
          fill={`url(#${pWeave})`}
          stroke="var(--mg-walnut)"
          strokeWidth="3"
        />

        {/* Chahar bagh four-quarter woven garden framework (every hole has 4 planted beds & cross paths) */}
        <g className="mgolf-chahar">
          <rect
            x={BORDER + 10}
            y={BORDER + 10}
            width={innerW - 20}
            height={innerH - 20}
            fill="none"
            stroke="var(--mg-path-edge)"
            strokeWidth="2"
            opacity="0.55"
          />

          {/* Four planted garden quarter beds dividing the carpet around the cross path */}
          {[
            { x: 74, y: 120, w: 152, h: 315 },
            { x: 374, y: 120, w: 152, h: 315 },
            { x: 74, y: 565, w: 152, h: 315 },
            { x: 374, y: 565, w: 152, h: 315 },
          ].map((bed, idx) => (
            <g key={`qbed-${idx}`} opacity="0.46">
              <rect
                x={bed.x}
                y={bed.y}
                width={bed.w}
                height={bed.h}
                fill="var(--mg-bed-wash)"
                stroke="var(--mg-path-edge)"
                strokeWidth="1.8"
              />
              <rect
                x={bed.x + 8}
                y={bed.y + 8}
                width={bed.w - 16}
                height={bed.h - 16}
                fill="none"
                stroke="var(--mg-ivory-trim)"
                strokeWidth="1.1"
              />
              {/* Planted woven sprigs inside each quarter bed */}
              {[0.22, 0.5, 0.78].map((fy) => (
                <g
                  key={`sp-${fy}`}
                  transform={`translate(${bed.x + bed.w / 2} ${bed.y + bed.h * fy})`}
                >
                  <ellipse cx="-28" cy="0" rx="13" ry="6" fill="var(--mg-leaf)" opacity="0.72" />
                  <ellipse cx="28" cy="0" rx="13" ry="6" fill="var(--mg-leaf)" opacity="0.72" />
                  <ellipse
                    cx="-16"
                    cy="-15"
                    rx="9"
                    ry="4"
                    transform="rotate(-35 -16 -15)"
                    fill="var(--mg-leaf)"
                    opacity="0.65"
                  />
                  <ellipse
                    cx="16"
                    cy="-15"
                    rx="9"
                    ry="4"
                    transform="rotate(35 16 -15)"
                    fill="var(--mg-leaf)"
                    opacity="0.65"
                  />
                  <circle cx="-32" cy="-10" r="5" fill="var(--mg-blossom)" opacity="0.75" />
                  <circle cx="32" cy="-10" r="5" fill="var(--mg-blossom)" opacity="0.75" />
                  <path d={star8Path(0, 0, 14, 7)} fill="var(--mg-madder)" opacity="0.62" />
                  <circle cx="0" cy="0" r="3" fill="var(--mg-ivory-trim)" opacity="0.88" />
                </g>
              ))}
            </g>
          ))}

          {/* Cross-axial woven garden paths dividing the four beds */}
          <rect
            x={COURSE_W / 2 - 24}
            y={BORDER + 10}
            width={48}
            height={innerH - 20}
            fill="var(--mg-path)"
            stroke="var(--mg-path-edge)"
            strokeWidth="1.4"
            opacity="0.44"
          />
          <rect
            x={BORDER + 10}
            y={COURSE_H / 2 - 24}
            width={innerW - 20}
            height={48}
            fill="var(--mg-path)"
            stroke="var(--mg-path-edge)"
            strokeWidth="1.4"
            opacity="0.44"
          />
          {/* Narrow woven indigo rills along the cross axes */}
          <line
            x1={COURSE_W / 2}
            y1={BORDER + 14}
            x2={COURSE_W / 2}
            y2={COURSE_H - BORDER - 14}
            stroke="var(--mg-water-line)"
            strokeWidth="4"
            strokeDasharray="12 10"
            opacity="0.34"
          />
          <line
            x1={BORDER + 14}
            y1={COURSE_H / 2}
            x2={COURSE_W - BORDER - 14}
            y2={COURSE_H / 2}
            stroke="var(--mg-water-line)"
            strokeWidth="4"
            strokeDasharray="12 10"
            opacity="0.34"
          />
          {/* Central eight-pointed medallion where paths meet */}
          <path
            d={star8Path(COURSE_W / 2, COURSE_H / 2, 38, 20)}
            fill="var(--mg-path)"
            stroke="var(--mg-path-edge)"
            strokeWidth="1.6"
            opacity="0.48"
          />
          <path
            d={star8Path(COURSE_W / 2, COURSE_H / 2, 22, 11)}
            fill="var(--mg-madder)"
            opacity="0.28"
          />
          <circle
            cx={COURSE_W / 2}
            cy={COURSE_H / 2}
            r="6"
            fill="var(--mg-ivory-trim)"
            opacity="0.55"
          />

          {/* Ornamental corner rosettes framed into the carpet border */}
          {[
            [26, 26],
            [COURSE_W - 26, 26],
            [26, COURSE_H - 26],
            [COURSE_W - 26, COURSE_H - 26],
          ].map(([cx, cy], idx) => (
            <path
              key={`cr-${idx}`}
              d={star8Path(cx!, cy!, 16, 8)}
              fill="var(--mg-madder)"
              stroke="var(--mg-ivory-trim)"
              strokeWidth="1.2"
              opacity="0.94"
            />
          ))}
        </g>

        <Texture
          href={texture('field')}
          x={BORDER}
          y={BORDER}
          width={innerW}
          height={innerH}
          preserveAspectRatio="none"
        />
        <rect
          x={BORDER}
          y={BORDER}
          width={innerW}
          height={innerH}
          fill="var(--mg-field)"
          fillOpacity="0.28"
          stroke="var(--mg-walnut)"
          strokeWidth="3"
        />

        {/* Flower-bed rough areas */}
        {hole.rough.map((r, i) => (
          <g key={`r-${i}`}>
            <rect
              x={r.x}
              y={r.y}
              width={r.w}
              height={r.h}
              fill={`url(#${pBed})`}
              stroke="var(--mg-walnut)"
              strokeWidth="2"
            />
            <rect
              x={r.x + 4}
              y={r.y + 4}
              width={r.w - 8}
              height={r.h - 8}
              fill="none"
              stroke="var(--mg-ivory-trim)"
              strokeWidth="1"
              opacity="0.45"
            />
          </g>
        ))}

        {/* Sloped woven terraces */}
        {hole.slopes.map((s, i) => {
          const angDeg = (Math.atan2(s.ay, s.ax) * 180) / Math.PI;
          const cx = s.x + s.w / 2;
          const cy = s.y + s.h / 2;
          const clipId = `${uid}-sc-${i}`;
          return (
            <g key={`s-${i}`}>
              <defs>
                <clipPath id={clipId}>
                  <rect x={s.x} y={s.y} width={s.w} height={s.h} />
                </clipPath>
              </defs>
              <rect
                x={s.x}
                y={s.y}
                width={s.w}
                height={s.h}
                fill="var(--mg-slope)"
                stroke="var(--mg-guide)"
                strokeWidth="1.5"
                strokeDasharray="4 4"
              />
              <g clipPath={`url(#${clipId})`}>
                <g transform={`rotate(${angDeg.toFixed(1)} ${cx} ${cy})`}>
                  <rect
                    x={cx - Math.max(s.w, s.h)}
                    y={cy - Math.max(s.w, s.h)}
                    width={Math.max(s.w, s.h) * 2}
                    height={Math.max(s.w, s.h) * 2}
                    fill={`url(#${pSlope})`}
                  />
                </g>
              </g>
            </g>
          );
        })}

        {/* Water channels */}
        {hole.water.map((w, i) => (
          <g key={`w-${i}`}>
            <rect
              x={w.x}
              y={w.y}
              width={w.w}
              height={w.h}
              fill={`url(#${pWater})`}
              stroke="var(--mg-walnut)"
              strokeWidth="2.5"
            />
            <rect
              x={w.x + 3.5}
              y={w.y + 3.5}
              width={w.w - 7}
              height={w.h - 7}
              fill="none"
              stroke="var(--mg-ivory-trim)"
              strokeWidth="1.2"
              opacity="0.5"
            />
          </g>
        ))}

        {/* Circular fountain water pools */}
        {hole.waterCircles.map((c, i) => (
          <g key={`wc-${i}`}>
            <circle
              cx={c.x}
              cy={c.y}
              r={c.r}
              fill={`url(#${pWater})`}
              stroke="var(--mg-walnut)"
              strokeWidth="4"
            />
            <circle
              cx={c.x}
              cy={c.y}
              r={c.r - 5}
              fill="none"
              stroke="var(--mg-ivory-trim)"
              strokeWidth="1.4"
              opacity="0.55"
            />
            <path d={star8Path(c.x, c.y, 18, 9)} fill="var(--mg-water-line)" opacity="0.3" />
          </g>
        ))}

        {/* Quiet woven fish silhouettes in the water */}
        {hole.fish?.map((f, i) => (
          <g
            key={`f-${i}`}
            transform={`translate(${f.x} ${f.y}) rotate(${f.angle}) scale(${f.scale ?? 1})`}
            opacity="0.72"
          >
            <path
              d="M-13 0c4-5 12-5 18 0-6 5-14 5-18 0zM-13 0l-6-4v8z"
              fill={i % 2 === 0 ? 'var(--mg-fish-a)' : 'var(--mg-fish-b)'}
            />
            <circle cx="2" cy="-1" r="1.2" fill="var(--mg-water)" />
          </g>
        ))}

        {/* Tee carpet mat */}
        <g transform={`translate(${hole.tee.x} ${hole.tee.y})`}>
          <path
            d={star8Path(0, 0, 22, 13)}
            fill="var(--mg-madder)"
            opacity="0.34"
            stroke="var(--mg-ivory-trim)"
            strokeWidth="1.2"
          />
          <circle r="4" fill="var(--mg-ivory-trim)" opacity="0.75" />
        </g>

        {/* Hole cup: eight-pointed star medallion */}
        <g transform={`translate(${hole.cup.x} ${hole.cup.y})`}>
          <path
            d={star8Path(0, 0, CUP_R + 14, CUP_R + 2)}
            fill="var(--mg-madder)"
            stroke="var(--mg-ivory-trim)"
            strokeWidth="1.8"
          />
          <path
            d={star8Path(0, 0, CUP_R + 5, CUP_R - 4)}
            fill="var(--mg-indigo-trim)"
            stroke="var(--mg-ivory-trim)"
            strokeWidth="1.2"
          />
          <circle
            r={CUP_R - 4}
            fill="var(--mg-cup)"
            stroke="var(--mg-ivory-trim)"
            strokeWidth="1.8"
          />
          <circle r={CUP_R - 10} fill="var(--mg-cup-deep)" />
        </g>

        {/* Static curb walls */}
        {hole.walls.map((w, i) => {
          const sw = (w.thick ?? 8) * 2;
          return (
            <g key={`wl-${i}`}>
              <line
                x1={w.x1}
                y1={w.y1}
                x2={w.x2}
                y2={w.y2}
                stroke="var(--mg-wall-shadow)"
                strokeWidth={sw + 4}
                strokeLinecap="round"
                transform="translate(2 3)"
                opacity="0.32"
              />
              <line
                x1={w.x1}
                y1={w.y1}
                x2={w.x2}
                y2={w.y2}
                stroke="var(--mg-walnut)"
                strokeWidth={sw}
                strokeLinecap="round"
              />
              <line
                x1={w.x1}
                y1={w.y1}
                x2={w.x2}
                y2={w.y2}
                stroke="var(--mg-wall-ridge)"
                strokeWidth={Math.max(2, sw * 0.34)}
                strokeLinecap="round"
              />
            </g>
          );
        })}

        {/* Moving sluice gate (if present on this hole) */}
        {hole.gate && gate && (
          <g className="mgolf-gate">
            {/* Guide rail slot */}
            <line
              x1={hole.gate.x1}
              y1={hole.gate.y1}
              x2={hole.gate.x2}
              y2={hole.gate.y2}
              stroke="var(--mg-guide)"
              strokeWidth="4"
              strokeDasharray="6 6"
              opacity="0.55"
            />
            <line
              x1={gate.x1}
              y1={gate.y1}
              x2={gate.x2}
              y2={gate.y2}
              stroke="var(--mg-walnut)"
              strokeWidth={(gate.thick ?? 10) * 2 + 2}
              strokeLinecap="round"
            />
            <line
              x1={gate.x1}
              y1={gate.y1}
              x2={gate.x2}
              y2={gate.y2}
              stroke="var(--mg-madder)"
              strokeWidth={(gate.thick ?? 10) * 1.15}
              strokeLinecap="round"
            />
            <line
              x1={gate.x1}
              y1={gate.y1}
              x2={gate.x2}
              y2={gate.y2}
              stroke="var(--mg-ivory-trim)"
              strokeWidth="2.2"
              strokeDasharray="8 6"
              strokeLinecap="round"
            />
          </g>
        )}

        {/* Circular bumpers (cypress, blossom, carved fountain stone) */}
        {hole.bumpers.map((b, i) => (
          <g key={`b-${i}`}>
            <circle
              cx={b.x + 3}
              cy={b.y + 4}
              r={b.r + 1}
              fill="var(--mg-wall-shadow)"
              opacity="0.28"
            />
            {b.kind === 'cypress' && (
              <>
                <path
                  d={treePath(b.x, b.y, b.r, 11)}
                  fill="var(--mg-cypress)"
                  stroke="var(--mg-walnut)"
                  strokeWidth="2.2"
                />
                <path
                  d={treePath(b.x, b.y, b.r * 0.62, 8)}
                  fill="var(--mg-cypress-2)"
                  opacity="0.9"
                />
                <circle cx={b.x} cy={b.y} r="4.5" fill="var(--mg-walnut)" />
              </>
            )}
            {b.kind === 'blossom' && (
              <>
                <path
                  d={treePath(b.x, b.y, b.r, 9)}
                  fill="var(--mg-blossom)"
                  stroke="var(--mg-madder)"
                  strokeWidth="2"
                />
                <path
                  d={treePath(b.x, b.y, b.r * 0.58, 7)}
                  fill="var(--mg-blossom-2)"
                  opacity="0.88"
                />
                <circle cx={b.x} cy={b.y} r="4" fill="var(--mg-ivory-trim)" />
              </>
            )}
            {b.kind !== 'stone' && (
              <path
                d={treePath(b.x, b.y, b.r, b.kind === 'cypress' ? 11 : 9)}
                fill={`url(#${uid}-${b.kind})`}
                stroke="var(--mg-ivory-trim)"
                strokeWidth="1.4"
              />
            )}
            {b.kind === 'stone' && (
              <>
                <path
                  d={star8Path(b.x, b.y, b.r + 1, b.r - 3)}
                  fill="var(--mg-stone)"
                  stroke="var(--mg-walnut)"
                  strokeWidth="2.4"
                />
                <path
                  d={star8Path(b.x, b.y, b.r * 0.56, b.r * 0.36)}
                  fill="var(--mg-ivory-trim)"
                  opacity="0.6"
                />
              </>
            )}
          </g>
        ))}

        {/* Recent shot ribbon trail */}
        {trail && trail.length > 1 && (
          <polyline
            points={trail.map((p) => `${p.x},${p.y}`).join(' ')}
            fill="none"
            stroke="var(--mg-ivory-trim)"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray="6 6"
            opacity="0.72"
          />
        )}

        {/* Other players' balls (faint) */}
        {ghosts.map((g) => (
          <g
            key={g.id}
            transform={`translate(${g.x} ${g.y})`}
            opacity={g.sunk ? 0.25 : 0.45}
            aria-hidden="true"
          >
            <circle r={BALL_R - 1} fill="var(--mg-ball)" stroke={g.tint} strokeWidth="3.2" />
            <circle r="3.5" fill={g.tint} />
          </g>
        ))}

        {/* Slingshot aim line & power tail */}
        {myBall && aim && aimEnd && !myBallSunk && (
          <g className="mgolf-aim" aria-hidden="true">
            {pullEnd && (
              <line
                x1={myBall.x}
                y1={myBall.y}
                x2={pullEnd.x}
                y2={pullEnd.y}
                stroke="var(--mg-madder)"
                strokeWidth="4"
                strokeLinecap="round"
                opacity="0.85"
              />
            )}
            <line
              x1={myBall.x}
              y1={myBall.y}
              x2={aimEnd.x}
              y2={aimEnd.y}
              stroke="var(--mg-ball-ink)"
              strokeWidth="4.5"
              strokeDasharray="7 8"
              strokeLinecap="round"
              opacity="0.4"
            />
            <line
              x1={myBall.x}
              y1={myBall.y}
              x2={aimEnd.x}
              y2={aimEnd.y}
              stroke="var(--mg-ball)"
              strokeWidth="2.8"
              strokeDasharray="7 8"
              strokeLinecap="round"
            />
            <circle
              cx={aimEnd.x}
              cy={aimEnd.y}
              r="5.5"
              fill={aim.active ? 'var(--mg-madder)' : 'var(--mg-ball)'}
              stroke="var(--mg-ball-ink)"
              strokeWidth="2"
            />
          </g>
        )}

        {/* Current player's ball (crisp ivory with strong dark outline) */}
        {myBall && (
          <g transform={`translate(${myBall.x} ${myBall.y})`}>
            {myBallWater && (
              <circle
                r={BALL_R + 12}
                fill="none"
                stroke="var(--mg-ivory-trim)"
                strokeWidth="2.5"
                opacity="0.8"
              />
            )}
            <circle cx="2" cy="3" r={BALL_R} fill="var(--mg-wall-shadow)" opacity="0.38" />
            <circle
              r={myBallSunk ? BALL_R * 0.65 : BALL_R}
              fill="var(--mg-ball)"
              stroke="var(--mg-ball-ink)"
              strokeWidth="3.2"
              opacity={myBallSunk ? 0.8 : 1}
            />
            <circle cx="-4" cy="-4" r="3.2" fill="#ffffff" opacity="0.85" />
          </g>
        )}
      </g>
    </svg>
  );
}
