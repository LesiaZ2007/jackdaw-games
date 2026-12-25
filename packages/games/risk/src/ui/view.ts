'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent, RefObject } from 'react';
import { stillMotion } from './battle';
import {
  battleCamera,
  between,
  covers,
  hold,
  lens,
  pin,
  project,
  sheetAt,
  sheetFor,
  unproject,
  wholeMap,
  type Camera,
  type Sheet,
} from './camera';

type Spot = [number, number];

const MAX_ZOOM = 8;
const FLIGHT_MS = 850;
/** Frames narrower than this are phones'. */
const NARROW = 520;
const PHONE_TILT = 14;
/** What the buttons floating over an upright phone's map take at its top and bottom. */
const PHONE_ROOM = 60;
/** A view moved by hand is drawn sharp again once it has been still this long. */
const SETTLE_MS = 160;
const ease = (u: number) => (u < 0.5 ? 4 * u ** 3 : 1 - (2 - 2 * u) ** 3 / 2);

/** The size of an element on the page (the TV scales its page to the screen, and so must names). */
function useFrame(el: RefObject<HTMLElement | null>, first: Spot): Spot {
  const [frame, setFrame] = useState<Spot>(first);
  useLayoutEffect(() => {
    const box = el.current;
    if (!box) return;
    const measure = () => {
      const [w, h] = [box.clientWidth, box.clientHeight];
      if (w && h) setFrame((f) => (f[0] === w && f[1] === h ? f : [w, h]));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    return () => ro.disconnect();
  }, [el]);
  return frame;
}

/**
 * The view of the table: where you've dragged and zoomed to, and flights down to a border being
 * fought over (`goal`) and back. Touching the map during a flight takes over from it.
 */
export function useView(
  box: RefObject<HTMLElement | null>,
  size: Spot,
  { tilt: lean, zoomable, goal }: { tilt: number; zoomable: boolean; goal: [Spot, Spot] | null },
) {
  const [w, h] = useFrame(box, size);
  const [mw, mh] = size;
  // On a phone the board lies flatter: small lands are hard to tell apart and tap when it leans.
  // There's no table round it either: the sea runs on past every edge.
  const openSea = zoomable && w < NARROW;
  const tilt = openSea ? Math.min(lean, PHONE_TILT) : lean;
  const room = openSea && h > w ? PHONE_ROOM : 0;
  const bounds = openSea ? null : size;
  const { cam: whole, cover } = useMemo(
    () => wholeMap([mw, mh], w, h, tilt, room),
    [mw, mh, w, h, tilt, room],
  );
  /** Where the view rests when nobody's fighting (null until you move it). */
  const [rest, setRest] = useState<Camera | null>(null);
  /** Where a flight has got to. */
  const [air, setAir] = useState<Camera | null>(null);
  const keep = (c: Camera) => hold(c, [mw, mh], w, h, whole, MAX_ZOOM, room);
  // Without zooming (the TV) it comes a touch closer: only water is lost, at the near corners.
  const open: Camera = { ...whole, px: whole.px * (zoomable ? cover : Math.min(cover, 1.08)) };
  const home = keep(rest ?? open);
  const cam = air ?? home;
  const l = lens(cam, w, h);

  // While the view moves, one sheet of the drawing is moved with it (see camera.ts).
  const [moving, setMoving] = useState<{ to: Camera | null } | null>(null);
  const [kept, setKept] = useState<Sheet | null>(null);
  let sheet = sheetAt(l);
  if (moving) {
    // By hand, a zoom far from the size it's drawn at needs a new one too.
    const far = !moving.to && kept && Math.abs(Math.log(l.px / kept.px)) > 1;
    if (kept && !far && covers(kept, l, bounds)) sheet = kept;
    else setKept((sheet = sheetFor(l, moving.to, bounds)));
  } else if (kept) setKept(null);
  const settle = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(settle.current), []);

  // Each fight is flown to once: moving the map lets go of it.
  const wanted = goal ? goal.flat().join(' ') : '';
  const [dropped, setDropped] = useState('');
  if (dropped && dropped !== wanted) setDropped('');
  const going = wanted === dropped ? '' : wanted;

  const live = useRef({ l, home, cam, air });
  useLayoutEffect(() => {
    live.current = { l, home, cam, air };
  });

  // Before the page is painted, so that raising the lands and drawing the flight's sheet is one
  // redraw of the board, not two.
  useLayoutEffect(() => {
    // Nowhere to go and nothing in the air: the first look, or a view you've taken over.
    if (!going && !live.current.air) return;
    const from = live.current.cam;
    const g = going.split(' ').map(Number);
    const to = going ? battleCamera([g[0]!, g[1]!], [g[2]!, g[3]!], w, h, whole, room) : null;
    const still = stillMotion();
    if (!still) {
      clearTimeout(settle.current);
      setKept(null);
      setMoving({ to: to ?? live.current.home });
      setAir(from);
    }
    let start = 0;
    let id = requestAnimationFrame(function step(t) {
      // The clock starts a frame late, or a slow phone would miss the take-off.
      if (!start && !still) {
        id = requestAnimationFrame((t2) => step((start = t2)));
        return;
      }
      const u = still ? 1 : Math.min(1, (t - start) / FLIGHT_MS);
      setAir(u < 1 ? between(from, to ?? live.current.home, ease(u)) : to);
      if (u < 1) id = requestAnimationFrame(step);
      else setMoving(null);
    });
    return () => cancelAnimationFrame(id);
  }, [going, w, h, whole, room]);

  /** Put the view somewhere by hand. */
  const moveTo = (c: Camera) => {
    const next = keep(c);
    live.current = { l: lens(next, w, h), home: next, cam: next, air: null };
    setRest(next);
    setAir(null);
    if (wanted) setDropped(wanted);
    if (!moving || moving.to) setMoving({ to: null });
    clearTimeout(settle.current);
    settle.current = setTimeout(() => setMoving(null), SETTLE_MS);
  };
  const zoomTo = (px: number, sx: number, sy: number) => {
    const at = unproject(live.current.l, sx, sy);
    const near = lens({ ...live.current.cam, px: keep({ ...live.current.cam, px }).px }, w, h);
    moveTo(pin(near, at, sx, sy));
  };

  // Gestures: one finger drags, two pinch; a tap that barely moved still picks.
  const pointers = useRef(new Map<number, Spot>());
  const gesture = useRef<{ moved: boolean; pinch?: number; px?: number }>({ moved: false });
  const spotOf = (e: { clientX: number; clientY: number }): Spot => {
    const r = box.current!.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  const apart = ([a, b]: Spot[]) => Math.hypot(a![0] - b![0], a![1] - b![1]);

  const onPointerDown = (e: PointerEvent) => {
    pointers.current.set(e.pointerId, spotOf(e));
    const pts = [...pointers.current.values()];
    gesture.current = { moved: pts.length > 1 };
    if (pts.length === 2)
      gesture.current = { moved: true, pinch: apart(pts), px: live.current.cam.px };
  };
  const onPointerMove = (e: PointerEvent) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    if (e.pointerType === 'mouse' && !e.buttons) {
      pointers.current.delete(e.pointerId);
      return;
    }
    const now = spotOf(e);
    const g = gesture.current;
    if (pointers.current.size === 2 && g.pinch && g.px) {
      pointers.current.set(e.pointerId, now);
      const pts = [...pointers.current.values()] as [Spot, Spot];
      zoomTo(
        g.px * (apart(pts) / g.pinch),
        (pts[0][0] + pts[1][0]) / 2,
        (pts[0][1] + pts[1][1]) / 2,
      );
      return;
    }
    if (!g.moved && Math.hypot(now[0] - prev[0], now[1] - prev[1]) < 6) return;
    if (!g.moved) (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    g.moved = true;
    pointers.current.set(e.pointerId, now);
    moveTo(pin(live.current.l, unproject(live.current.l, ...prev), ...now));
  };
  const onPointerUp = (e: PointerEvent) => {
    pointers.current.delete(e.pointerId);
  };

  // Wheel zoom needs a non-passive listener; keep the latest zoom function in a ref.
  const wheel = useRef((_e: WheelEvent) => {});
  useLayoutEffect(() => {
    wheel.current = (e) => zoomTo(live.current.cam.px * Math.exp(-e.deltaY / 400), ...spotOf(e));
  });
  useEffect(() => {
    const el = box.current;
    if (!el || !zoomable) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      wheel.current(e);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [box, zoomable]);

  const isWhole = cam.px < whole.px * 1.01;
  return {
    lens: l,
    /** The part of the drawing to put on the page, and whether it's being moved about. */
    sheet,
    moving: !!moving,
    whole,
    /** No table round the board: the sea fills the frame. */
    openSea,
    isWhole,
    toggle: () => moveTo(isWhole ? open : whole),
    /** Bring a spot into the frame if it's outside it or right at its edge. */
    show: (at: Spot) => {
      const p = project(l, ...at);
      const edge = Math.max(h * 0.1, room);
      const seen = p.x > w * 0.1 && p.x < w * 0.9 && p.y > edge && p.y < h - edge;
      if (!seen && !air) setRest(keep({ ...cam, cx: at[0], cy: at[1] }));
    },
    /** True if the last touch was a drag or a pinch, not a tap. */
    dragged: useCallback(() => gesture.current.moved, []),
    gestures: zoomable
      ? { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp }
      : {},
  };
}
