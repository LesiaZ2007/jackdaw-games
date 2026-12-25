'use client';

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { useTheme, type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import {
  angleOf,
  direction,
  FOOT_X,
  freeSpot,
  H,
  HEAD_X,
  POWER_MAX,
  R,
  sight,
  SPIN_MAX,
  TURN,
  W,
  type Shot,
  type Spot,
} from '../physics';
import { legalTargets, shooterOf, type BilliardsAction, type BilliardsView } from '../rules';
import { Board } from './board';
import { unlockChime } from './chime';
import { Call, Order, RackMoment, Sides, statusOf, useShotClock } from './parts';
import type { Stage } from './stage';
import './billiards.css';

/**
 * The game as this screen shows it. A new shot is played out from its own start before anything
 * else changes, so nobody reads the score ahead of the balls. The shooter's own shot plays at
 * once and the server's answer catches up with it.
 */
function useShots(live: BilliardsView, stage: Stage | null) {
  const target = live.last?.shot ?? 0;
  const [shown, setShown] = useState(live);
  const [seen, setSeen] = useState(target);
  const [own, setOwn] = useState<{ shot: number; rolled: boolean } | null>(null);
  const playing = useRef(0);

  if (own?.rolled && target >= own.shot) {
    setOwn(null);
    setSeen(own.shot);
  }
  const settled = !own && target <= seen;
  if (settled && shown !== live) setShown(live);

  useEffect(() => {
    if (!stage || settled || own || playing.current) return;
    const l = live.last!;
    playing.current = l.shot;
    stage.play(l.from, l, () => {
      playing.current = 0;
      setSeen(l.shot);
    });
  }, [stage, settled, own, live, seen]);

  useEffect(() => {
    if (stage && settled) stage.rest(shown.balls, true);
  }, [stage, settled, shown.balls]);

  const strike = (from: Spot[], shot: Shot, back: number) => {
    const n = shown.shot + 1;
    setOwn({ shot: n, rolled: false });
    stage!.play(from, shot, () => setOwn((o) => o && { ...o, rolled: true }), back);
  };
  /** The server refused it: put everything back. */
  const undo = () => setOwn(null);
  return { shown, settled, strike, undo };
}

interface Hold {
  angle: number;
  power: number;
  x: number;
  y: number;
  sx: number;
  sy: number;
  bad: boolean;
}

/** Where the cue ball starts from when it's in hand and off the table, and a sensible first aim. */
function opening(v: BilliardsView): Hold {
  let [x, y] = v.balls[0] ? [v.balls[0][0] / 100, v.balls[0][1] / 100] : [HEAD_X, H / 2];
  for (let k = 1; k < 40 && v.hand !== 'none' && !freeSpot(v.balls, x, y); k++) {
    x = HEAD_X - (k % 5) * 80;
    y = H / 2 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 44;
  }
  let best = { angle: angleOf(FOOT_X - x, H / 2 - y), far: Infinity };
  if (v.rackShot) {
    for (const n of legalTargets(v)) {
      // The 8 itself is down once a rack is won.
      const p = v.balls[n];
      if (!p) continue;
      const dx = p[0] / 100 - x;
      const dy = p[1] / 100 - y;
      const far = Math.sqrt(dx * dx + dy * dy);
      const clear = sight(v.balls, x, y, dx / far, dy / far).ball === n;
      const cost = clear ? far : far + 5000;
      if (cost < best.far) best = { angle: angleOf(dx, dy), far: cost };
    }
  }
  return { angle: best.angle, power: 0, x, y, sx: 0, sy: 0, bad: false };
}

const turnBy = (angle: number, by: number) => (((angle + Math.round(by)) % TURN) + TURN) % TURN;
/** A nudge: a tenth of a degree. */
const NUDGE = TURN / 3600;

type Grip =
  | { kind: 'place'; id: number; dx: number; dy: number; ok: [number, number] }
  | { kind: 'pull'; id: number; x: number; y: number }
  | { kind: 'turn'; id: number; x: number; y: number; at: number; moved: number };

export const PlayerScreen: GameUi['PlayerScreen'] = ({ view, me, sendAction, now, ...props }) => {
  const live = view as BilliardsView;
  const players = props.players as ScreenPlayer[];
  const look = useTheme();
  const [stage, setStage] = useState<Stage | null>(null);
  const { shown: v, settled, strike, undo } = useShots(live, stage);
  const seconds = useShotClock(v, now);
  const mine = v.phase === 'play' && shooterOf(v) === me;
  const can = mine && settled && stage !== null;

  const [hold, setHold] = useState(() => opening(v));
  const [spinOpen, setSpinOpen] = useState(false);
  const turn = `${v.racks}:${v.shot}`;
  const [heldFor, setHeldFor] = useState(turn);
  if (heldFor !== turn) {
    setHeldFor(turn);
    setHold(opening(v));
    setSpinOpen(false);
  }
  const grip = useRef<Grip | null>(null);
  useEffect(() => {
    if (!can) grip.current = null;
  }, [can]);

  useLayoutEffect(() => {
    if (!stage || !settled) return;
    stage.setAim(
      can
        ? {
            angle: hold.angle,
            power: hold.power,
            x: hold.x,
            y: hold.y,
            guide: v.guide,
            legal: legalTargets(v),
            hand: v.hand === 'none' ? 'none' : hold.bad ? 'bad' : 'free',
            kitchen: v.hand === 'kitchen',
          }
        : null,
    );
  }, [stage, can, settled, hold, v]);

  const shoot = (h: Hold = hold) => {
    if (!can || h.bad || h.power < 1) return;
    grip.current = null;
    const place: [number, number] = [Math.round(h.x * 100), Math.round(h.y * 100)];
    const shot: Shot = { angle: h.angle, power: Math.round(h.power), sx: h.sx, sy: h.sy };
    const from = v.hand === 'none' ? v.balls : v.balls.map((p, n) => (n ? p : place));
    strike(from, shot, Math.max(1, (shot.power / POWER_MAX) * 260));
    setHold({ ...h, power: 0 });
    setSpinOpen(false);
    const action: BilliardsAction = {
      type: 'shoot',
      shot: v.shot,
      ...shot,
      ...(v.hand === 'none' ? {} : { place }),
    };
    void Promise.resolve(sendAction(action))
      .catch(() => false)
      .then((saved) => {
        if (saved === false) {
          setHold({ ...h, power: 0 });
          undo();
        }
      });
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    unlockChime();
    if (!can || grip.current) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const [x, y] = stage.toTable(e.clientX, e.clientY);
    const id = e.pointerId;
    e.currentTarget.setPointerCapture(id);
    const near = Math.hypot(x - hold.x, y - hold.y);
    if (v.hand !== 'none' && near < Math.max(R * 1.9, 30 * stage.unit)) {
      const ok: [number, number] = [hold.x, hold.y];
      grip.current = { kind: 'place', id, dx: hold.x - x, dy: hold.y - y, ok };
    } else if (e.pointerType === 'mouse') {
      grip.current = { kind: 'pull', id, x: e.clientX, y: e.clientY };
    } else {
      grip.current = { kind: 'turn', id, x: e.clientX, y: e.clientY, at: e.timeStamp, moved: 0 };
    }
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!can) return;
    const g = grip.current;
    if (!g) {
      if (e.pointerType !== 'mouse') return;
      const [x, y] = stage.toTable(e.clientX, e.clientY);
      const near = Math.hypot(x - hold.x, y - hold.y);
      if (near < R * (v.hand === 'none' ? 1 : 1.9)) return;
      setHold({ ...hold, power: 0, angle: angleOf(x - hold.x, y - hold.y) });
      return;
    }
    if (g.id !== e.pointerId) return;
    if (g.kind === 'place') {
      const [x, y] = stage.toTable(e.clientX, e.clientY);
      const far = v.hand === 'kitchen' ? HEAD_X : W - R;
      const nx = Math.round(Math.min(far, Math.max(R, x + g.dx)));
      const ny = Math.round(Math.min(H - R, Math.max(R, y + g.dy)));
      const bad = !freeSpot(v.balls, nx, ny);
      if (!bad) g.ok = [nx, ny];
      setHold({ ...hold, x: nx, y: ny, bad });
      return;
    }
    if (g.kind === 'pull') {
      // Only the pull along the cue counts, straight back from where it was pressed.
      const [dx, dy] = direction(hold.angle);
      const [ux, uy] = stage.upright ? [dy, -dx] : [dx, dy];
      const back = -((e.clientX - g.x) * ux + (e.clientY - g.y) * uy);
      const full = Math.min(260, innerHeight * 0.3);
      setHold({
        ...hold,
        power: Math.min(POWER_MAX, Math.max(0, ((back - 8) / full) * POWER_MAX)),
      });
      return;
    }
    const step = Math.hypot(e.clientX - g.x, e.clientY - g.y);
    if (!step) return;
    const [ax, ay] = stage.toTable(g.x, g.y);
    const [bx, by] = stage.toTable(e.clientX, e.clientY);
    const a = angleOf(ax - hold.x, ay - hold.y);
    let by2 = angleOf(bx - hold.x, by - hold.y) - a;
    if (by2 > TURN / 2) by2 -= TURN;
    if (by2 < -TURN / 2) by2 += TURN;
    // Close to the ball a finger swings wildly, so it counts for less there. A slow finger is
    // aiming with care, and turns the cue more finely.
    const close = Math.min(1, Math.hypot(bx - hold.x, by - hold.y) / (110 * stage.unit));
    const pace = Math.min(1, Math.max(0.3, step / Math.max(1, e.timeStamp - g.at) / 0.22));
    grip.current = { ...g, x: e.clientX, y: e.clientY, at: e.timeStamp, moved: g.moved + step };
    if (g.moved + step > 6) setHold({ ...hold, angle: turnBy(hold.angle, by2 * close * pace) });
  };

  const onPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const g = grip.current;
    if (!g || g.id !== e.pointerId) return;
    grip.current = null;
    if (!can) return;
    if (g.kind === 'place') setHold({ ...hold, x: g.ok[0], y: g.ok[1], bad: false });
    else if (g.kind === 'pull') shoot();
    else if (g.moved <= 6) {
      // A tap aims there, or at the middle of the ball it landed on.
      let [x, y] = stage.toTable(e.clientX, e.clientY);
      let near = Math.max(R * 1.5, 22 * stage.unit);
      v.balls.forEach((p, n) => {
        if (!p || !n) return;
        const far = Math.hypot(p[0] / 100 - x, p[1] / 100 - y);
        if (far < near) {
          near = far;
          [x, y] = [p[0] / 100, p[1] / 100];
        }
      });
      if (Math.hypot(x - hold.x, y - hold.y) > R) {
        setHold({ ...hold, angle: angleOf(x - hold.x, y - hold.y) });
      }
    }
  };

  const letGo = () => {
    const g = grip.current;
    grip.current = null;
    if (g?.kind === 'place') setHold((h) => ({ ...h, x: g.ok[0], y: g.ok[1], bad: false }));
    else setHold((h) => ({ ...h, power: 0 }));
  };

  // Keys work wherever the focus is, except while someone is typing.
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    keys.current = (e) => {
      const el = e.target as HTMLElement;
      if (!can || e.ctrlKey || e.metaKey || e.altKey) return;
      if (el.closest?.('input, textarea, select, [role="dialog"]')) return;
      if (e.key === 'Escape') {
        letGo();
        setSpinOpen(false);
        return;
      }
      const by = NUDGE * (e.shiftKey ? 10 : 1);
      if (e.key === 'ArrowLeft') setHold({ ...hold, angle: turnBy(hold.angle, -by) });
      else if (e.key === 'ArrowRight') setHold({ ...hold, angle: turnBy(hold.angle, by) });
      else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        const up = e.key === 'ArrowUp' ? 25 : -25;
        const power = hold.power ? hold.power + up : 400;
        setHold({ ...hold, power: Math.min(POWER_MAX, Math.max(25, power)) });
      } else if (e.key === ' ' && !el.closest?.('button, a')) {
        unlockChime();
        shoot({ ...hold, power: hold.power || 400 });
      } else return;
      e.preventDefault();
    };
  });
  useEffect(() => {
    const on = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);

  return (
    <div className="blr blr-phone" data-look={look}>
      <div className="blr-lay">
        <header className="blr-head">
          <Sides v={v} players={players} me={me} />
          <div className="blr-status">
            <Order v={v} />
            <p role="status">{statusOf(v, players, me, !settled)}</p>
            {seconds !== null && settled && (
              <span className="blr-clock" data-low={seconds <= 5 || undefined}>
                {seconds}s
              </span>
            )}
          </div>
        </header>
        <Board
          look={look}
          label={`The table, ${v.balls.filter((p, n) => p && n).length} balls left`}
          onStage={setStage}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={letGo}
        >
          {settled && <Call v={v} />}
        </Board>
        <Controls
          can={can}
          hold={hold}
          spinOpen={spinOpen}
          setSpinOpen={setSpinOpen}
          change={(p) => setHold((h) => ({ ...h, ...p }))}
          nudge={(by) => setHold((h) => ({ ...h, angle: turnBy(h.angle, by) }))}
          shoot={(power) => shoot({ ...hold, power })}
        />
      </div>
      <RackMoment v={v} players={players} me={me} />
    </div>
  );
};

