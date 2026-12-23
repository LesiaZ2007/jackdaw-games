'use client';

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { Token, useMoment, VerdictMoment, type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import { HOLES, type Point } from '../courses';
import { normalizeAngle, POWER_MAX, POWER_MIN, simulatePutt, TICKS_PER_SEC } from '../physics';
import {
  MAX_STROKES,
  type LastPutt,
  type MiniGolfAction,
  type MiniGolfReveal,
  type MiniGolfView,
} from '../rules';
import { CarpetBoard, clientToCourse, type AimState, type GhostBall } from './carpet';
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

interface ActiveAnim {
  path: Point[];
  startMs: number;
  durationMs: number;
  water: boolean;
  sunk: boolean;
  endX: number;
  endY: number;
  stroke: number;
  totalTicks: number;
}

function makeAnim(
  holeIdx: number,
  fromX: number,
  fromY: number,
  angle: number,
  power: number,
  stroke: number,
): ActiveAnim {
  const hole = HOLES[holeIdx]!;
  const sim = simulatePutt(hole, { fromX, fromY, angle, power, stroke }, true);
  const durationMs = Math.max(260, Math.min(2600, Math.round((sim.ticks / TICKS_PER_SEC) * 1000)));
  return {
    path: sim.path,
    startMs: performance.now(),
    durationMs,
    water: sim.water,
    sunk: sim.sunk,
    endX: sim.endX,
    endY: sim.endY,
    stroke,
    totalTicks: sim.ticks,
  };
}

function sampleAnim(anim: ActiveAnim, nowMs: number): { pt: Point; tick: number; done: boolean } {
  const elapsed = nowMs - anim.startMs;
  const frac = Math.max(0, Math.min(1, elapsed / anim.durationMs));
  const idx = Math.min(anim.path.length - 1, Math.floor(frac * (anim.path.length - 1)));
  return {
    pt: anim.path[idx] ?? { x: anim.endX, y: anim.endY },
    tick: Math.round(frac * anim.totalTicks),
    done: elapsed >= anim.durationMs,
  };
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
function useGhostAnims(v: MiniGolfView, excludeId: string | null) {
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
      if (!lp) continue;
      if (seenAt.current[id] !== lp.at) {
        const hadPrev = seenAt.current[id] !== undefined;
        seenAt.current[id] = lp.at;
        if (hadPrev && !reduced) {
          animsRef.current[id] = makeAnim(
            holeIdx,
            lp.fromX,
            lp.fromY,
            lp.angle,
            lp.power,
            lp.stroke,
          );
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
        if (now - a.startMs >= a.durationMs) {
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
  }, [v, excludeId, holeIdx]);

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
        const pt = anim ? sampleAnim(anim, now).pt : { x: b.x, y: b.y };
        return {
          id,
          x: pt.x,
          y: pt.y,
          tint: tintHex(p?.avatar.tint),
          label: p?.name.slice(0, 1).toUpperCase() ?? '?',
          done: b.done,
          sunk: b.sunk,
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
  const v = view as MiniGolfView;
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
  const [power, setPower] = useState(55);
  const [dragging, setDragging] = useState(false);
  const [sending, setSending] = useState(false);
  const [localAnim, setLocalAnim] = useState<ActiveAnim | null>(null);
  const [animFrame, setAnimFrame] = useState<{ pt: Point; tick: number } | null>(null);
  const [waterFlash, setWaterFlash] = useState(false);
  const [trail, setTrail] = useState<Point[]>([]);
  // Where our putt came to rest, until the server has it: on a slow connection the ball stays put.
  const [landed, setLanded] = useState<Point | null>(null);

  const dragStartRef = useRef<Point | null>(null);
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

  const startHold = (delta: number) => {
    stopHold();
    holdDidRepeatRef.current = false;
    holdDelayRef.current = window.setTimeout(() => {
      holdTimerRef.current = window.setInterval(() => {
        holdDidRepeatRef.current = true;
        setAngle((a) => normalizeAngle(a + delta));
      }, 70);
    }, 280);
  };

  // Reset aim and animation cleanly when moving to a new hole (render-time reset).
  if (seenHole !== v.hole) {
    setSeenHole(v.hole);
    // A drag begun on the last hole must not fire on this one.
    setDragging(false);
    setLanded(null);
    setLocalAnim(null);
    setAnimFrame(null);
    setTrail([]);
    setWaterFlash(false);
    setPower(55);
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
      const s = sampleAnim(localAnim, performance.now());
      setAnimFrame({ pt: s.pt, tick: s.tick });
      if (s.done) {
        if (localAnim.water) {
          setWaterFlash(true);
          window.setTimeout(() => setWaterFlash(false), 750);
        }
        setLocalAnim(null);
        setAnimFrame(null);
      } else {
        raf = requestAnimationFrame(step);
      }
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [localAnim]);

  const ghostFn = useGhostAnims(v, me);
  const ghosts = ghostFn(players);

  const canPutt = Boolean(myState && !myState.done && !v.over && !localAnim && !sending);

  const firePutt = (puttAngle: number, puttPower: number) => {
    if (!myState || !canPutt) return;
    const a = normalizeAngle(puttAngle);
    const p = Math.max(POWER_MIN, Math.min(POWER_MAX, Math.round(puttPower)));
    const nextStrokeNum = myState.strokes + 1;

    // 1. Start local deterministic animation right away (zero wait).
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const anim = makeAnim(holeIdx, myState.x, myState.y, a, p, nextStrokeNum);
    setTrail(anim.path);
    setLanded({ x: anim.endX, y: anim.endY });
    if (reduced) {
      if (anim.water) {
        setWaterFlash(true);
        window.setTimeout(() => setWaterFlash(false), 700);
      }
    } else {
      setLocalAnim(anim);
      setAnimFrame({ pt: { x: myState.x, y: myState.y }, tick: 0 });
    }
    setSending(true);

    // 2. Send exactly ONE action per putt to the server.
    const action: MiniGolfAction = {
      type: 'putt',
      hole: v.hole,
      stroke: myState.strokes,
      angle: a,
      power: p,
    };
    void Promise.resolve(sendAction(action))
      .catch(() => false)
      .then((saved) => {
        setSending(false);
        setLanded(null);
        if (saved === false) {
          setTrail([]);
          setLocalAnim(null);
          setAnimFrame(null);
        }
      });
  };

  // Pointer slingshot drag on the carpet SVG only.
  const onPointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!canPutt) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const pt = clientToCourse(e.currentTarget, e.clientX, e.clientY, landscape);
    if (!pt) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartRef.current = pt;
    setDragging(true);
  };

  const onPointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!dragging || !dragStartRef.current) return;
    const cur = clientToCourse(e.currentTarget, e.clientX, e.clientY, landscape);
    if (!cur) return;
    // Drag back from start point (slingshot vector points opposite the pull).
    const dx = dragStartRef.current.x - cur.x;
    const dy = dragStartRef.current.y - cur.y;
    const pullDist = Math.hypot(dx, dy);
    if (pullDist < 8) return;
    const newAngle = normalizeAngle(Math.round((Math.atan2(dy, dx) * 1800) / Math.PI));
    const newPower = Math.max(POWER_MIN, Math.min(POWER_MAX, Math.round((pullDist / 220) * 100)));
    setAngle(newAngle);
    setPower(newPower);
  };

  const onPointerUp = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!dragging || !dragStartRef.current) return;
    const cur = clientToCourse(e.currentTarget, e.clientX, e.clientY, landscape);
    const start = dragStartRef.current;
    dragStartRef.current = null;
    setDragging(false);
    if (!cur) return;
    const dx = start.x - cur.x;
    const dy = start.y - cur.y;
    const pullDist = Math.hypot(dx, dy);
    if (pullDist >= 16) {
      const releaseAngle = normalizeAngle(Math.round((Math.atan2(dy, dx) * 1800) / Math.PI));
      const releasePower = Math.max(
        POWER_MIN,
        Math.min(POWER_MAX, Math.round((pullDist / 220) * 100)),
      );
      setAngle(releaseAngle);
      setPower(releasePower);
      firePutt(releaseAngle, releasePower);
    }
  };

  const onPointerCancel = () => {
    dragStartRef.current = null;
    setDragging(false);
  };

  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (!canPutt) return;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setAngle((a) => normalizeAngle(a - (e.shiftKey ? 50 : 15)));
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      setAngle((a) => normalizeAngle(a + (e.shiftKey ? 50 : 15)));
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

  const shownBall: Point | null = animFrame
    ? animFrame.pt
    : (landed ?? (myState ? { x: myState.x, y: myState.y } : null));

  const aim: AimState | null = canPutt ? { angle, power, active: dragging } : null;

  // Deterministic idle gate tick preview for the current stroke.
  const gateStroke = myState ? myState.strokes + (localAnim ? 0 : 1) : 1;
  const gateTick = animFrame ? animFrame.tick : 0;

  const statusText = v.over
    ? 'Round complete.'
    : waterFlash
      ? 'Splash! +1 penalty stroke, back to your lie.'
      : myState?.sunk
        ? `Sunk in ${myState.strokes}! Waiting for the others.`
        : myState?.done
          ? 'Max 7 strokes reached. Waiting for the others.'
          : localAnim
            ? 'Rolling…'
            : dragging
              ? `Power ${power}%. Let go to putt.`
              : 'Drag back anywhere to aim, or nudge below.';

  return (
    <div className="mgolf mgolf--play" tabIndex={-1} onKeyDown={onKeyDown}>
      <header className="mgolf-head">
        <div className="mgolf-head__hole">
          <strong>
            Hole {v.hole + 1}/{v.holeOrder.length}
          </strong>
          <span className="mgolf-head__name">
            {hole.name} · Par {hole.par}
          </span>
        </div>
        <div className="mgolf-head__stats">
          <span>
            Putts {myState?.strokes ?? 0} of {MAX_STROKES}
          </span>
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
          <CarpetBoard
            hole={hole}
            landscape={landscape}
            myBall={shownBall}
            myBallSunk={myState?.sunk && !localAnim}
            myBallWater={waterFlash}
            gateStroke={gateStroke}
            gateTick={gateTick}
            ghosts={ghosts}
            aim={aim}
            trail={trail}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerCancel}
            className={landscape ? 'mgolf-carpet--landscape' : undefined}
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
                  {b.sunk ? 'In the cup' : b.done ? 'Max 7 putts' : `On putt ${b.strokes + 1}`}
                </span>
                <strong className="mgolf-player__tot">{v.totals[id] ?? 0}</strong>
              </li>
            );
          })}
        </ul>

        <div className="mgolf-controls">
          <div className="mgolf-power-row" role="group" aria-label="Power">
            <button
              type="button"
              className="mgolf-pbtn"
              disabled={!canPutt}
              aria-label="Less power"
              onClick={() => setPower((p) => Math.max(POWER_MIN, p - 5))}
            >
              −
            </button>
            <div className="mgolf-power">
              <span className="mgolf-power__label">Power {power}%</span>
              <div className="mgolf-power__bar" aria-hidden="true">
                <div className="mgolf-power__fill" style={{ width: `${power}%` }} />
              </div>
            </div>
            <button
              type="button"
              className="mgolf-pbtn"
              disabled={!canPutt}
              aria-label="More power"
              onClick={() => setPower((p) => Math.min(POWER_MAX, p + 5))}
            >
              +
            </button>
          </div>

          <div className="mgolf-aim-row" role="group" aria-label="Aim controls">
            <button
              type="button"
              className="mgolf-btn"
              disabled={!canPutt}
              aria-label="Turn aim left"
              onPointerDown={() => canPutt && startHold(-22)}
              onPointerUp={stopHold}
              onPointerLeave={stopHold}
              onPointerCancel={stopHold}
              onClick={() => {
                if (holdDidRepeatRef.current) {
                  holdDidRepeatRef.current = false;
                  return;
                }
                setAngle((a) => normalizeAngle(a - 25));
              }}
            >
              ↺ Left
            </button>
            <button
              type="button"
              className="mgolf-btn"
              disabled={!canPutt}
              aria-label="Turn aim right"
              onPointerDown={() => canPutt && startHold(22)}
              onPointerUp={stopHold}
              onPointerLeave={stopHold}
              onPointerCancel={stopHold}
              onClick={() => {
                if (holdDidRepeatRef.current) {
                  holdDidRepeatRef.current = false;
                  return;
                }
                setAngle((a) => normalizeAngle(a + 25));
              }}
            >
              Right ↻
            </button>
            <button
              type="button"
              className="mgolf-btn mgolf-btn--putt"
              disabled={!canPutt}
              onClick={() => firePutt(angle, power)}
            >
              Putt
            </button>
          </div>
        </div>
      </aside>

      <HoleMoment v={v} players={players} me={me} />
    </div>
  );
};

