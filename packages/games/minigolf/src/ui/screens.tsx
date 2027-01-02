'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { Token, useMoment, VerdictMoment, type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import { HOLES, strokeLimit, type Point } from '../courses';
import {
  CLOCK_TICKS,
  clockTick,
  normalizeAngle,
  POWER_MAX,
  POWER_MIN,
  simulatePutt,
  TICKS_PER_SEC,
} from '../physics';
import {
  type LastPutt,
  type MiniGolfAction,
  type MiniGolfReveal,
  type MiniGolfView,
} from '../rules';
import { Board, clientToCourse, type AimState, type GhostBall } from './board';
import type { BallPose } from './solids';
import './minigolf.css';

const nameOf = (players: ScreenPlayer[], id: string, me?: string): string =>
  id === me ? 'You' : (players.find((p) => p.id === id)?.name ?? 'Someone');

/** Muted heraldic tint map for ghost balls (never harsh neon). */
const TINT_MAP: Record<string, string> = {
  slate: '#3e5b6b',
  plum: '#5b4b6f',
  moss: '#4f6348',
  umber: '#6c5a3d',
  teal: '#3e5f5a',
  mauve: '#6a4b57',
  indigo: '#4a5678',
  olive: '#5e6440',
  pewter: '#55606c',
  rust: '#6f5147',
  ochre: '#7a6930',
  pine: '#33604a',
  violet: '#4c4980',
  orchid: '#6e4475',
  lagoon: '#2d6874',
};

/** How far a finger must pull, in screen pixels, before letting go putts. */
const PULL_MIN = 18;
/** The pull that gives full power: a good stretch of whatever screen it's on. */
const fullPull = () => Math.max(170, Math.min(300, Math.min(innerWidth, innerHeight) * 0.52));
const pullPower = (px: number) =>
  Math.max(
    POWER_MIN,
    Math.min(POWER_MAX, Math.round(((px - PULL_MIN) / (fullPull() - PULL_MIN)) * POWER_MAX)),
  );

const tintHex = (tint?: string): string => (tint && TINT_MAP[tint]) || '#4a5678';

function useIsLandscape(): boolean {
  const [land, setLand] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 900px) and (min-aspect-ratio: 6 / 5)');
    const sync = () => setLand(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);
  return land;
}

function useCountdown(deadline: number | null, nowFn: () => number): number | null {
  const [tickNow, setTickNow] = useState<number>(() => nowFn());
  useEffect(() => {
    if (deadline === null) return;
    const tick = () => setTickNow(nowFn());
    const first = window.setTimeout(tick, 0);
    const id = window.setInterval(tick, 500);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, [deadline, nowFn]);
  if (deadline === null) return null;
  return Math.max(0, Math.ceil((deadline - tickNow) / 1000));
}

const TICK_MS = 1000 / TICKS_PER_SEC;
/** How long a ball takes to drop into the cup, or under the water. */
const SWING_MS = 100;
const DROP_MS = 380;
/** A TV runs this far behind, so a putt has arrived by the time its obstacles come round to it. */
const TV_LAG_MS = 1800;

/** The room's clock without the small jumps each poll gives it, so obstacles glide. */
function useSteadyClock(now: () => number, lag = 0): () => number {
  const off = useRef<number | null>(null);
  return useCallback(() => {
    const own = performance.now();
    const want = now() - own;
    if (off.current === null || Math.abs(want - off.current) > 600) off.current = want;
    else off.current += (want - off.current) * 0.01;
    return own + off.current - lag;
  }, [now, lag]);
}

interface ActiveAnim {
  path: Point[];
  /** How far the ball has rolled at each tick. */
  rolled: number[];
  startMs: number;
  water: boolean;
  sunk: boolean;
}

function makeAnim(
  holeIdx: number,
  putt: Pick<LastPutt, 'fromX' | 'fromY' | 'angle' | 'power' | 'tick'>,
  startMs = performance.now(),
): ActiveAnim & { endX: number; endY: number } {
  const { path, water, sunk, endX, endY } = simulatePutt(HOLES[holeIdx]!, putt, true);
  const rolled = [0];
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1]!, path[i]!];
    rolled.push(rolled[i - 1]! + Math.hypot(b.x - a.x, b.y - a.y));
  }
  return { path, rolled, startMs, water, sunk, endX, endY };
}