/** Spin, nudges and the cue to pull. Everything is out of the way of the table. */
function Controls({
  can,
  hold,
  spinOpen,
  setSpinOpen,
  change,
  nudge,
  shoot,
}: {
  can: boolean;
  hold: Hold;
  spinOpen: boolean;
  setSpinOpen: (open: boolean) => void;
  change: (part: Partial<Hold>) => void;
  nudge: (by: number) => void;
  shoot: (power: number) => void;
}) {
  const timer = useRef(0);
  const stop = useCallback(() => window.clearTimeout(timer.current), []);
  useEffect(() => stop, [stop]);
  /** Held down, a nudge repeats, and quickens. */
  const press = (by: number) => {
    let n = 0;
    const go = () => {
      nudge(by * (n > 14 ? 5 : 1));
      timer.current = window.setTimeout(go, n++ ? 45 : 300);
    };
    stop();
    go();
  };
  const nudgeButton = (by: number, label: string, d: string) => (
    <button
      type="button"
      className="blr-key"
      disabled={!can}
      aria-label={label}
      onPointerDown={() => can && press(by)}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      // A keyboard or a screen reader clicks without a pointer.
      onClick={(e) => e.detail === 0 && nudge(by)}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d={d} />
      </svg>
    </button>
  );

  return (
    <div className="blr-tools" data-off={!can || undefined}>
      <button
        type="button"
        className="blr-key blr-key--spin"
        disabled={!can}
        aria-expanded={spinOpen}
        aria-label="Spin"
        onClick={() => setSpinOpen(!spinOpen)}
      >
        <SpinBall sx={hold.sx} sy={hold.sy} />
      </button>
      {nudgeButton(-NUDGE, 'Turn the aim left', 'M15 4 7 12l8 8')}
      <Pull can={can && !hold.bad} power={hold.power} change={change} shoot={shoot} />
      {nudgeButton(NUDGE, 'Turn the aim right', 'M9 4l8 8-8 8')}
      {spinOpen && can && <SpinPad hold={hold} change={change} close={() => setSpinOpen(false)} />}
    </div>
  );
}