export const TvScreen: GameUi['TvScreen'] = ({ tableView, now: clockNow, ...props }) => {
  const v = tableView as MiniGolfView;
  const players = props.players as ScreenPlayer[];
  const holeIdx = v.holeOrder[v.hole] ?? 0;
  const hole = HOLES[holeIdx]!;
  const countdown = useCountdown(
    players.filter((p) => !p.bot).length > 1 ? v.holeDeadline : null,
    clockNow,
  );
  const ghostFn = useGhostAnims(v, null);
  const ghosts = ghostFn(players);
  const ranked = [...v.ids].sort((a, b) => (v.totals[a] ?? 0) - (v.totals[b] ?? 0));

  return (
    <div className="mgolf mgolf-tv">
      <div className="mgolf-tv__board">
        <CarpetBoard
          hole={hole}
          landscape
          myBall={null}
          gateStroke={1}
          gateTick={0}
          ghosts={ghosts}
          className="mgolf-carpet--landscape mgolf-carpet--watch"
        />
      </div>
      <aside className="mgolf-tv__side">
        <h2>
          Hole {v.hole + 1} of {v.holeOrder.length}
        </h2>
        <p className="mgolf-tv__meta">
          {hole.name} · Par {hole.par}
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
                  {b.sunk ? 'In the cup' : b.done ? 'Max 7' : `On putt ${b.strokes + 1}`}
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

export const WatchScreen: NonNullable<GameUi['WatchScreen']> = ({ tableView, players }) => {
  const v = tableView as MiniGolfView;
  const ps = players as ScreenPlayer[];
  const holeIdx = v.holeOrder[v.hole] ?? 0;
  const hole = HOLES[holeIdx]!;
  const ghostFn = useGhostAnims(v, null);
  const ghosts = ghostFn(ps);

  return (
    <div className="mgolf mgolf-watch">
      <header className="mgolf-head">
        <div className="mgolf-head__hole">
          <strong>
            Hole {v.hole + 1}/{v.holeOrder.length}
          </strong>
          <span className="mgolf-head__name">
            {hole.name} · Par {hole.par}
          </span>
        </div>
        <div className="mgolf-head__stats">
          <span>Watching</span>
        </div>
      </header>
      <section className="mgolf-stage">
        <CarpetBoard
          hole={hole}
          landscape={false}
          myBall={null}
          gateStroke={1}
          gateTick={0}
          ghosts={ghosts}
          className="mgolf-carpet--watch"
        />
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
              <th key={i} title={HOLES[idx]?.name}>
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
