'use client';

import { prefersReducedMotion, RollingSvgDie } from '@jackdaw/ui';
import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { pipOf, pointOf, type PlayedStep, type Position, type Side } from '../board';
import type { TurnLog } from '../rules';

/**
 * The tables: a folding wooden case with a band of small triangles let into the frame and the bar,
 * and points inlaid in bone and teal, each with its own line, dots and lozenge. Checkers are carved
 * with a rosette, one side bone and the other dark wood. Drawn as one SVG.
 *
 * The case is as tall as the room it gets: long points on a phone held upright, the usual wide
 * board on a laptop or a TV.
 *
 * The board turns to the viewer: their home board is always bottom right and their checkers
 * travel counterclockwise to it. A TV sees it from Ivory's side.
 */

/** A place on the board: an absolute point 'p1'..'p24', the bar, or borne off. */
export type LocKey = `p${number}` | 'bar' | 'off';

export interface Flight {
  side: Side;
  from: LocKey;
  /** Points it touches down on along the way. */
  via?: LocKey[];
  to: LocKey;
  /** Knocked off its point: it's flipped into the air and lands on the bar. */
  hit?: boolean;
  /** ms */
  delay: number;
}
/** How long one step of a slide takes, and a knocked checker's tumble. */
const STEP_MS = 400;
const TUMBLE_MS = 820;

export const VB_W = 960;
export const VB_H = 660;
const F = 22; // frame
const W = 64; // point width
const R = 29; // checker radius
const MAX_H = 1220;

/** The case's measures at a given height: its middle and how long the points are. */
interface Geo {
  H: number;
  MID: number;
  PH: number;
}
const geo = (H: number): Geo => ({ H, MID: H / 2, PH: H / 2 - 72 });
const BAR_X = 436;
const TRAY_X = 902;
const RIGHT0 = 466;

export function locOf(side: Side, pip: number): LocKey {
  if (pip >= 25) return 'bar';
  if (pip <= 0) return 'off';
  return `p${pointOf(side, pip)}`;
}

/** The viewer-relative column (0..11, left to right) and row of a board point. */
function place(viewer: Side, point: number): { x: number; top: boolean } {
  const pip = pipOf(viewer, point);
  const top = pip > 12;
  const col = top ? pip - 13 : 12 - pip;
  const x = col < 6 ? F + col * W + W / 2 : RIGHT0 + (col - 6) * W + W / 2;
  return { x, top };
}

function stepFor(n: number, room: number): number {
  if (n <= 1) return 2 * R;
  return Math.min(2 * R, (room - 2 * R) / (n - 1));
}

/** Center of the k-th checker (0 at the base) of a stack of n at a place. */
function slot(
  { H, MID, PH }: Geo,
  viewer: Side,
  key: LocKey,
  side: Side,
  k: number,
  n: number,
): { x: number; y: number } {
  if (key === 'bar') {
    const step = stepFor(Math.max(n, 1), MID - 100);
    const down = side === viewer;
    return { x: BAR_X, y: down ? MID + 44 + k * step : MID - 44 - k * step };
  }
  if (key === 'off') {
    const down = side === viewer;
    return { x: TRAY_X, y: down ? H - F - 12 - k * 16 : F + 12 + k * 16 };
  }
  const { x, top } = place(viewer, Number(key.slice(1)));
  const step = stepFor(Math.max(n, 1), PH);
  return { x, y: top ? F + R + k * step : H - F - R - k * step };
}

function count(pos: Position, key: LocKey, side: Side): number {
  if (key === 'bar') return pos.bar[side];
  if (key === 'off') return pos.off[side];
  const v = pos.points[Number(key.slice(1)) - 1] ?? 0;
  return side === 0 ? Math.max(0, v) : Math.max(0, -v);
}

/** Who has checkers on a point. */
function owner(pos: Position, point: number): Side | null {
  const v = pos.points[point - 1] ?? 0;
  return v > 0 ? 0 : v < 0 ? 1 : null;
}

/** The checkers that moved in a turn, joined into one slide per checker, plus any it hit. */
export function flightsOf(entry: TurnLog | null): Flight[] {
  if (!entry || entry.kind !== 'move' || !entry.steps) return [];
  return flightsFor(entry.side, entry.steps);
}