const SpinBall = ({ sx, sy }: { sx: number; sy: number }) => (
  <svg className="blr-spin" viewBox="-50 -50 100 100" aria-hidden="true">
    <circle className="blr-spin__ball" r="46" />
    <path className="blr-spin__cross" d="M-46 0H46M0-46V46" />
    <circle className="blr-spin__dot" cx={sx * 0.3} cy={-sy * 0.3} r="11" />
  </svg>
);

/** A close look at the cue ball: put the tip where it should strike. */
function SpinPad({
  hold,
  change,
  close,
}: {
  hold: Hold;
  change: (part: Partial<Hold>) => void;
  close: () => void;
}) {
  const set = (e: ReactPointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    let x = ((e.clientX - r.left) / r.width - 0.5) / 0.3;
    let y = -((e.clientY - r.top) / r.height - 0.5) / 0.3;
    const far = Math.hypot(x, y);
    if (far > 1) [x, y] = [x / far, y / far];
    // A little stickiness at the middle, so plain hits are easy to come back to.
    if (far < 0.12) x = y = 0;
    change({ sx: Math.round(x * SPIN_MAX), sy: Math.round(y * SPIN_MAX) });
  };
  const words = [
    hold.sy > 12 ? 'Follow' : hold.sy < -12 ? 'Draw' : '',
    hold.sx > 12 ? 'right side' : hold.sx < -12 ? 'left side' : '',
  ].filter(Boolean);
  const said = words.join(', ') || 'Plain';
  return (
    <div className="blr-pad" role="group" aria-label="Spin">
      <p>{said[0]!.toUpperCase() + said.slice(1)}</p>
      <div
        className="blr-pad__ball"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          set(e);
        }}
        onPointerMove={(e) => e.buttons && set(e)}
      >
        <SpinBall sx={hold.sx} sy={hold.sy} />
      </div>
      <div className="blr-pad__keys">
        <button type="button" onClick={() => change({ sx: 0, sy: 0 })}>
          Middle
        </button>
        <button type="button" onClick={close}>
          Done
        </button>
      </div>
    </div>
  );
}