const animMs = (a: ActiveAnim) => (a.path.length - 1) * TICK_MS + (a.sunk || a.water ? DROP_MS : 0);

/** The ball at a moment of its roll, in real time and between ticks. */
function sampleAnim(a: ActiveAnim, nowMs: number): { pose: BallPose; done: boolean } {
  const elapsed = Math.max(0, nowMs - a.startMs);
  const end = a.path.length - 1;
  const at = Math.min(end, elapsed / TICK_MS);
  const i = Math.min(Math.max(0, end - 1), Math.floor(at));
  const p = a.path[i]!;
  const q = a.path[i + 1] ?? p;
  // A pipe skips the intervening scenery.
  const t = Math.hypot(q.x - p.x, q.y - p.y) > 70 ? (at === end ? 1 : 0) : at - i;
  const sink = a.sunk || a.water ? Math.min(1, Math.max(0, elapsed - end * TICK_MS) / DROP_MS) : 0;
  return {
    pose: {
      x: p.x + (q.x - p.x) * t,
      y: p.y + (q.y - p.y) * t,
      rolled: a.rolled[i]! + ((a.rolled[i + 1] ?? a.rolled[i]!) - a.rolled[i]!) * t,
      heading: Math.atan2(q.y - p.y, q.x - p.x),
      sink,
    },
    done: elapsed >= animMs(a),
  };
}

/**
 * The game as this screen shows it. The putt that ends a hole takes everyone to the next one
 * the moment it's struck, so the old hole stays until that ball has been seen to roll and drop.
 */