export function flightsFor(side: Side, steps: readonly PlayedStep[]): Flight[] {
  const chains: { stops: number[]; hits: { pip: number; leg: number }[] }[] = [];
  for (const step of steps) {
    let chain = chains.find((c) => c.stops.at(-1) === step.from && step.from < 25);
    if (chain) chain.stops.push(step.to);
    else chains.push((chain = { stops: [step.from, step.to], hits: [] }));
    if (step.hit) chain.hits.push({ pip: step.to, leg: chain.stops.length - 1 });
  }
  const out: Flight[] = [];
  let start = 0;
  for (const { stops, hits } of chains) {
    const keys = stops.map((pip) => locOf(side, pip));
    out.push({ side, from: keys[0]!, via: keys.slice(1, -1), to: keys.at(-1)!, delay: start });
    for (const { pip, leg } of hits)
      out.push({
        side: side === 0 ? 1 : 0,
        from: locOf(side, pip),
        to: 'bar',
        hit: true,
        // The slide is nearly there when it strikes.
        delay: start + leg * STEP_MS - 90,
      });
    start += (stops.length - 1) * STEP_MS - 80;
  }
  return out;
}

interface At {
  x: number;
  y: number;
}
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (1 - t) ** 2 * 2);

/**
 * A slide along the board, stop by stop, as offsets from where the checker ends up. Each leg draws
 * the checker off its point, along the open middle and back in, as a hand would push it.
 */