/** The cue in its rack: pull it back for power, let go to shoot, put it back to think again. */
function Pull({
  can,
  power,
  change,
  shoot,
}: {
  can: boolean;
  power: number;
  change: (part: Partial<Hold>) => void;
  shoot: (power: number) => void;
}) {
  const from = useRef<{ x: number; y: number; id: number; power: number } | null>(null);
  const read = (e: ReactPointerEvent<HTMLDivElement>) => {
    const f = from.current!;
    const r = e.currentTarget.getBoundingClientRect();
    const tall = r.height > r.width;
    const d = tall ? e.clientY - f.y : e.clientX - f.x;
    // The room left past where the finger went down, so full power is always in reach.
    const room = Math.min(
      (tall ? r.bottom - f.y : r.right - f.x) - 6,
      (tall ? r.height : r.width) * 0.8,
    );
    f.power = Math.round(Math.min(1, Math.max(0, (d - 10) / Math.max(60, room - 10))) * POWER_MAX);
    return f.power;
  };
  const end = (e: ReactPointerEvent<HTMLDivElement>, go: boolean) => {
    const f = from.current;
    if (!f || f.id !== e.pointerId) return;
    from.current = null;
    if (go && f.power > 0) shoot(f.power);
    else change({ power: 0 });
  };
  const share = power / POWER_MAX;
  return (
    <div
      className="blr-pull"
      role="slider"
      tabIndex={can ? 0 : -1}
      aria-label="Power"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(share * 100)}
      aria-valuetext={`${Math.round(share * 100)}%. Up and down change it, space shoots.`}
      aria-disabled={!can}
      data-held={power > 0 || undefined}
      style={{ '--p': share } as object}
      onPointerDown={(e) => {
        unlockChime();
        if (!can || from.current) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        from.current = { x: e.clientX, y: e.clientY, id: e.pointerId, power: 0 };
      }}
      onPointerMove={(e) => from.current?.id === e.pointerId && change({ power: read(e) })}
      onPointerUp={(e) => end(e, true)}
      onPointerCancel={(e) => end(e, false)}
    >
      <span className="blr-pull__marks" aria-hidden="true" />
      <span className="blr-pull__cue" aria-hidden="true" />
      <span className="blr-pull__word" aria-hidden="true">
        {power > 0 ? `${Math.round(share * 100)}%` : 'Pull and let go'}
      </span>
    </div>
  );
}