function useShownGame(live: MiniGolfView, me: string | null, rolling: boolean, lag = 0) {
  const [shown, setShown] = useState(live);
  const ahead = live.holesDone > shown.holesDone;
  if (!ahead && shown !== live) setShown(live);
  const last = live.lastHoleSummary?.last;
  const theirs = ahead && last && last.playerId !== me ? last : null;
  const hold = useMemo(
    () =>
      theirs ? animMs(makeAnim(shown.holeOrder[shown.hole] ?? 0, theirs.putt)) + lag + 700 : 450,
    [theirs, shown.holeOrder, shown.hole, lag],
  );
  useEffect(() => {
    if (!ahead || rolling) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const id = window.setTimeout(() => setShown(live), still ? 0 : hold);
    return () => window.clearTimeout(id);
    // Only the hole's end sets the timer: a later poll of the same hole must not restart it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ahead, rolling, live.holesDone]);
  return useMemo(() => {
    if (!theirs) return shown;
    const { playerId, putt } = theirs;
    const ball = {
      ...shown.balls[playerId]!,
      x: putt.toX,
      y: putt.toY,
      strokes: live.lastHoleSummary!.scores[playerId]!,
      done: true,
      sunk: putt.sunk,
      lastPutt: putt,
    };
    return { ...shown, balls: { ...shown.balls, [playerId]: ball } };
  }, [shown, theirs, live.lastHoleSummary]);
}

function HoleMoment({
  v,
  players,
  me,
  tv,
}: {
  v: MiniGolfView;
  players: ScreenPlayer[];
  me?: string;
  tv?: boolean;
}) {
  const [fresh, dismiss] = useMoment(v.holesDone);
  if (!fresh || !v.lastHoleSummary) return null;
  const hs = v.lastHoleSummary;
  const top = Math.min(...Object.values(hs.scores));
  const mine = me ? hs.winners.includes(me) : false;
  const title =
    hs.winners.length > 1
      ? `Hole ${hs.holeNumber} tied`
      : `${nameOf(players, hs.winners[0]!, me)} ${hs.winners[0] === me ? 'win' : 'wins'} hole ${hs.holeNumber}`;
  const detail = `${hs.name} (par ${hs.par}), best ${top} ${top === 1 ? 'stroke' : 'strokes'}`;
  return (
    <VerdictMoment
      key={fresh}
      size={tv ? 'tv' : undefined}
      outcome={
        me ? (hs.winners.length === v.ids.length ? 'draw' : mine ? 'win' : 'loss') : 'reveal'
      }
      title={title}
      detail={detail}
      avatar={players.find((p) => p.id === hs.winners[0])?.avatar}
      ms={2600}
      onDone={dismiss}
    />
  );
}

/** Shared hook to animate ghost balls whenever another player's `lastPutt.at` advances. */
function useGhostAnims(v: MiniGolfView, excludeId: string | null, clock?: () => number) {
  const holeIdx = v.holeOrder[v.hole] ?? 0;
  const seenAt = useRef<Record<string, number>>({});
  const animsRef = useRef<Record<string, ActiveAnim>>({});
  const [, setFrame] = useState(0);

  // Detect new putts from other players and drive RAF animation cleanly.
  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let added = false;
    for (const id of v.ids) {
      if (id === excludeId) continue;
      const lp: LastPutt | null = v.balls[id]?.lastPutt ?? null;
      if (!lp) {
        seenAt.current[id] = -1;
        continue;
      }
      if (seenAt.current[id] !== lp.at) {
        const hadPrev = seenAt.current[id] !== undefined;
        seenAt.current[id] = lp.at;
        if (hadPrev && !reduced) {
          // On a TV the roll starts when its obstacles stand where the player saw them.
          let wait = 0;
          if (clock) {
            const off = (lp.tick ?? 0) - clockTick(clock());
            const ticks = off - Math.round(off / CLOCK_TICKS) * CLOCK_TICKS;
            if (Math.abs(ticks) < 4 * TICKS_PER_SEC) wait = ticks * TICK_MS;
          }
          animsRef.current[id] = makeAnim(holeIdx, lp, performance.now() + wait);
          added = true;
        }
      }
    }
    if (!added && Object.keys(animsRef.current).length === 0) return;

    let raf = 0;
    const step = () => {
      const now = performance.now();
      let active = false;
      for (const k of Object.keys(animsRef.current)) {
        const a = animsRef.current[k]!;
        if (now - a.startMs >= animMs(a)) {
          delete animsRef.current[k];
        } else {
          active = true;
        }
      }
      setFrame((f) => f + 1);
      if (active) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [v, excludeId, holeIdx, clock]);

  // Clear ghost anims on hole change.
  useEffect(() => {
    animsRef.current = {};
  }, [v.hole]);

  return (players: ScreenPlayer[]): GhostBall[] => {
    const now = performance.now();
    return v.ids
      .filter((id) => id !== excludeId)
      .map((id) => {
        const b = v.balls[id]!;
        const p = players.find((x) => x.id === id);
        const anim = animsRef.current[id];
        const pose = anim ? sampleAnim(anim, now).pose : { x: b.x, y: b.y };
        return {
          id,
          ...pose,
          tint: tintHex(p?.avatar.tint),
          label: p?.name.slice(0, 1).toUpperCase() ?? '?',
          done: b.done,
          sunk: b.sunk && !anim,
        };
      });
  };
}

export const PlayerScreen: GameUi['PlayerScreen'] = ({
  view,
  me,
  sendAction,
  now: clockNow,
  ...props
}) => {
  const [localAnim, setLocalAnim] = useState<ActiveAnim | null>(null);
  const v = useShownGame(view as MiniGolfView, me, localAnim !== null);
  const clock = useSteadyClock(clockNow);
  const players = props.players as ScreenPlayer[];
  const landscape = useIsLandscape();
  const countdown = useCountdown(
    players.filter((p) => !p.bot).length > 1 ? v.holeDeadline : null,
    clockNow,
  );

  const holeIdx = v.holeOrder[v.hole] ?? 0;
  const hole = HOLES[holeIdx]!;
  const myState = v.balls[me];

  // Aim toward the cup by default when a hole opens or ball rests.
  const defaultAngle = useMemo(() => {
    if (!myState) return 2700;
    return normalizeAngle(
      Math.round((Math.atan2(hole.cup.y - myState.y, hole.cup.x - myState.x) * 1800) / Math.PI),
    );
  }, [hole.cup.x, hole.cup.y, myState]);

  const [angle, setAngle] = useState(defaultAngle);
  const [power, setPower] = useState(50);
  /** A drag on the board: too short to putt yet (letting go calls it off), or aimed. */
  const [pull, setPull] = useState<'none' | 'aimed' | null>(null);
  const [sending, setSending] = useState(false);
  const [animFrame, setAnimFrame] = useState<BallPose | null>(null);
  const [waterFlash, setWaterFlash] = useState(false);
  const [swing, setSwing] = useState<number>();
  // Where our putt came to rest, until the server has it: on a slow connection the ball stays put.
  const [landed, setLanded] = useState<BallPose | null>(null);

  const dragStartRef = useRef<{
    course: Point;
    clientX: number;
    clientY: number;
    id: number;
  } | null>(null);
  const pullRef = useRef<{ x: number; y: number; px: number; at: number } | null>(null);
  const holdDelayRef = useRef<number | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const holdDidRepeatRef = useRef(false);
  const [seenHole, setSeenHole] = useState(v.hole);

  const stopHold = () => {
    if (holdDelayRef.current !== null) {
      window.clearTimeout(holdDelayRef.current);
      holdDelayRef.current = null;
    }
    if (holdTimerRef.current !== null) {
      window.clearInterval(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };
  useEffect(() => () => stopHold(), []);

  useEffect(() => {
    dragStartRef.current = null;
    stopHold();
  }, [v.hole]);
  const startHold = (delta: number) => {
    stopHold();
    holdDidRepeatRef.current = false;
    holdDelayRef.current = window.setTimeout(() => {
      holdTimerRef.current = window.setInterval(() => {
        holdDidRepeatRef.current = true;
        setAngle((a) => normalizeAngle(a + delta));
      }, 40);
    }, 280);
  };

  // Reset aim and animation cleanly when moving to a new hole (render-time reset).
  if (seenHole !== v.hole) {
    setSeenHole(v.hole);
    // A drag begun on the last hole must not fire on this one.
    setPull(null);
    setLanded(null);
    setLocalAnim(null);
    setAnimFrame(null);
    setSwing(undefined);
    setWaterFlash(false);
    setPower(50);
    const b = v.balls[me];
    if (b) {
      const ang = normalizeAngle(
        Math.round((Math.atan2(hole.cup.y - b.y, hole.cup.x - b.x) * 1800) / Math.PI),
      );
      setAngle(ang);
    }
  }

  // Animate our own local putt immediately at 60fps.
  useEffect(() => {
    if (!localAnim) return;
    let raf = 0;
    const step = () => {
      const now = performance.now();
      setSwing(now < localAnim.startMs ? (localAnim.startMs - now) / SWING_MS : undefined);
      const s = sampleAnim(localAnim, now);
      setAnimFrame(s.pose);
      if (s.done) {
        if (localAnim.water) {
          setWaterFlash(true);
          window.setTimeout(() => setWaterFlash(false), 750);
        }
        setLocalAnim(null);
        setAnimFrame(null);
        // It lies the way it stopped, dimples and all.
        if (!localAnim.water)
          setLanded({ ...s.pose, x: Math.round(s.pose.x), y: Math.round(s.pose.y) });
        if (!localAnim.sunk && !localAnim.water)
          setAngle(
            normalizeAngle(
              (Math.atan2(hole.cup.y - s.pose.y, hole.cup.x - s.pose.x) * 1800) / Math.PI,
            ),
          );
      } else {
        raf = requestAnimationFrame(step);
      }
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [localAnim, hole.cup]);

  const ghostFn = useGhostAnims(v, me);
  const ghosts = ghostFn(players);

  const canPutt = Boolean(myState && !myState.done && !v.over && !localAnim && !sending);

  const firePutt = (puttAngle: number, puttPower: number) => {
    if (!myState || !canPutt) return;
    stopHold();
    dragStartRef.current = null;
    setPull(null);
    const a = normalizeAngle(puttAngle);
    const p = Math.max(POWER_MIN, Math.min(POWER_MAX, Math.round(puttPower)));

    // 1. Start local deterministic animation right away (zero wait).
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const delay = reduced ? 0 : SWING_MS;
    const tick = clockTick(clock() + delay);
    const anim = makeAnim(
      holeIdx,
      {
        fromX: myState.x,
        fromY: myState.y,
        angle: a,
        power: p,
        tick,
      },
      performance.now() + delay,
    );
    setAngle(a);
    setPower(p);
    setLanded({ x: anim.endX, y: anim.endY });
    if (reduced) {
      if (anim.water) {
        setWaterFlash(true);
        window.setTimeout(() => setWaterFlash(false), 700);
      }
    } else {
      setSwing(1);
      setLocalAnim(anim);
      setAnimFrame({ x: myState.x, y: myState.y });
    }
    setSending(true);

    // 2. Send exactly ONE action per putt to the server.
    const action: MiniGolfAction = {
      type: 'putt',
      hole: v.hole,
      stroke: myState.strokes,
      angle: a,
      power: p,
      tick,
    };
    void Promise.resolve(sendAction(action))
      .catch(() => false)
      .then((saved) => {
        setSending(false);
        if (saved === false) {
          setLanded(null);
          setSwing(undefined);
          setLocalAnim(null);
          setAnimFrame(null);
        }
      });
  };

  // Pointer slingshot drag on the board SVG only. Pulls are measured on the glass, not the course,
  // so a small phone gives as much room for a careful putt as a laptop does.
  const pullOf = (e: ReactPointerEvent<SVGSVGElement>) => {
    const from = dragStartRef.current;
    if (!from) return null;
    const cur = clientToCourse(e.currentTarget, e.clientX, e.clientY, landscape);
    if (!cur) return null;
    return {
      x: from.course.x - cur.x,
      y: from.course.y - cur.y,
      px: Math.hypot(e.clientX - from.clientX, e.clientY - from.clientY),
      at: e.timeStamp,
    };
  };

  const onPointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!canPutt || dragStartRef.current) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const course = clientToCourse(e.currentTarget, e.clientX, e.clientY, landscape);
    if (!course) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartRef.current = { course, clientX: e.clientX, clientY: e.clientY, id: e.pointerId };
    pullRef.current = null;
    setPull('none');
  };

  const onPointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (dragStartRef.current?.id !== e.pointerId) return;
    const raw = pullOf(e);
    if (!raw) return;
    // A slow hand is steadied and a quick one is followed closely.
    const last = pullRef.current;
    const speed = last ? Math.abs(raw.px - last.px) / Math.max(1, raw.at - last.at) : 1;
    const keep = last ? Math.max(0, 0.7 - speed) : 0;
    const now = last
      ? {
          x: raw.x + (last.x - raw.x) * keep,
          y: raw.y + (last.y - raw.y) * keep,
          px: raw.px + (last.px - raw.px) * keep,
          at: raw.at,
        }
      : raw;
    pullRef.current = now;
    if (raw.px < PULL_MIN || now.px < PULL_MIN) {
      setPull('none');
      return;
    }
    setPull('aimed');
    setAngle(normalizeAngle(Math.round((Math.atan2(now.y, now.x) * 1800) / Math.PI)));
    setPower(pullPower(now.px));
  };

  // What was on screen is what gets hit: a finger rolls as it lifts, and that must not count.
  const onPointerUp = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (dragStartRef.current?.id !== e.pointerId) return;
    const aimed = pull === 'aimed' && (pullOf(e)?.px ?? 0) >= PULL_MIN;
    dragStartRef.current = null;
    setPull(null);
    if (aimed) firePutt(angle, power);
  };

  const onPointerCancel = () => {
    dragStartRef.current = null;
    setPull(null);
  };

  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (!canPutt) return;
    if (e.key === 'Escape') {
      onPointerCancel();
      return;
    }
    if ((e.target as HTMLElement).tagName === 'INPUT' && e.key.startsWith('Arrow')) return;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setAngle((a) => normalizeAngle(a - (e.shiftKey ? 50 : 10)));
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      setAngle((a) => normalizeAngle(a + (e.shiftKey ? 50 : 10)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setPower((p) => Math.min(POWER_MAX, p + 5));
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setPower((p) => Math.max(POWER_MIN, p - 5));
    } else if (e.key === 'Enter' || e.key === ' ') {
      if ((e.target as HTMLElement).tagName === 'BUTTON') return;
      e.preventDefault();
      firePutt(angle, power);
    }
  };

  const lie: BallPose | null = myState ? { x: myState.x, y: myState.y } : null;
  // The pose it stopped in is kept while it's still lying there, or until the server has the putt.
  const settled =
    landed && lie && (sending || Math.hypot(landed.x - lie.x, landed.y - lie.y) < 2) ? landed : lie;
  const shownBall = animFrame ?? settled;

  const aim: AimState | null =
    swing !== undefined
      ? { angle, power, active: true, swing }
      : canPutt && pull !== 'none'
        ? { angle, power, active: pull === 'aimed' }
        : null;
  const limit = strokeLimit(hole);
  const statusText = v.over
    ? 'Round complete.'
    : waterFlash
      ? 'Splash! +1 penalty stroke, back to your lie.'
      : myState?.sunk
        ? `Sunk in ${myState.strokes}! Waiting for the others.`
        : myState?.done
          ? 'Stroke limit reached. Waiting for the others.'
          : localAnim
            ? 'Rolling…'
            : pull === 'aimed'
              ? `Power ${power}%. Let go to putt, or slide back to call it off.`
              : pull === 'none'
                ? 'Pull further to putt.'
                : 'Drag back anywhere to aim, or nudge below.';

  return (
    <div className="mgolf mgolf--play" data-place={hole.place} tabIndex={0} onKeyDown={onKeyDown}>
      <header className="mgolf-head">
        <div className="mgolf-head__hole">
          <strong>
            Hole {v.hole + 1}/{v.holeOrder.length}
          </strong>
          <span className="mgolf-head__name">
            {hole.place} · {hole.name} · Par {hole.par}
          </span>
        </div>
        <div className="mgolf-head__stats">
          <span>Total {v.totals[me] ?? 0}</span>
          {countdown !== null && (
            <span className="mgolf-timer" aria-label={`${countdown} seconds left on this hole`}>
              {countdown}s
            </span>
          )}
        </div>
      </header>

      <div className="mgolf-body">
        <section className="mgolf-stage" aria-label={`${hole.name}, par ${hole.par}`}>
          <Board
            hole={hole}
            landscape={landscape}
            myBall={shownBall}
            myBallSunk={myState?.sunk && !localAnim}
            clock={clock}
            ghosts={ghosts}
            aim={aim}

            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerCancel}
          />
        </section>
      </div>

      <aside className="mgolf-panel" aria-label="Controls and standings">
        <p className="mgolf-status" role="status" aria-live="polite">
          {statusText}
        </p>

        <ul className="mgolf-players" aria-label="Players">
          {v.ids.map((id) => {
            const p = players.find((x) => x.id === id);
            const b = v.balls[id]!;
            return (
              <li key={id} className={`mgolf-player${b.done ? ' is-done' : ''}`}>
                {p && <Token avatar={p.avatar} size={24} away={p.online === false} />}
                <span className="mgolf-player__name">{nameOf(players, id, me)}</span>
                <span className="mgolf-player__hole">
                  {b.sunk
                    ? 'In the cup'
                    : b.done
                      ? `Max ${strokeLimit(hole)}`
                      : `On putt ${b.strokes + 1}`}
                </span>
                <strong className="mgolf-player__tot">{v.totals[id] ?? 0}</strong>
              </li>
            );
          })}
        </ul>

        <div className="mgolf-controls">
          <strong className="mgolf-count" role="status">
            {waterFlash
              ? 'Water +1'
              : myState?.sunk && !localAnim
                ? 'Sunk'
                : myState?.done && !localAnim
                  ? 'Limit'
                  : 'Strokes'}
            <span>
              {myState?.strokes ?? 0}/{limit}
            </span>
          </strong>
          {[-1, 1].map((by) => (
            <button
              key={by}
              type="button"
              className="mgolf-btn"
              disabled={!canPutt}
              aria-label={by < 0 ? 'Turn aim left' : 'Turn aim right'}
              onPointerDown={() => startHold(by * 15)}
              onPointerUp={stopHold}
              onPointerCancel={stopHold}
              onPointerLeave={stopHold}
              onClick={(e) => {
                if (!holdDidRepeatRef.current || !e.detail)
                  setAngle((a) => normalizeAngle(a + by * 5));
                holdDidRepeatRef.current = false;
              }}
            >
              <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
                <path
                  d={by < 0 ? 'M16 4L8 12L16 20' : 'M8 4L16 12L8 20'}
                  stroke="currentColor"
                  strokeWidth="3"
                  fill="none"
                  strokeLinecap="round"
                />
              </svg>
            </button>
          ))}
          <label className="mgolf-power">
            <span>Power {power}%</span>
            <input
              aria-label="Power"
              type="range"
              min="1"
              max="100"
              value={power}
              disabled={!canPutt}
              onChange={(e) => setPower(Number(e.target.value))}
            />
          </label>
          <button
            type="button"
            className="mgolf-btn mgolf-btn--putt"
            disabled={!canPutt}
            onClick={() => firePutt(angle, power)}
          >
            Putt
          </button>
        </div>
      </aside>

      <HoleMoment v={v} players={players} me={me} />
    </div>
  );
};

export const TvScreen: GameUi['TvScreen'] = ({ tableView, now: clockNow, ...props }) => {
  const v = useShownGame(tableView as MiniGolfView, null, false, TV_LAG_MS);
  const clock = useSteadyClock(clockNow, TV_LAG_MS);
  const players = props.players as ScreenPlayer[];
  const holeIdx = v.holeOrder[v.hole] ?? 0;
  const hole = HOLES[holeIdx]!;
  const countdown = useCountdown(
    players.filter((p) => !p.bot).length > 1 ? v.holeDeadline : null,
    clockNow,
  );
  const ghostFn = useGhostAnims(v, null, clock);
  const ghosts = ghostFn(players);
  const ranked = [...v.ids].sort((a, b) => (v.totals[a] ?? 0) - (v.totals[b] ?? 0));

  return (
    <div className="mgolf mgolf-tv" data-place={hole.place}>
      <div className="mgolf-tv__board">
        <Board hole={hole} landscape myBall={null} clock={clock} ghosts={ghosts} />
      </div>
      <aside className="mgolf-tv__side">
        <h2>
          Hole {v.hole + 1} of {v.holeOrder.length}
        </h2>
        <p className="mgolf-tv__meta">
          {hole.place} · {hole.name} · Par {hole.par}
        </p>
        {countdown !== null && <div className="mgolf-tv__timer">{countdown}s left on hole</div>}
        <ul className="mgolf-tv__list">
          {ranked.map((id) => {
            const p = players.find((x) => x.id === id);
            const b = v.balls[id]!;
            return (
              <li key={id} className={b.done ? 'is-done' : ''}>
                {p && <Token avatar={p.avatar} size={40} />}
                <span className="mgolf-tv__name">{nameOf(players, id)}</span>
                <span className="mgolf-tv__strokes">
                  {b.sunk
                    ? 'In the cup'
                    : b.done
                      ? `Max ${strokeLimit(hole)}`
                      : `On putt ${b.strokes + 1}`}
                </span>
                <strong className="mgolf-tv__total">{v.totals[id] ?? 0}</strong>
              </li>
            );
          })}
        </ul>
      </aside>
      <HoleMoment v={v} players={players} tv />
    </div>
  );
};

export const WatchScreen: NonNullable<GameUi['WatchScreen']> = ({ tableView, players, now }) => {
  const v = useShownGame(tableView as MiniGolfView, null, false, TV_LAG_MS);
  const clock = useSteadyClock(now, TV_LAG_MS);
  const landscape = useIsLandscape();
  const ps = players as ScreenPlayer[];
  const holeIdx = v.holeOrder[v.hole] ?? 0;
  const hole = HOLES[holeIdx]!;
  const ghostFn = useGhostAnims(v, null, clock);
  const ghosts = ghostFn(ps);

  return (
    <div className="mgolf mgolf-watch" data-place={hole.place}>
      <header className="mgolf-head">
        <div className="mgolf-head__hole">
          <strong>
            Hole {v.hole + 1}/{v.holeOrder.length}
          </strong>
          <span className="mgolf-head__name">
            {hole.place} · {hole.name} · Par {hole.par}
          </span>
        </div>
        <div className="mgolf-head__stats">
          <span>Watching</span>
        </div>
      </header>
      <section className="mgolf-stage">
        <Board hole={hole} landscape={landscape} myBall={null} clock={clock} ghosts={ghosts} />
      </section>
      <ul className="mgolf-watch__list">
        {v.ids.map((id) => {
          const p = ps.find((x) => x.id === id);
          const b = v.balls[id]!;
          return (
            <li key={id} className={`mgolf-player${b.done ? ' is-done' : ''}`}>
              {p && <Token avatar={p.avatar} size={22} />}
              <span className="mgolf-player__name">{nameOf(ps, id)}</span>
              <strong className="mgolf-player__tot">{v.totals[id] ?? 0}</strong>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

function ScorecardReveal({
  rv,
  players,
  tv,
}: {
  rv: MiniGolfReveal;
  players: ScreenPlayer[];
  tv?: boolean;
}) {
  const ranked = [...rv.ids].sort((a, b) => (rv.totals[a] ?? 0) - (rv.totals[b] ?? 0));
  return (
    <div className={`mgolf mgolf-reveal${tv ? ' mgolf-reveal--tv' : ''}`}>
      <table className="mgolf-reveal__table">
        <thead>
          <tr>
            <th>Player</th>
            {rv.holeOrder.map((idx, i) => (
              <th key={i} title={HOLES[idx]?.place + ' · ' + HOLES[idx]?.name}>
                H{i + 1}
              </th>
            ))}
            <th>Total</th>
          </tr>
        </thead>
        <tbody>
          {ranked.map((id) => {
            const p = players.find((x) => x.id === id);
            const tot = rv.totals[id] ?? 0;
            return (
              <tr key={id}>
                <td>{p?.name ?? 'Someone'}</td>
                {rv.holeOrder.map((_, i) => (
                  <td key={i}>{rv.scores[id]?.[i]?.strokes ?? '—'}</td>
                ))}
                <td>
                  <strong>{tot}</strong>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export const Reveal: NonNullable<GameUi['Reveal']> = ({ result, players }) => (
  <ScorecardReveal rv={result.reveal as MiniGolfReveal} players={players} />
);

export const TvReveal: NonNullable<GameUi['TvReveal']> = ({ result, players }) => (
  <ScorecardReveal rv={result.reveal as MiniGolfReveal} players={players} tv />
);