function slideFrames(stops: At[], mid: number): Keyframe[] {
  const end = stops.at(-1)!;
  const frames: Keyframe[] = [];
  const N = 14;
  for (let leg = 1; leg < stops.length; leg++) {
    const a = stops[leg - 1]!;
    const b = stops[leg]!;
    const lane = (p: At) => p.y + (mid - p.y) * 0.55;
    for (let i = leg === 1 ? 0 : 1; i <= N; i++) {
      const t = ease(i / N);
      const u = 1 - t;
      const mix = (p: number, q: number, v: number, w: number) =>
        u ** 3 * p + 3 * u * u * t * q + 3 * u * t * t * v + t ** 3 * w;
      const x = mix(a.x, a.x, b.x, b.x) - end.x;
      const y = mix(a.y, lane(a), lane(b), b.y) - end.y;
      const lift = 1 + 0.1 * Math.sin(Math.PI * (i / N));
      frames.push({
        transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${lift.toFixed(3)})`,
      });
    }
  }
  return frames;
}

/** A knocked checker: up toward you, over and over, then a knock and a settle on the bar. */
function tumbleFrames(from: At, end: At): Keyframe[] {
  const N = 24;
  const dx = from.x - end.x;
  const dy = from.y - end.y;
  const frames: Keyframe[] = Array.from({ length: N + 1 }, (_, i) => {
    const t = i / N;
    const high = Math.sin(Math.PI * t);
    const turn = Math.cos(4 * Math.PI * ease(t));
    const flat = Math.sign(turn || 1) * Math.max(0.12, Math.abs(turn));
    return {
      offset: t * 0.8,
      transform: `translate(${(dx * (1 - t)).toFixed(1)}px, ${(dy * (1 - t) - 46 * high).toFixed(1)}px) rotate(${(-200 * (1 - t)).toFixed(0)}deg) scale(${(1 + 0.75 * high).toFixed(3)}) scaleY(${flat.toFixed(3)})`,
    };
  });
  frames.push(
    { offset: 0.86, transform: 'scale(1.1, 0.9)' },
    { offset: 0.93, transform: 'translateY(-7px) scale(1.03)' },
    { offset: 1, transform: 'none' },
  );
  return frames;
}

/** A checker that plays its flight once, when it's put on the board. */
function Moving({
  frames,
  ms,
  delay,
  children,
  ...rest
}: {
  frames: Keyframe[];
  ms: number;
  delay: number;
  className: string;
  transform?: string;
  children: ReactNode;
}) {
  const el = useRef<SVGGElement>(null);
  const flight = useRef({ frames, ms, delay });
  useLayoutEffect(() => {
    const body = el.current?.querySelector('.bgm-ck__body');
    if (!body || prefersReducedMotion()) return;
    const { frames: f, ms: duration, delay: wait } = flight.current;
    const run = body.animate(f, { duration, delay: wait, fill: 'backwards' });
    return () => run.cancel();
  }, []);
  return (
    <g ref={el} {...rest}>
      {children}
    </g>
  );
}

/** "24/18 13/11*": the turn in the usual notation, in the mover's own count. */
export function notation(steps: readonly PlayedStep[]): string {
  return steps
    .map((s) => `${s.from === 25 ? 'bar' : s.from}/${s.to === 0 ? 'off' : s.to}${s.hit ? '*' : ''}`)
    .join(' ');
}

export interface TablesProps {
  pos: Position;
  viewer: Side;
  /** The dice on the board and whose they are. */
  dice: readonly number[] | null;
  diceSide: Side | null;
  /** How many of `dice` (from the left) are spent. */
  spent?: number;
  /** Changes when the dice are rolled, so they tumble once. */
  rollKey?: string | number;
  cube: number;
  cubeOwner: Side | null;
  showCube: boolean;
  /** Places a checker may be picked up from. */
  movable?: ReadonlySet<LocKey>;
  selected?: LocKey | null;
  /** Places the selected checker may go. */
  targets?: ReadonlySet<LocKey>;
  onLoc?: (key: LocKey) => void;
  flights?: Flight[];
  /** Change to replay the flights. */
  flightKey?: string | number;
  /** Point numbers on the frame, in the viewer's count (TV). */
  numbers?: boolean;
  label: string;
  className?: string;
}

export function Tables({
  pos,
  viewer,
  dice,
  diceSide,
  spent = 0,
  rollKey,
  cube,
  cubeOwner,
  showCube,
  movable,
  selected,
  targets,
  onLoc,
  flights = [],
  flightKey,
  numbers,
  label,
  className,
}: TablesProps) {
  const uid = useId().replace(/:/g, '');
  const svg = useRef<SVGSVGElement>(null);
  const [H, setH] = useState(VB_H);
  // Take the shape of the space around the board, between the usual wide one and a tall one.
  useLayoutEffect(() => {
    const box = svg.current?.parentElement;
    if (!box) return;
    const fit = () => {
      const { clientWidth: w, clientHeight: h } = box;
      if (w && h) setH(Math.round(Math.min(MAX_H, Math.max(VB_H, (VB_W * h) / w))));
    };
    fit();
    const seen = new ResizeObserver(fit);
    seen.observe(box);
    return () => seen.disconnect();
  }, []);
  const g = geo(H);
  const { MID, PH } = g;
  const other: Side = viewer === 0 ? 1 : 0;

  // Flights land on the top checkers of their destination, the latest highest.
  const landing = new Map<string, Flight[]>();
  for (const f of flights) {
    const k = `${f.side}:${f.to}`;
    landing.set(k, [...(landing.get(k) ?? []), f]);
  }

  const checkers: ReactNode[] = [];
  // Drawn last, so a checker on the move passes over the rest and a knocked one over everything.
  const sliding: ReactNode[] = [];
  const knocked: ReactNode[] = [];
  const stack = (key: LocKey, side: Side) => {
    const n = count(pos, key, side);
    const flying = landing.get(`${side}:${key}`) ?? [];
    for (let k = 0; k < n; k++) {
      const { x, y } = slot(g, viewer, key, side, k, n);
      const fromTop = n - 1 - k;
      const flight = flying[flying.length - 1 - fromTop];
      const top = k === n - 1;
      const lift = top && movable?.has(key) && side === viewer;
      const cls = [
        'bgm-ck',
        side === 0 ? 'bgm-ck--ivory' : 'bgm-ck--ebony',
        lift ? 'is-movable' : '',
        lift && selected === key ? 'is-picked' : '',
      ]
        .filter(Boolean)
        .join(' ');
      const face =
        key === 'off' ? (
          <rect className="bgm-ck__body" x={-30} y={-6.5} width={60} height={13} />
        ) : (
          <g className="bgm-ck__body">
            <Carving />
            {top && n > 5 && (
              <>
                <circle r={R - 9} className="bgm-ck__plain" />
                <text className="bgm-ck__n" dy="0.36em">
                  {n}
                </text>
              </>
            )}
          </g>
        );
      const at = `translate(${x} ${y})`;
      if (!flight) {
        checkers.push(
          <g key={`${key}-${side}-${k}`} className={cls} transform={at}>
            {face}
          </g>,
        );
        continue;
      }
      const spotOn = (loc: LocKey) => {
        const m = count(pos, loc, side);
        return slot(g, viewer, loc, side, m, m + 1);
      };
      const from = spotOn(flight.from);
      const stops = [from, ...(flight.via ?? []).map(spotOn), { x, y }];
      (flight.hit ? knocked : sliding).push(
        <Moving
          key={`${key}-${side}-${k}-${flightKey}`}
          className={cls}
          transform={at}
          frames={flight.hit ? tumbleFrames(from, { x, y }) : slideFrames(stops, MID)}
          ms={flight.hit ? TUMBLE_MS : (stops.length - 1) * STEP_MS}
          delay={flight.delay}
        >
          {face}
        </Moving>,
      );
    }
  };
  for (let p = 1; p <= 24; p++) {
    const who = owner(pos, p);
    if (who !== null) stack(`p${p}`, who);
  }
  stack('bar', viewer);
  stack('bar', other);
  stack('off', viewer);
  stack('off', other);

  // Points, the field and the frame.
  const points: ReactNode[] = [];
  const hits: ReactNode[] = [];
  const labels: ReactNode[] = [];
  for (let p = 1; p <= 24; p++) {
    const { x, top } = place(viewer, p);
    const pip = pipOf(viewer, p);
    const col = top ? pip - 13 : 12 - pip;
    const tint = (col + (top ? 1 : 0)) % 2 === 0 ? 'a' : 'b';
    const base = top ? F : H - F;
    const apex = top ? F + PH : H - F - PH;
    const inset = top ? 1 : -1;
    points.push(
      <g key={p} className={`bgm-pt bgm-pt--${tint}`}>
        <path d={`M${x - W / 2 + 2} ${base}L${x} ${apex}L${x + W / 2 - 2} ${base}Z`} />
        <path
          className="bgm-pt__line"
          d={`M${x - W / 2 + 12} ${base + inset * 7}L${x} ${apex - inset * 52}L${x + W / 2 - 12} ${base + inset * 7}Z`}
        />
        <circle className="bgm-pt__dot" cx={x} cy={base + inset * PH * 0.24} r={6} />
        <circle className="bgm-pt__dot" cx={x} cy={base + inset * PH * 0.4} r={4} />
        <path
          className="bgm-pt__dot"
          d={`M${x} ${apex - inset * 14}l-8 ${inset * 17} 8 ${inset * 17} 8 ${-inset * 17}Z`}
        />
      </g>,
    );
    const key: LocKey = `p${p}`;
    const target = targets?.has(key);
    if (target) {
      const n = count(pos, key, viewer);
      const spot = slot(g, viewer, key, viewer, Math.min(n, 4), Math.min(n, 4) + 1);
      points.push(
        <circle key={`t${p}`} className="bgm-target" cx={spot.x} cy={spot.y} r={R - 3} />,
      );
    }
    if (onLoc && (target || movable?.has(key))) {
      hits.push(
        <HitArea
          key={`h${p}`}
          x={x - W / 2}
          y={top ? F : MID + 2}
          w={W}
          h={MID - F - 2}
          label={`Point ${pip}${target ? ', move here' : ''}`}
          onPick={() => onLoc(key)}
        />,
      );
    }
    if (numbers) {
      labels.push(
        <text key={`n${p}`} className="bgm-num" x={x} y={top ? F - 6 : H - 5}>
          {pip}
        </text>,
      );
    }
  }

  const offTarget = targets?.has('off');
  const shownDice = dice ?? [];
  const big = shownDice.length > 2 ? 52 : 66;
  const gap = shownDice.length > 2 ? 8 : 14;
  const diceX = diceSide === null ? 0 : diceSide === viewer ? RIGHT0 + 3 * W : F + 3 * W;
  const totalW = shownDice.length * big + (shownDice.length - 1) * gap;
  const cubeY = !showCube
    ? 0
    : cubeOwner === null
      ? MID
      : cubeOwner === viewer
        ? MID + 64
        : MID - 64;

  return (
    <svg
      ref={svg}
      className={`bgm-tables${className ? ` ${className}` : ''}`}
      viewBox={`0 0 ${VB_W} ${H}`}
      role="img"
      aria-label={label}
      preserveAspectRatio="xMidYMid meet"
    >
      <defs>
        <pattern id={`${uid}-grain`} width={640} height={640} patternUnits="userSpaceOnUse">
          <image href="/games/backgammon/grain.webp" width={640} height={640} />
        </pattern>
        <pattern id={`${uid}-band`} width={16} height={12} patternUnits="userSpaceOnUse">
          <path className="bgm-band__a" d="M0 0L8 12 16 0Z" />
          <path className="bgm-band__b" d="M0 0L8 12H-8ZM16 0L24 12H8Z" />
        </pattern>
        <clipPath id={`${uid}-field`}>
          <rect x={F} y={F} width={RIGHT0 + 6 * W - F} height={H - 2 * F} />
        </clipPath>
      </defs>
      {/* The case */}
      <rect className="bgm-case" x={0} y={0} width={VB_W} height={H} />
      {/* The field, each half */}
      <rect className="bgm-field" x={F} y={F} width={6 * W} height={H - 2 * F} />
      <rect className="bgm-field" x={RIGHT0} y={F} width={6 * W} height={H - 2 * F} />
      <rect width={VB_W} height={H} fill={`url(#${uid}-grain)`} />
      {!numbers &&
        [0, H - F].map((y) => (
          <rect
            key={y}
            width={VB_W}
            height={12}
            transform={`translate(0 ${y + 5})`}
            fill={`url(#${uid}-band)`}
          />
        ))}
      <g clipPath={`url(#${uid}-field)`}>{points}</g>
      <rect className="bgm-edge" x={F} y={F} width={6 * W} height={H - 2 * F} />
      <rect className="bgm-edge" x={RIGHT0} y={F} width={6 * W} height={H - 2 * F} />
      {labels}
      {/* The bar, with the same band let into it */}
      <rect
        width={H - 2 * F - 60}
        height={12}
        transform={`translate(${BAR_X + 6} ${F + 30}) rotate(90)`}
        fill={`url(#${uid}-band)`}
      />
      {/* The tray, for borne-off checkers and the cube */}
      <rect className="bgm-tray" x={TRAY_X - 36} y={F} width={72} height={H - 2 * F} />
      <path className="bgm-tray__rule" d={`M${TRAY_X - 36} ${MID}h72`} />
      {offTarget && (
        <rect
          className="bgm-target bgm-target--tray"
          x={TRAY_X - 33}
          y={MID + 4}
          width={66}
          height={H - F - MID - 7}
        />
      )}
      {showCube && (
        <g
          className={`bgm-cube${cubeOwner === null ? '' : ' is-owned'}`}
          transform={`translate(${TRAY_X} ${cubeY})`}
          key={`cube-${cube}-${cubeOwner}`}
        >
          <rect x={-26} y={-26} width={52} height={52} rx={6} />
          <text dy="0.36em">{cubeOwner === null && cube === 1 ? 64 : cube}</text>
        </g>
      )}
      {checkers}
      {sliding}
      {knocked}
      {shownDice.map((d, i) => (
        <Die
          key={`${rollKey ?? ''}-${i}`}
          value={d}
          x={diceX - totalW / 2 + i * (big + gap) + big / 2}
          y={MID}
          size={big}
          side={diceSide ?? 0}
          spent={i < spent}
          roll={Number(rollKey ?? 0)}
          i={i}
        />
      ))}
      {hits}
      {onLoc && movable?.has('bar') && (
        <HitArea
          x={F + 6 * W}
          y={MID}
          w={RIGHT0 - F - 6 * W}
          h={MID - F}
          label="The bar"
          onPick={() => onLoc('bar')}
        />
      )}
      {onLoc && offTarget && (
        <HitArea
          x={TRAY_X - 36}
          y={MID}
          w={72}
          h={MID - F}
          label="Bear off"
          onPick={() => onLoc('off')}
        />
      )}
    </svg>
  );
}

function HitArea({
  x,
  y,
  w,
  h,
  label,
  onPick,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  onPick: () => void;
}) {
  const key = (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onPick();
    }
  };
  return (
    <rect
      className="bgm-hit"
      x={x}
      y={y}
      width={w}
      height={h}
      role="button"
      tabIndex={0}
      aria-label={label}
      onClick={onPick}
      onKeyDown={key}
    />
  );
}

const PIPS: Record<number, [number, number][]> = {
  1: [[0, 0]],
  2: [
    [-1, -1],
    [1, 1],
  ],
  3: [
    [-1, -1],
    [0, 0],
    [1, 1],
  ],
  4: [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ],
  5: [
    [-1, -1],
    [1, -1],
    [0, 0],
    [-1, 1],
    [1, 1],
  ],
  6: [
    [-1, -1],
    [1, -1],
    [-1, 0],
    [1, 0],
    [-1, 1],
    [1, 1],
  ],
};

/** A bone die for Ivory, an ebony one for Ebony. */
export function Die({
  value,
  x,
  y,
  size,
  side,
  spent,
  roll,
  i = 0,
}: {
  value: number;
  x: number;
  y: number;
  size: number;
  side: Side;
  spent?: boolean;
  /** A throw's number: the die tumbles in. Left out, it lies still. */
  roll?: number;
  i?: number;
}) {
  const s = size / 2;
  const off = size * 0.27;
  const face = (n: number) => (
    <>
      <rect x={-s} y={-s} width={size} height={size} rx={size * 0.16} />
      {(PIPS[n] ?? []).map(([px, py], k) => (
        <circle key={k} cx={px * off} cy={py * off} r={size * 0.085} />
      ))}
    </>
  );
  return (
    <g transform={`translate(${x} ${y})`}>
      <g
        className={`bgm-die bgm-die--${side === 0 ? 'ivory' : 'ebony'}${spent ? ' is-spent' : ''}`}
      >
        {roll === undefined ? (
          face(value)
        ) : (
          <RollingSvgDie value={value} face={face} size={size} roll={roll} i={i} />
        )}
      </g>
    </g>
  );
}

/** A die on its own, for the dock and the log. */
export function DieIcon({ value, side, size = 28 }: { value: number; side: Side; size?: number }) {
  return (
    <svg
      className="bgm-dieicon"
      width={size}
      height={size}
      viewBox="-30 -30 60 60"
      aria-label={String(value)}
    >
      <Die value={value} x={0} y={0} size={54} side={side} />
    </svg>
  );
}

const PETALS = Array.from({ length: 8 }, (_, i) => {
  const at = (r: number, turn: number) => {
    const t = ((i * 45 + turn) * Math.PI) / 180;
    return `${(r * Math.sin(t)).toFixed(1)} ${(-r * Math.cos(t)).toFixed(1)}`;
  };
  return `M${at(5, 0)}Q${at(13, -24)} ${at(18, 0)}Q${at(13, 24)} ${at(5, 0)}Z`;
}).join('');

/** The checker's face: a turned rim and an eight-petal rosette. */
function Carving() {
  return (
    <>
      <circle r={R - 1} cy={3} className="bgm-ck__under" />
      <circle r={R - 1.5} className="bgm-ck__disc" />
      <circle r={R - 7} className="bgm-ck__ring" />
      <path d={PETALS} className="bgm-ck__petals" />
      <circle r={3.5} className="bgm-ck__petals" />
    </>
  );
}

/** A checker on its own, for name plates. */
export function CheckerIcon({ side, size = 22 }: { side: Side; size?: number }) {
  return (
    <svg
      className="bgm-ckicon"
      width={size}
      height={size}
      viewBox="-32 -32 64 64"
      aria-hidden="true"
    >
      <g className={`bgm-ck ${side === 0 ? 'bgm-ck--ivory' : 'bgm-ck--ebony'}`}>
        <Carving />
      </g>
    </svg>
  );
}
