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
  sharpSheet,
  underSheet,
  unproject,
  wholeMap,
  type Camera,
  type Lens,
  type Sheet,
} from './camera';

type Spot = [number, number];

/** As close as it comes, in pixels to a map unit. */
const CLOSEST = 3.4;
const FLIGHT_MS = 850;
/** Frames narrower than this are phones'. */
const NARROW = 520;
const PHONE_TILT = 14;
/** Beside a panel the frame is wide and low: lying flatter, the lands come out bigger. */
const PANEL_TILT = 30;
/** What the buttons floating over an upright phone's map take at its top and bottom. */
const PHONE_ROOM = 60;
/** What the panel beside a laptop's map takes (.rk--phone in risk.css), and when there is one. */
const PANEL = 332;
const panelled = (w: number, h: number) => w >= 600 && w > h;
/** A view moved by hand is drawn sharp again once it has been still this long. */
const SETTLE_MS = 200;
/** How quickly a wheel's zoom catches up with the wheel, in ms. */
const WHEEL_MS = 70;
const ease = (u: number) => (u < 0.5 ? 4 * u ** 3 : 1 - (2 - 2 * u) ** 3 / 2);

/** A sheet good enough to leave as it is under a view that holds still. */
const sharp = (s: Sheet, l: Lens) => covers(s, l) && Math.abs(Math.log(l.px / s.px)) < 0.03;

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
  lands: readonly Spot[],
  {
    tilt: lean,
    zoomable,
    panel,
    goal,
  }: { tilt: number; zoomable: boolean; panel: boolean; goal: [Spot, Spot] | null },
) {
  const [w, h] = useFrame(box, size);
  const [mw, mh] = size;
  // On a phone the board lies flatter: small lands are hard to tell apart and tap when it leans.
  const beside = panel && panelled(w, h);
  const most = zoomable && w < NARROW ? PHONE_TILT : beside ? PANEL_TILT : lean;
  const tilt = Math.min(lean, most);
  const room = zoomable && h > w ? PHONE_ROOM : 0;
  const side = beside ? PANEL : 0;
  const clear = useMemo(() => ({ room, side }), [room, side]);
  const { cam: whole, close } = useMemo(
    () => wholeMap(lands, w, h, tilt, clear),
    [lands, w, h, tilt, clear],
  );
  const under = useMemo(
    () => underSheet([mw, mh], w, h, whole, clear),
    [mw, mh, w, h, whole, clear],
  );
  /** Where the view rests when nobody's fighting (null until you move it). */
  const [rest, setRest] = useState<Camera | null>(null);
  /** Where a flight has got to. */
  const [air, setAir] = useState<Camera | null>(null);
  const keep = (c: Camera) =>
    hold(c, [mw, mh], w, h, whole, Math.max(2.5, CLOSEST / whole.px), clear);
  // Beside a panel, and where nobody can drag it (the TV), all of it shows at first.
  const open = beside || !zoomable ? whole : close;
  const home = keep(rest ?? open);
  const cam = air ?? home;
  const l = lens(cam, w, h);

  // While the view moves, the sharp sheet is moved with it (see camera.ts).
  const [moving, setMoving] = useState(false);
  const [kept, setKept] = useState<Sheet | null>(null);
  let sheet = kept;
  if (!sheet || (!moving && !sharp(sheet, l))) setKept((sheet = sharpSheet(l)));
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

  // Before the page is painted, so that raising the lands and drawing where the flight lands is one
  // redraw of the board, not two.
  useLayoutEffect(() => {
    // Nowhere to go and nothing in the air: the first look, or a view you've taken over.
    if (!going && !live.current.air) return;
    const from = live.current.cam;
    const g = going.split(' ').map(Number);
    const to = going ? battleCamera([g[0]!, g[1]!], [g[2]!, g[3]!], w, h, whole, clear) : null;
    const still = stillMotion();
    if (!still) {
      clearTimeout(settle.current);
      cancelAnimationFrame(glide.current);
      // Coming closer, the place it lands is drawn now and fades in on the way down. Going back
      // out, what's there now fades away.
      const land = to ?? live.current.home;
      if (land.px > from.px * 0.8) setKept(sharpSheet(lens(land, w, h)));
      setMoving(true);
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
      else setMoving(false);
    });
    return () => cancelAnimationFrame(id);
  }, [going, w, h, whole, clear]);

  /** Put the view somewhere by hand. */
  const moveTo = (c: Camera) => {
    const next = keep(c);
    live.current = { l: lens(next, w, h), home: next, cam: next, air: null };
    setRest(next);
    setAir(null);
    if (wanted) setDropped(wanted);
    setMoving(true);
    clearTimeout(settle.current);
    settle.current = setTimeout(() => setMoving(false), SETTLE_MS);
  };
  const zoomTo = (px: number, sx: number, sy: number) => {
    const at = unproject(live.current.l, sx, sy);
    const near = lens({ ...live.current.cam, px: keep({ ...live.current.cam, px }).px }, w, h);
    moveTo(pin(near, at, sx, sy));
  };

  // A wheel's zoom runs after the wheel, and "Closer" and "Whole map" glide; a hand stops both.
  const glide = useRef(0);
  const wheeling = useRef<{ px: number; at: Spot; t: number } | null>(null);
  const halt = () => {
    cancelAnimationFrame(glide.current);
    wheeling.current = null;
  };
  useEffect(() => () => cancelAnimationFrame(glide.current), []);
  const wheelStep = useRef((_t: number) => {});
  const glideTo = (to: Camera) => {
    halt();
    if (stillMotion()) return moveTo(to);
    const from = live.current.cam;
    let start = 0;
    const step = (t: number) => {
      start ||= t;
      const u = Math.min(1, (t - start) / 420);
      moveTo(between(from, to, ease(u)));
      if (u < 1) glide.current = requestAnimationFrame(step);
    };
    glide.current = requestAnimationFrame(step);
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
    halt();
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
    wheelStep.current = (t) => {
      const w = wheeling.current;
      if (!w) return;
      const now = live.current.cam.px;
      const left = Math.log(w.px / now) * Math.exp(-Math.min(50, t - w.t) / WHEEL_MS);
      w.t = t;
      const there = Math.abs(left) < 0.004;
      zoomTo(there ? w.px : w.px * Math.exp(-left), ...w.at);
      if (there) wheeling.current = null;
      else glide.current = requestAnimationFrame((t2) => wheelStep.current(t2));
    };
    wheel.current = (e) => {
      const was = wheeling.current;
      const by = Math.exp((-e.deltaY * (e.deltaMode === 1 ? 24 : 1)) / 400);
      const { px } = keep({ ...live.current.cam, px: (was?.px ?? live.current.cam.px) * by });
      if (stillMotion()) return zoomTo(px, ...spotOf(e));
      wheeling.current = { px, at: spotOf(e), t: was?.t ?? performance.now() };
      if (was) return;
      cancelAnimationFrame(glide.current);
      glide.current = requestAnimationFrame((t) => wheelStep.current(t));
    };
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
    /** The sharp drawing of the part in view, and the soft one of everything beneath it. */
    sheet,
    under,
    /** What the panel over the frame's left side takes. */
    side,
    isWhole,
    toggle: () => glideTo(isWhole ? close : whole),
    /** Bring a spot into the frame if it's outside it or right at its edge. */
    show: (at: Spot) => {
      const p = project(l, ...at);
      const edge = Math.max(h * 0.1, room);
      const seen = p.x > side + w * 0.1 && p.x < w * 0.9 && p.y > edge && p.y < h - edge;
      if (!seen && !air) setRest(keep({ ...cam, cx: at[0] - side / 2 / cam.px, cy: at[1] }));
    },
    /** True if the last touch was a drag or a pinch, not a tap. */
    dragged: useCallback(() => gesture.current.moved, []),
    gestures: zoomable
      ? { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp }
      : {},
  };
}
