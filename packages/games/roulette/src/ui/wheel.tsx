'use client';

import { useId, useLayoutEffect, useRef } from 'react';
import { useTheme } from '@jackdaw/ui';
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
  /** The pockets this player's bets cover, studded with brass. */
  covered?: ReadonlySet<number>;
  className?: string;
}

/*
 * The wheel lies in a carved bowl seen from in front and above: a circle on it is drawn as an
 * ellipse TILT as tall as it is wide, and a height moves a point straight up the page. The
 * figures stand up around it like the ones in a pop-up book.
 */
const CX = 300;
const CY = 300;
const TILT = 0.62;
const SLICE_DEG = 360 / WHEEL_ORDER.length;

const RIM_OUT = 226;
const RIM_IN = 210;
const RIM_Z = 16;
const FOOT_Z = -46;
/** The numbered ring, and the pockets sunk inside it. */
const RING_OUT = 178;
const RING_IN = 146;
const POCKET_IN = 112;
const SUNK_Z = -11;
/** Where the ball runs and where it comes to rest. */
const TRACK_R = 194;
const REST_R = 126;

const cos = (deg: number) => Math.cos((deg * Math.PI) / 180);
const sin = (deg: number) => Math.sin((deg * Math.PI) / 180);
export const f = (n: number) => n.toFixed(2);

/** A point on the wheel's own flat face, 0 degrees at the back. */
export const flat = (r: number, deg: number): [number, number] => [r * sin(deg), -r * cos(deg)];
/** The same point on the page, at a height. */
const at = (r: number, deg: number, z: number): [number, number] => {
  const [x, y] = flat(r, deg);
  return [CX + x, CY + y * TILT - z];
};

export function wedge(rIn: number, rOut: number, start: number, end: number): string {
  const [x1, y1] = flat(rOut, start);
  const [x2, y2] = flat(rOut, end);
  const [x3, y3] = flat(rIn, end);
  const [x4, y4] = flat(rIn, start);
  return `M${f(x1)} ${f(y1)}A${rOut} ${rOut} 0 0 1 ${f(x2)} ${f(y2)}L${f(x3)} ${f(y3)}A${rIn} ${rIn} 0 0 0 ${f(x4)} ${f(y4)}Z`;
}

function Disc({ r, z, className }: { r: number; z: number; className: string }) {
  return <ellipse cx={CX} cy={CY - z} rx={r} ry={r * TILT} className={className} />;
}

/** The front of an upright drum, from its foot to its top. */
const drum = (r: number, low: number, high: number) =>
  `M${CX - r} ${CY - high}V${CY - low}A${r} ${r * TILT} 0 0 0 ${CX + r} ${CY - low}V${CY - high}A${r} ${r * TILT} 0 0 1 ${CX - r} ${CY - high}Z`;

/** Round arches cut around the front of a drum, narrower as they turn away. */
const arcade = (r: number, low: number, high: number, n: number) =>
  Array.from({ length: n }, (_, i) => {
    const step = 180 / n;
    const a = 90 + i * step + step * 0.16;
    const b = 90 + (i + 1) * step - step * 0.16;
    const [x1, y1] = at(r, a, low);
    const [x2, y2] = at(r, a, high);
    const [x3, y3] = at(r, b, high);
    const [x4, y4] = at(r, b, low);
    const [mx, my] = at(r, (a + b) / 2, high + (high - low) * 0.42);
    return `M${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}Q${f(mx)} ${f(my)} ${f(x3)} ${f(y3)}L${f(x4)} ${f(y4)}Z`;
  }).join('');

/**
 * The six riders of the Hortus Deliciarum's wheel, around the bowl's rim, four of them still
 * holding their piece of the old wooden one: [x, y, width, height],
 * then the middle of the head, which wears the ring when the rider is you.
 */
const RIDERS = {
  climb: [71, 20, 130, 174, 109, 38],
  hang: [78, 368, 116, 174, 95, 399],
  fall: [391, 34, 164, 167, 520, 60],
  drop: [446, 358, 93, 201, 522, 517],
  fallen: [240, 436, 112, 152, 295, 557],
  reign: [212, -14, 176, 186, 300, 17],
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

function Figure({ rider, mine }: { rider: Rider; mine: boolean }) {
  const [x, y, width, height, hx, hy] = RIDERS[rider];
  return (
    <g>
      {mine && <circle cx={hx} cy={hy} r="33" className="rlt-mine" />}
      <image href={`/games/roulette/${rider}.webp`} {...{ x, y, width, height }} />
    </g>
  );
}

/** Where the floor meets the wall. */
const WALL_Y = 196;

const SPIN_MS = 2400;

/** The ball's run: against the wheel around the track, then down into the pocket in two hops. */
function ballRun(): Keyframe[] {
  const steps = 72;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const deg = 180 + 1440 * (1 - t) ** 2.4;
    const drop = Math.min(1, Math.max(0, (t - 0.55) / 0.2));
    const hop = t > 0.75 ? Math.abs(Math.sin((t - 0.75) * 4 * Math.PI * 2)) * 16 * (1 - t) * 4 : 0;
    const r = TRACK_R + (REST_R - TRACK_R) * drop;
    const [x, y] = at(r, deg, 6 + (SUNK_Z - 6) * drop + hop + 6);
    return { transform: `translate(${f(x)}px, ${f(y)}px)` };
  });
}

