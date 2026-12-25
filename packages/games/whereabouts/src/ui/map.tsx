'use client';

import {
  useCallback,
  useEffect,
  memo,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { beside, fromMap, HEIGHT, toMap, WIDTH, type Spot } from '../geo';

interface World {
  land: string;
  lakes: string;
  borders: string;
}
let world: Promise<World> | null = null;
/** The coastline, fetched once and kept. A failed fetch is tried again by the next screen. */
function loadWorld(): Promise<World> {
  world ??= fetch('/games/whereabouts/world.json')
    .then((r) => {
      if (!r.ok) throw new Error(`world.json: ${r.status}`);
      return r.json() as Promise<World>;
    })
    .catch((e: unknown) => {
      world = null;
      throw e;
    });
  return world;
}

/** Where the window onto the map is: the map point in the middle, and pixels to a map unit. */
interface Camera {
  x: number;
  y: number;
  k: number;
}
export interface Point {
  x: number;
  y: number;
}
interface Size {
  w: number;
  h: number;
}
/** One world is as much as ever shows, and it always fills the window from top to bottom. */
const covers = ({ w, h }: Size) => Math.max(w / WIDTH, h / HEIGHT);
/** About a hundred pixels to a degree, close enough to tell neighboring cities apart. */
const CLOSEST = 5;
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
/** Up and down the map has an end; sideways it just goes on round. */
function within(c: Camera, size: Size): Camera {
  const k = clamp(c.k, covers(size), CLOSEST);
  const hh = size.h / 2 / k;
  return { k, x: beside(c.x, WIDTH / 2), y: clamp(c.y, hh, HEIGHT - hh) };
}
/*
 * The coastline is slow to draw, so nothing is drawn while the map moves. The whole world, a little
 * soft up close, always lies underneath; on top is a sharp drawing of what's in view and some room
 * around it. Moving the map only slides and scales the two pictures, and the sharp one is drawn
 * afresh when the map comes to rest (or, on a long way, now and then).
 */
const ROOM = 0.2;
const SETTLE_MS = 180;
const AGAIN_MS = 400;
/** How many windows' worth of pixels the world underneath has. */
const UNDER_WINDOWS = 3;
interface Drawn extends Camera, Size {}
/** Whether the sharp drawing still has all of the window, and at how much bigger than drawn. */
function reaches(d: Drawn, c: Camera, size: Size): boolean {
  const past = (at: number, from: number, now: number, was: number) =>
    Math.abs(at - from) + now / 2 / c.k > (was * (0.5 + ROOM)) / d.k + 0.01;
  return !past(beside(c.x, d.x), d.x, size.w, d.w) && !past(c.y, d.y, size.h, d.h);
}
/** How quickly a wheel's zoom catches up with the wheel, in ms. */
const WHEEL_MS = 70;

/** How much of each side of the window is under a panel, or should stay clear, in pixels. */
export interface Inset {
  l: number;
  r: number;
  t: number;
  b: number;
}
/**
 * A camera with all these map points in view, in the part of the window that's clear. When they're
 * too far apart for that, the first of them goes in the middle of the clear part, so what's close
 * to it shows and the lines run off toward the rest.
 */
function around(pts: Point[], size: Size, inset: Inset, closest = 0.9): Camera {
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  const [y0, y1] = [Math.min(...ys), Math.max(...ys)];
  const fit = Math.min(
    closest,
    Math.max(40, size.w - inset.l - inset.r) / Math.max(1, x1 - x0),
    Math.max(40, size.h - inset.t - inset.b) / Math.max(1, y1 - y0),
  );
  const first = pts[0]!;
  const apart = fit < covers(size) * 0.97;
  const mid = apart ? first : { x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
  const look = (k: number) => {
    let x = mid.x - (inset.l - inset.r) / 2 / k;
    let y = mid.y - (inset.t - inset.b) / 2 / k;
    const px = (first.x - x) * k + size.w / 2;
    const py = (first.y - y) * k + size.h / 2;
    x += (px - clamp(px, inset.l, size.w - inset.r)) / k;
    y += (py - clamp(py, inset.t, size.h - inset.b)) / k;
    return within({ x, y, k }, size);
  };
  // By the top or bottom of the map the window can't move over any further, so it moves in a little.
  let c = look(apart ? covers(size) * 1.25 : Math.max(fit, covers(size)));
  for (let i = 0; i < 5; i++) {
    const py = (first.y - c.y) * c.k + size.h / 2;
    if (py >= inset.t - 2 && py <= size.h - inset.b + 2) break;
    c = look(c.k * 1.2);
  }
  return c;
}

/** The voyage to the answer: down to the pin, along the way, then back to take everything in. */
const DOWN_MS = 800;
const SAIL_MS = 2000;
const BACK_MS = 1000;
const ease = (p: number) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2);
const between = (a: Camera, b: Camera, e: number): Camera => ({
  x: a.x + (b.x - a.x) * e,
  y: a.y + (b.y - a.y) * e,
  k: Math.exp(Math.log(a.k) + (Math.log(b.k) - Math.log(a.k)) * e),
});
/** A point part of the way along a line of points. */
export function along(way: Point[], s: number): Point {
  const n = s * (way.length - 1);
  const i = Math.min(way.length - 2, Math.floor(n));
  const [a, b] = [way[i]!, way[i + 1]!];
  return { x: a.x + (b.x - a.x) * (n - i), y: a.y + (b.y - a.y) * (n - i) };
}

/** What a mapmaker puts in the empty seas, in map units. They fade as the map comes closer. */
const SEAS = [
  { art: 'rose', at: toMap({ lat: -33, lon: 84 }), w: 640, h: 658 },
  { art: 'ship', at: toMap({ lat: -30, lon: -17 }), w: 470, h: 341 },
  { art: 'serpent', at: toMap({ lat: -37, lon: -118 }), w: 700, h: 333 },
  { art: 'ship', at: toMap({ lat: 38, lon: -168 }), w: 400, h: 290 },
];
const GRID = [
  ...Array.from({ length: 24 }, (_, i) => `M${i * 300} 0V${HEIGHT}`),
  ...[-45, -30, -15, 0, 15, 30, 45, 60, 75].map(
    (lat) => `M0 ${toMap({ lat, lon: 0 }).y.toFixed(1)}H${WIDTH}`,
  ),
].join('');
/** Sailing lines, out from the compass rose. */
const WINDS = Array.from({ length: 16 }, (_, i) => {
  const a = (i * Math.PI) / 8;
  const { x, y } = SEAS[0]!.at;
  return `M${x} ${y}l${(3400 * Math.cos(a)).toFixed(0)} ${(3400 * Math.sin(a)).toFixed(0)}`;
}).join('');

/** The chart itself, as it's drawn at `k` pixels to a map unit. */
function Chart({ art, k }: { art: World; k: number }) {
  return (
    <>
      <path className="wha-winds" d={WINDS} strokeWidth={1 / k} />
      <path className="wha-grid" d={GRID} strokeWidth={1 / k} />
      {k < 1.5 && (
        <g className="wha-seas" opacity={clamp((1.5 - k) * 2, 0, 1)}>
          {SEAS.map(({ art, at, w, h }, i) => (
            <image
              key={i}
              href={`/games/whereabouts/${art}.webp`}
              x={at.x - w / 2}
              y={at.y - h / 2}
              width={w}
              height={h}
            />
          ))}
        </g>
      )}
      <path className="wha-shoal" d={art.land} strokeWidth={5 / k} />
      <path className="wha-land" d={art.land} strokeWidth={1 / k} />
      <path className="wha-lake" d={art.lakes} />
      <path className="wha-border" d={art.borders} strokeWidth={1 / k} />
    </>
  );
}

/** The whole world, `k` pixels to a map unit. */
const Under = memo(function Under({ art, k }: { art: World; k: number }) {
  return (
    <svg width={WIDTH * k} height={HEIGHT * k} viewBox={`0 0 ${WIDTH} ${HEIGHT}`}>
      <Chart art={art} k={k} />
    </svg>
  );
});

/** The part in view and the room around it. The world goes on past its own ends. */
const Sharp = memo(function Sharp({ art, drawn: d }: { art: World; drawn: Drawn }) {
  const id = useId();
  const [w, h] = [d.w * (1 + 2 * ROOM), d.h * (1 + 2 * ROOM)];
  return (
    <svg width={w} height={h}>
      <g transform={`translate(${w / 2 - d.x * d.k} ${h / 2 - d.y * d.k}) scale(${d.k})`}>
        <g id={id}>
          <Chart art={art} k={d.k} />
        </g>
        {d.x * d.k < w / 2 && <use href={`#${id}`} x={-WIDTH} />}
        {(WIDTH - d.x) * d.k < w / 2 && <use href={`#${id}`} x={WIDTH} />}
      </g>
    </svg>
  );
});

export interface Projection {
  /** How far along the voyage is, 0 to 1. It's 1 whenever there isn't one. */
  sail: number;
  size: Size;
  /** Where a spot is in the window, in pixels. */
  at: (spot: Spot) => Point;
  /**
   * Where a map point is in the window. The map repeats, so it's the nearest copy of the point, or
   * the copy that goes with the nearest `by`, to keep a line together.
   */
  px: (p: Point, by?: number) => Point;
}

/**
 * The world, filling its box. Drag to move, pinch or scroll to zoom, tap to point. `focus` glides
 * the camera to a set of map points whenever its key changes.
 */
export function WorldMap({
  onPoint,
  focus,
  inset,
  children,
  label,
  pin,
}: {
  onPoint?: (spot: Spot) => void;
  /** With a `trail`, the camera follows it from end to end on the way. */
  focus?: { key: string; points: Point[] | null; trail?: Point[] };
  /** Read once each time the camera sets off. */
  inset?: (size: Size) => Inset;
  children?: (p: Projection) => ReactNode;
  label: string;
  pin?: Spot | null;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Size | null>(null);
  const [cam, setCam] = useState<Camera | null>(null);
  const [art, setArt] = useState<World | null>(null);
  const [drawn, setDrawn] = useState<Drawn | null>(null);
  const live = useRef<{
    cam: Camera | null;
    size: Size | null;
    drawn: Drawn | null;
    drawnAt: number;
    settle?: ReturnType<typeof setTimeout>;
    fly: number;
    /** Where the wheel is zooming to, and the point of the window that stays put. */
    wheel: { k: number; x: number; y: number; t: number } | null;
  }>({ cam: null, size: null, drawn: null, drawnAt: 0, fly: 0, wheel: null });
  const [voyage, setVoyage] = useState<{ key?: string; s: number }>({ s: 1 });
  const move = useCallback((c: Camera) => {
    const { size } = live.current;
    if (!size) return;
    const next = within(c, size);
    live.current.cam = next;
    setCam(next);
    const draw = () => {
      const { cam, size } = live.current;
      if (!cam || !size) return;
      live.current.drawn = { ...cam, ...size };
      live.current.drawnAt = performance.now();
      setDrawn(live.current.drawn);
    };
    const { drawn, drawnAt } = live.current;
    if (!drawn) return draw();
    const bigger = Math.abs(Math.log(next.k / drawn.k));
    const good = reaches(drawn, next, size);
    if ((!good || bigger > 0.8) && performance.now() - drawnAt > AGAIN_MS) draw();
    clearTimeout(live.current.settle);
    live.current.settle = setTimeout(() => {
      const { cam, size, drawn } = live.current;
      if (!cam || !size || !drawn) return;
      if (!reaches(drawn, cam, size) || Math.abs(Math.log(cam.k / drawn.k)) > 0.02) draw();
    }, SETTLE_MS);
  }, []);
  useEffect(() => {
    const state = live.current;
    return () => clearTimeout(state.settle);
  }, []);

  useEffect(() => {
    let gone = false;
    let again: ReturnType<typeof setTimeout>;
    const get = () =>
      loadWorld().then(
        (w) => !gone && setArt(w),
        () => {
          if (!gone) again = setTimeout(get, 2500);
        },
      );
    void get();
    return () => {
      gone = true;
      clearTimeout(again);
    };
  }, []);

  useEffect(() => {
    const el = box.current!;
    const seen = new ResizeObserver(() => {
      const next = { w: el.clientWidth, h: el.clientHeight };
      if (!next.w || !next.h) return;
      live.current.size = next;
      setSize(next);
      // A little east of Greenwich puts most of the world's land in a phone's first look.
      move(live.current.cam ?? { ...toMap({ lat: 24, lon: 14 }), k: 0 });
    });
    seen.observe(el);
    return () => seen.disconnect();
  }, [move]);

  const ready = size !== null;
  const key = focus?.key;
  const target = useRef({ focus, inset });
  useEffect(() => {
    target.current = { focus, inset };
  });
  useEffect(() => {
    const from = live.current.cam;
    const { size } = live.current;
    live.current.wheel = null;
    const points = target.current.focus?.points;
    if (!ready || !from || !size || key === undefined) return;
    const to = points
      ? around(points, size, target.current.inset?.(size) ?? { l: 56, r: 56, t: 56, b: 56 })
      : within({ x: from.x, y: toMap({ lat: 24, lon: 0 }).y, k: 0 }, size);
    // Whichever way round is shorter.
    to.x = beside(to.x, from.x);
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const began = performance.now();
    const trail = still ? undefined : target.current.focus?.trail;
    let run = (t: number) => {
      const p = clamp((t - began) / (still ? 1 : 1100), 0, 1);
      move(between(from, to, ease(p)));
      if (p === 0) setVoyage({ key, s: 1 });
      if (p < 1) live.current.fly = requestAnimationFrame(run);
      else setVoyage({ key, s: 1 });
    };
    if (trail) {
      const edge = target.current.inset?.(size) ?? { l: 0, r: 0, t: 0, b: 0 };
      const near = clamp(to.k * 1.7, covers(size) * 1.5, 1.3);
      const over = (p: Point, k: number): Camera => ({
        x: p.x - (edge.l - edge.r) / 2 / k,
        y: p.y - (edge.t - edge.b) / 2 / k,
        k,
      });
      const start = over(trail[0]!, near);
      start.x = beside(start.x, from.x);
      // The trail and the camera have to be on the same copy of the map.
      const shift = start.x - over(trail[0]!, near).x;
      const end = over(trail.at(-1)!, near);
      end.x += shift;
      const home = { ...to, x: beside(to.x, end.x) };
      run = (t: number) => {
        const ms = t - began;
        const s = ease(clamp((ms - DOWN_MS) / SAIL_MS, 0, 1));
        if (ms < DOWN_MS) move(between(from, start, ease(clamp(ms / DOWN_MS, 0, 1))));
        else if (ms < DOWN_MS + SAIL_MS) {
          const c = over(along(trail, s), near * (1 - 0.35 * Math.sin(Math.PI * s)));
          move({ ...c, x: c.x + shift });
        } else move(between(end, home, ease(clamp((ms - DOWN_MS - SAIL_MS) / BACK_MS, 0, 1))));
        setVoyage({ key, s });
        if (ms < DOWN_MS + SAIL_MS + BACK_MS) live.current.fly = requestAnimationFrame(run);
      };
    }
    cancelAnimationFrame(live.current.fly);
    live.current.fly = requestAnimationFrame(run);
    const state = live.current;
    return () => cancelAnimationFrame(state.fly);
  }, [key, ready, move]);

  /** A hand on the map stops the camera, and the ship is there at once. */
  const halt = useCallback(() => {
    cancelAnimationFrame(live.current.fly);
    live.current.wheel = null;
    setVoyage((v) => (v.s === 1 ? v : { ...v, s: 1 }));
  }, []);

  /** Zooms by a factor, keeping one point of the window where it is. */
  const zoom = useCallback(
    (by: number, px?: number, py?: number) => {
      const { cam, size } = live.current;
      if (!cam || !size) return;
      const dx = (px ?? size.w / 2) - size.w / 2;
      const dy = (py ?? size.h / 2) - size.h / 2;
      const k = clamp(cam.k * by, covers(size), CLOSEST);
      move({ k, x: cam.x + dx / cam.k - dx / k, y: cam.y + dy / cam.k - dy / k });
    },
    [move],
  );
  useEffect(() => {
    const el = box.current!;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const { cam, size, wheel: was } = live.current;
      if (!cam || !size) return;
      if (!was) halt();
      const r = el.getBoundingClientRect();
      const lines = e.deltaMode === 1 ? 24 : 1;
      const by = Math.exp(-e.deltaY * lines * 0.0022);
      const k = clamp((was?.k ?? cam.k) * by, covers(size), CLOSEST);
      const at = { x: e.clientX - r.left, y: e.clientY - r.top };
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches)
        return zoom(k / cam.k, at.x, at.y);
      live.current.wheel = { k, ...at, t: was?.t ?? performance.now() };
      if (!was) live.current.fly = requestAnimationFrame(follow);
    };
    // The zoom runs after the wheel, so its notches don't show.
    const follow = (t: number) => {
      const { cam, wheel: to } = live.current;
      if (!cam || !to) return;
      const left = Math.log(to.k / cam.k) * Math.exp(-Math.min(50, t - to.t) / WHEEL_MS);
      to.t = t;
      const there = Math.abs(left) < 0.004;
      zoom((there ? to.k : to.k * Math.exp(-left)) / cam.k, to.x, to.y);
      if (there) live.current.wheel = null;
      else live.current.fly = requestAnimationFrame(follow);
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [zoom, halt]);
  /** The buttons and keys zoom in one smooth glide. */
  const glide = (by: number) => {
    halt();
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (still) return zoom(by);
    const began = performance.now();
    let done = 0;
    const run = (t: number) => {
      const p = clamp((t - began) / 320, 0, 1);
      const e = 1 - (1 - p) ** 3;
      zoom(by ** (e - done));
      done = e;
      if (p < 1) live.current.fly = requestAnimationFrame(run);
    };
    live.current.fly = requestAnimationFrame(run);
  };

  // One finger moves the map, two zoom it, and a finger that comes down and goes up again points.
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const tap = useRef<{ x: number; y: number } | null>(null);
  const where = (e: PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const down = (e: PointerEvent) => {
    if (e.button !== 0) return;
    halt();
    const p = where(e);
    fingers.current.set(e.pointerId, p);
    tap.current = fingers.current.size === 1 ? p : null;
    box.current!.setPointerCapture(e.pointerId);
  };
  const drag = (e: PointerEvent) => {
    const old = fingers.current.get(e.pointerId);
    const { cam } = live.current;
    if (!old || !cam) return;
    // A third finger, or a palm, has no say.
    if ([...fingers.current.keys()].indexOf(e.pointerId) > 1) return;
    const p = where(e);
    if (tap.current && Math.hypot(p.x - tap.current.x, p.y - tap.current.y) < 8) return;
    const from = tap.current ?? old;
    tap.current = null;
    if (fingers.current.size === 1) {
      move({ ...cam, x: cam.x - (p.x - from.x) / cam.k, y: cam.y - (p.y - from.y) / cam.k });
    } else {
      const other = [...fingers.current].find(([id]) => id !== e.pointerId)![1];
      const before = Math.hypot(old.x - other.x, old.y - other.y);
      const after = Math.hypot(p.x - other.x, p.y - other.y);
      const mid = { x: (old.x + other.x) / 2, y: (old.y + other.y) / 2 };
      move({ ...cam, x: cam.x - (p.x - old.x) / 2 / cam.k, y: cam.y - (p.y - old.y) / 2 / cam.k });
      if (before > 12) zoom(after / before, mid.x + (p.x - old.x) / 2, mid.y + (p.y - old.y) / 2);
    }
    fingers.current.set(e.pointerId, p);
  };
  const up = (e: PointerEvent) => {
    const { cam, size } = live.current;
    const t = tap.current;
    fingers.current.delete(e.pointerId);
    tap.current = null;
    if (!t || e.type !== 'pointerup' || !onPoint || !cam || !size) return;
    const spot = fromMap(cam.x + (t.x - size.w / 2) / cam.k, cam.y + (t.y - size.h / 2) / cam.k);
    onPoint(spot);
  };
  const keys = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === '+' || e.key === '=') return glide(1.5);
    if (e.key === '-') return glide(1 / 1.5);
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[
      e.key
    ];
    const { cam } = live.current;
    if (!step || !cam || !onPoint) return;
    e.preventDefault();
    halt();
    const at = pin ? toMap(pin) : { x: cam.x, y: cam.y };
    const by = (e.shiftKey ? 60 : 12) / cam.k;
    const x = at.x + step[0]! * by;
    const y = clamp(at.y + step[1]! * by, 0, HEIGHT);
    onPoint(fromMap(x, y));
    move({ ...cam, x, y });
  };

  const sail = voyage.key === key ? voyage.s : focus?.trail ? 0 : 1;
  // Enough of the world for the window at its widest, and as sharp as its share of pixels allows.
  const underK =
    size && Math.max(covers(size), Math.sqrt((UNDER_WINDOWS * size.w * size.h) / (WIDTH * HEIGHT)));
  /** Where a picture whose top left corner is a map point goes, drawn at `k` pixels to a unit. */
  const lay = (x: number, y: number, k: number) =>
    `translate(${(x - cam!.x) * cam!.k + size!.w / 2}px, ${(y - cam!.y) * cam!.k + size!.h / 2}px) scale(${cam!.k / k})`;
  const px = (p: Point, by = p.x) => ({
    x: (p.x + beside(by, cam!.x) - by - cam!.x) * cam!.k + size!.w / 2,
    y: (p.y - cam!.y) * cam!.k + size!.h / 2,
  });
  return (
    <div
      ref={box}
      className={`wha-map${onPoint ? ' is-open' : ''}`}
      role={onPoint ? 'application' : 'img'}
      aria-label={label}
      tabIndex={onPoint ? 0 : undefined}
      onPointerDown={down}
      onPointerMove={drag}
      onPointerUp={up}
      onPointerCancel={up}
      onKeyDown={keys}
    >
      {size && cam && (
        <>
          {art && drawn && underK && (
            <div className="wha-world" aria-hidden="true">
              <div style={{ transform: lay(0, 0, underK) }}>
                <Under art={art} k={underK} />
              </div>
              <div style={{ transform: lay(cam.x < WIDTH / 2 ? -WIDTH : WIDTH, 0, underK) }}>
                <Under art={art} k={underK} />
              </div>
              <div
                className="wha-world__sharp"
                style={{
                  transform: lay(
                    beside(drawn.x, cam.x) - (drawn.w * (0.5 + ROOM)) / drawn.k,
                    drawn.y - (drawn.h * (0.5 + ROOM)) / drawn.k,
                    drawn.k,
                  ),
                  // Shrunk far below the size it was drawn at, it gives way to the one under it.
                  opacity: clamp((cam.k / drawn.k - 0.35) / 0.3, 0, 1),
                }}
              >
                <Sharp art={art} drawn={drawn} />
              </div>
            </div>
          )}
          {children?.({ sail, size, px, at: (spot) => px(toMap(spot)) })}
        </>
      )}
      {onPoint && (
        <div className="wha-zoom" onPointerDown={(e) => e.stopPropagation()}>
          <button type="button" aria-label="Zoom in" onClick={() => glide(1.8)}>
            +
          </button>
          <button type="button" aria-label="Zoom out" onClick={() => glide(1 / 1.8)}>
            −
          </button>
        </div>
      )}
    </div>
  );
}