function Watched({
  live,
  players,
  now,
  tv,
}: {
  live: BilliardsView;
  players: ScreenPlayer[];
  now: () => number;
  tv?: boolean;
}) {
  const look = useTheme();
  const [stage, setStage] = useState<Stage | null>(null);
  const { shown: v, settled } = useShots(live, stage);
  const seconds = useShotClock(v, now);
  return (
    <div className={`blr ${tv ? 'blr-tv' : 'blr-phone blr-watch'}`} data-look={look}>
      <div className="blr-lay">
        <header className="blr-head">
          <Sides v={v} players={players} tv={tv} />
          <div className="blr-status">
            <Order v={v} />
            <p role="status">{statusOf(v, players, null, !settled)}</p>
            {seconds !== null && settled && (
              <span className="blr-clock" data-low={seconds <= 5 || undefined}>
                {seconds}s
              </span>
            )}
          </div>
        </header>
        <Board look={look} label="The table" onStage={setStage}>
          {settled && <Call v={v} />}
        </Board>
      </div>
      <RackMoment v={v} players={players} tv={tv} />
    </div>
  );
}

export const TvScreen: GameUi['TvScreen'] = ({ tableView, players, now }) => (
  <Watched live={tableView as BilliardsView} players={players as ScreenPlayer[]} now={now} tv />
);

export const WatchScreen: NonNullable<GameUi['WatchScreen']> = ({ tableView, players, now }) => (
  <Watched live={tableView as BilliardsView} players={players as ScreenPlayer[]} now={now} />
);