function Ball({ settledCount }: { settledCount: number }) {
  const ref = useRef<SVGGElement>(null);
  const seen = useRef(settledCount);
  useLayoutEffect(() => {
    if (seen.current === settledCount) return;
    seen.current = settledCount;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const run = ref.current?.animate(ballRun(), { duration: SPIN_MS, easing: 'linear' });
    return () => run?.cancel();
  }, [settledCount]);
  if (settledCount === 0) return null;
  const [x, y] = at(REST_R, 180, SUNK_Z + 6);
  return (
    <g ref={ref} style={{ transform: `translate(${f(x)}px, ${f(y)}px)` }}>
      <ellipse cy="7" rx="8" ry="4" className="rlt-ball__shade" />
      <circle r="9.5" className="rlt-ball" />
      <circle cx="-2.6" cy="-3" r="2.2" className="rlt-ball__glint" />
    </g>
  );
}

/**
 * Fortune's wheel with the real single-zero European order. The wheel turns in its bowl, the
 * ball runs the other way, and the pocket it drops into stops at the front, nearest the player.
 */
export function FortuneWheel({
  pocket,
  settledCount,
  spinning,
  landed,
  myStanding,
  covered,
  className,
}: WheelProps) {
  const floor = useId();
  const dark = useTheme() === 'dark';
  const targetIdx = pocket !== null ? WHEEL_ORDER.indexOf(pocket) : 0;
  // Three full turns a spin, always forward, ending with the landed pocket at the front.
  const rotDeg = settledCount * 1080 + 180 - targetIdx * SLICE_DEG;
  const turn = { transform: `rotate(${f(rotDeg)}deg)` };
  const rotor = `rlt-rotor${spinning ? ' is-spinning' : ''}`;
  const lay = (z: number) => `translate(${CX} ${CY - z}) scale(1 ${TILT})`;

  const mine = myStanding === null || myStanding === undefined ? null : riderFor(myStanding);
  const ariaPocket =
    pocket !== null && landed
      ? `Wheel of Fortune landed on ${pocket} (${pocketColor(pocket) === 'green' ? 'zero' : pocketColor(pocket)})`
      : 'Wheel of Fortune';
  const inkOf = (n: number) => ({ red: 'madder', black: 'slate', green: 'zero' })[pocketColor(n)];

  return (
    <svg
      className={className ? `rlt-wheel ${className}` : 'rlt-wheel'}
      viewBox="46 -18 520 608"
      role="img"
      aria-label={ariaPocket}
    >
      {/* A tiled floor running back to the wall, wider than any screen */}
      <defs>
        <pattern
          id={floor}
          width="240"
          height="240"
          patternUnits="userSpaceOnUse"
          patternTransform={`translate(300 0) scale(1 ${TILT})`}
        >
          <image
            href={`/games/roulette/ground${dark ? '-dark' : ''}.webp`}
            width="240"
            height="240"
          />
        </pattern>
      </defs>
      <rect x="-1700" y={WALL_Y} width="4000" height="2000" fill={`url(#${floor})`} />
      <rect x="-1700" y={WALL_Y} width="4000" height="2000" className="rlt-floorwash" />
      <rect x="-1700" y={WALL_Y - 15} width="4000" height="15" className="rlt-skirting" />

      {/* The bowl: its shadow, its carved side, its rim and the track sloping down inside */}
      <ellipse
        cx={CX + 10}
        cy={CY - FOOT_Z + 8}
        rx={RIM_OUT + 14}
        ry={(RIM_OUT + 14) * TILT}
        className="rlt-shade"
      />
      <path d={drum(RIM_OUT, FOOT_Z, RIM_Z)} className="rlt-wall" />
      <path d={arcade(RIM_OUT, FOOT_Z + 9, -8, 21)} className="rlt-arcade" />
      <path d={drum(RIM_OUT, RIM_Z - 9, RIM_Z)} className="rlt-lip" />
      <Disc r={RIM_OUT} z={RIM_Z} className="rlt-rim" />
      <Disc r={RIM_IN} z={RIM_Z} className="rlt-slope" />
      <Disc r={(RIM_IN + RING_OUT) / 2 + 3} z={RIM_Z / 2} className="rlt-slope is-low" />
      {Array.from({ length: 8 }, (_, i) => {
        const [x, y] = at(TRACK_R + 2, i * 45 + 22.5, RIM_Z / 2);
        return <path key={i} d={`M${f(x - 7)} ${f(y)}l7-4.5 7 4.5-7 4.5z`} className="rlt-stud" />;
      })}

      {/* The king has the seat at the top, with one climbing to him and one losing his hold */}
      <Figure rider="reign" mine={mine === 'reign'} />
      <Figure rider="climb" mine={mine === 'climb'} />
      <Figure rider="fall" mine={mine === 'fall'} />

      {/* The pockets, sunk below the numbers */}
      <Disc r={RING_OUT} z={0} className="rlt-well" />
      <g transform={lay(SUNK_Z)}>
        <g className={rotor} style={turn}>
          {WHEEL_ORDER.map((num, i) => (
            <path
              key={num}
              d={wedge(POCKET_IN - 12, RING_IN, (i - 0.5) * SLICE_DEG, (i + 0.5) * SLICE_DEG)}
              className={`rlt-floor is-${inkOf(num)}`}
            />
          ))}
        </g>
      </g>
      {[-6, 0].map((z) => (
        <g key={z} transform={lay(z)}>
          <g className={rotor} style={turn}>
            <path
              d={WHEEL_ORDER.map((_, i) => {
                const [x1, y1] = flat(POCKET_IN, (i + 0.5) * SLICE_DEG);
                const [x2, y2] = flat(RING_IN, (i + 0.5) * SLICE_DEG);
                return `M${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}`;
              }).join('')}
              className={`rlt-fret${z ? ' is-low' : ''}`}
            />
          </g>
        </g>
      ))}

      {/* The numbered ring */}
      <g transform={lay(0)}>
        <g className={rotor} style={turn}>
          {WHEEL_ORDER.map((num, i) => {
            const mid = i * SLICE_DEG;
            const [tx, ty] = flat((RING_IN + RING_OUT) / 2 - 2, mid);
            const won = landed && pocket === num && settledCount > 0;
            return (
              <g key={num}>
                <path
                  d={wedge(RING_IN, RING_OUT, mid - SLICE_DEG / 2, mid + SLICE_DEG / 2)}
                  className={`rlt-cell is-${inkOf(num)}${won ? ' is-won' : ''}`}
                />
                {covered?.has(num) && (
                  <path
                    d={wedge(RING_OUT - 1, RING_OUT + 9, mid - 4.4, mid + 4.4)}
                    className="rlt-cover"
                  />
                )}
                <text
                  transform={`translate(${f(tx)} ${f(ty)}) rotate(${f(mid + 180)}) scale(1 1.3)`}
                  textAnchor="middle"
                  dominantBaseline="central"
                  className="rlt-num"
                >
                  {num}
                </text>
              </g>
            );
          })}
        </g>
      </g>

      <Ball settledCount={settledCount} />

      {/* Fortune's stepped throne turns with the wheel; she doesn't */}
      <path d={drum(POCKET_IN, SUNK_Z, 8)} className="rlt-step" />
      <Disc r={POCKET_IN} z={8} className="rlt-tread" />
      <g transform={lay(8)}>
        <g className={rotor} style={turn}>
          <path
            d={Array.from({ length: 12 }, (_, i) => {
              const [x1, y1] = flat(74, i * 30);
              const [x2, y2] = flat(POCKET_IN, i * 30);
              return `M${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}`;
            }).join('')}
            className="rlt-inlay"
          />
        </g>
      </g>
      <Disc r={76} z={24} className="rlt-tread is-dark" />
      <image
        href="/games/roulette/fortune.webp"
        x={CX - 78}
        y={CY - 140}
        width="156"
        height="156"
      />
      <path d={drum(76, 8, 24)} className="rlt-step" />
      <path d={arcade(76, 11, 16, 13)} className="rlt-arcade" />

      <Figure rider="hang" mine={mine === 'hang'} />
      <Figure rider="drop" mine={mine === 'drop'} />

      {/* The pointer, on the rim at the front */}
      <path
        d={`M${CX - 13} ${CY + RIM_OUT * TILT - RIM_Z + 7}h26l-13-23z`}
        className="rlt-pointer"
      />
      <ellipse cx="298" cy="574" rx="74" ry="16" className="rlt-shade" />
      <Figure rider="fallen" mine={mine === 'fallen'} />
    </svg>
  );
}
