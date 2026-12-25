'use client';

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  prefersReducedMotion,
  Token,
  useMoment,
  useTheme,
  VerdictMoment,
  type GameUi,
  type ScreenPlayer,
} from '@jackdaw/ui';
import {
  fmtTime,
  SPRINT_LINES,
  type PublicBoard,
  type TetraAction,
  type TetraPlayerView,
  type TetraTableView,
} from '../rules';
import { preview, W } from '../sim';
import { chime, unlockChime } from './chime';
import { HandlingSheet } from './handling-sheet';
import { loadHandling, saveHandling, SLIDES, type Handling } from './handling';
import { fitCanvas, loadGlass, paintWell } from './paint';
import { Countdown, feedLine, Pips, roundVerdict, Statline } from './parts';
import { Runner, type Input } from './runner';
import { isHigh, Lancet, litRows, Shape, Well } from './well';
import './tetra.css';

const KEYS: Record<string, Input> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowDown: 'soft',
  ' ': 'hard',
  ArrowUp: 'cw',
  x: 'cw',
  X: 'cw',
  z: 'ccw',
  Z: 'ccw',
  Control: 'ccw',
  a: 'half',
  A: 'half',
  c: 'hold',
  C: 'hold',
  Shift: 'hold',
};

const PAD: { input: Input; label: string; glyph?: string; word?: string }[] = [
  { input: 'left', label: 'Left', glyph: 'M15 4l-8 8 8 8' },
  { input: 'right', label: 'Right', glyph: 'M9 4l8 8-8 8' },
  { input: 'ccw', label: 'Turn left', glyph: 'M8 6H4V2M4.5 6A8 8 0 1 1 4 13' },
  { input: 'cw', label: 'Turn right', glyph: 'M16 6h4V2M19.5 6A8 8 0 1 0 20 13' },
  { input: 'hold', label: 'Hold', word: 'Hold' },
  { input: 'soft', label: 'Soft drop', glyph: 'M4 9l8 8 8-8' },
  { input: 'hard', label: 'Drop', glyph: 'M4 5l8 7 8-7M4 12l8 7 8-7', word: 'Drop' },
];

/** Ticks alone are only for coming back after a refresh; a TV or a rival needs them sooner. */
const gapFor = (players: number, displays: number) =>
  players === 1 && displays === 0 ? 12_000 : Math.min(1500, Math.max(900, 260 * players));

/** How long a topped-out player looks at their own well before watching the others. */
const LINGER_MS = 1800;

/**
 * Tetra on a phone: your window in the middle, what you hold and everyone else's windows on the
 * left, the next five and your numbers on the right. Play on the glass itself (drag to slide,
 * pull down, flick down to drop, flick up to hold, tap a side to turn), with the pad under it,
 * or on a keyboard. Once you're out, the screen shows everyone still playing.
 */
export const PlayerScreen: GameUi['PlayerScreen'] = ({ view, sendAction, now, ...props }) => {
  const v = view as TetraPlayerView;
  const look = useTheme();
  const players = props.players as ScreenPlayer[];
  const displays = props.displays ?? 0;
  const name = (id: string) => players.find((p) => p.id === id)?.name ?? 'Someone';

  // One runner for the life of the screen, always holding the latest props.
  const [runner] = useState(() => new Runner());
  const live = useRef(now);
  useLayoutEffect(() => {
    live.current = now;
    runner.connect(
      (a: TetraAction) => sendAction(a),
      () => gapFor(v.boards.length, displays),
    );
    runner.sync(v);
  }, [runner, v, now, sendAction, displays]);

  const [handling, setHandling] = useState<Handling>(loadHandling);
  const [sheet, setSheet] = useState(false);
  const frame = useRef<HTMLDivElement>(null);
  useEffect(() => {
    saveHandling(handling);
    runner.handle(SLIDES[handling.slide], (e) => {
      const clear = typeof e === 'object' ? e : null;
      if (e === 'land' || clear) {
        // The window takes the weight.
        if (!prefersReducedMotion())
          frame.current?.animate(
            [{ transform: `translateY(${clear && clear.lines >= 4 ? 6 : 2}px)` }, {}],
            { duration: clear && clear.lines >= 4 ? 220 : 90, easing: 'ease-out' },
          );
        navigator.vibrate?.(clear ? 12 + clear.lines * 14 : 6);
      } else if (e === 'rubble' || e === 'out') navigator.vibrate?.(e === 'out' ? 180 : 40);
      if (!handling.sound) return;
      if (clear) chime.clear(clear.lines, clear.combo);
      else if (typeof e === 'string') chime[e]();
    });
  }, [runner, handling]);

  const canvas = useRef<HTMLCanvasElement>(null);
  const [, setHud] = useState(0);

  // The frame loop: step the well, paint it, and refresh the numbers when something changed.
  useEffect(() => {
    const off = loadGlass(() => {});
    let raf = 0;
    let last = performance.now();
    let seen = -1;
    let clock = 0;
    const tick = (t: number) => {
      const dt = Math.min(100, t - last);
      last = t;
      runner.step(live.current(), dt, t);
      const c = canvas.current;
      if (c)
        paintWell(c, runner.stack.well, fitCanvas(c), {
          piece: runner.piece,
          ghost: runner.ghost(),
          live: true,
          dim: runner.stack.topped,
          lit: litRows(runner.stack.lines),
          fx: runner.fx,
          now: t,
          still: prefersReducedMotion(),
        });
      if (runner.version !== seen || t - clock > 100) {
        seen = runner.version;
        clock = t;
        setHud((n) => n + 1);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      off();
    };
  }, [runner]);

  // Keyboard, for laptops (ignored while typing in table talk or with a sheet open).
  useEffect(() => {
    if (sheet) return;
    const typing = (e: KeyboardEvent) =>
      e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
    const down = (e: KeyboardEvent) => {
      const input = KEYS[e.key];
      if (!input || typing(e) || e.metaKey || e.altKey) return;
      e.preventDefault();
      unlockChime();
      if (!e.repeat) runner.press(input, performance.now());
    };
    const up = (e: KeyboardEvent) => {
      const input = KEYS[e.key];
      if (input) runner.release(input);
    };
    const blur = () => runner.releaseAll();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      runner.releaseAll();
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, [runner, sheet]);

  const swipe = useSwipe(runner, canvas);

  const t = now();
  const mine = v.boards.find((b) => b.id === v.me);
  const others = v.boards.filter((b) => b.id !== v.me);
  const out = Boolean(mine?.done && v.phase === 'play');
  const [lingered, setLingered] = useState(0);
  useEffect(() => {
    if (!out) return;
    const id = setTimeout(() => setLingered(v.round), LINGER_MS);
    return () => clearTimeout(id);
  }, [out, v.round]);
  const watching = !mine || (out && lingered === v.round && others.some((b) => !b.done));
  const next = v.seed !== null ? preview(runner.stack, v.seed, 5) : [];

  const [ended, dismiss] = useMoment(v.rounds.length);
  const lastRound = v.rounds[v.rounds.length - 1];
  const verdict = ended && lastRound ? roundVerdict(v, lastRound, v.me, name) : null;

  const [shout, setShout] = useState(runner.shout);
  if (runner.shout && runner.shout.id !== shout?.id) setShout(runner.shout);
  useEffect(() => {
    if (!shout) return;
    const id = setTimeout(() => setShout(null), 1100);
    return () => clearTimeout(id);
  }, [shout]);

  const myKo = [...v.feed].reverse().find((f) => f.kind === 'ko' && f.by === v.me);
  const [ko, dismissKo] = useMoment(myKo?.seq ?? 0);
  useEffect(() => {
    if (!ko) return;
    const id = setTimeout(dismissKo, 1800);
    return () => clearTimeout(id);
  }, [ko, dismissKo]);

  const pad = (input: Input) => ({
    onPointerDown: (e: ReactPointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      unlockChime();
      e.currentTarget.setPointerCapture(e.pointerId);
      runner.press(input, performance.now());
    },
    onPointerUp: () => runner.release(input),
    onPointerCancel: () => runner.release(input),
    onLostPointerCapture: () => runner.release(input),
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });

  const rivals = { '--n': others.length, ...gridVars(others.length) } as CSSProperties;

  return (
    <div className="ttr ttr-phone" data-look={look} data-alone={others.length === 0 || undefined}>
      {watching ? (
        <Watch v={v} mine={mine} boards={others} players={players} />
      ) : (
        <div className="ttr-stage">
          <div className="ttr-hold">
            <span className="ttr-label">Hold</span>
            <span className="ttr-niche">
              <Shape kind={runner.stack.hold} faded={runner.holdUsed} />
            </span>
          </div>

          {others.length > 0 && (
            <ul
              className="ttr-rivals"
              data-many={others.length > 3 || undefined}
              style={rivals}
              aria-label="Everyone else"
            >
              {others.map((b) => (
                <Rival key={b.id} b={b} v={v} player={players.find((p) => p.id === b.id)} />
              ))}
            </ul>
          )}

          <div className="ttr-mine" ref={frame} {...swipe}>
            <Lancet owing={runner.owing()} high={!out && isHigh(runner.stack.well)}>
              <canvas ref={canvas} className="ttr-well" role="img" aria-label="Your well" />
              <Countdown v={v} now={t} />
              {shout && (
                <div
                  key={shout.id}
                  className={`ttr-shout${shout.big ? ' ttr-shout--big' : ''}`}
                  aria-live="polite"
                >
                  <b>{shout.text}</b>
                  {shout.sub && <span>{shout.sub}</span>}
                </div>
              )}
              {ko && myKo && (
                <div className="ttr-ko" aria-live="polite">
                  Knocked out {name(myKo.who)}
                </div>
              )}
              {out && mine && (
                <div className="ttr-veil">
                  {mine.topped
                    ? 'Topped out'
                    : v.mode === 'sprint' && mine.finishMs !== null
                      ? fmtTime(mine.finishMs)
                      : 'Time'}
                </div>
              )}
            </Lancet>
          </div>

          <div className="ttr-next">
            <span className="ttr-label">Next</span>
            <span className="ttr-niche">
              {next.map((k, i) => (
                <Shape key={runner.stack.next + i} kind={k} />
              ))}
            </span>
          </div>

          <div className="ttr-numbers">
            {mine && <Statline v={v} b={{ ...mine, ...counters(runner) }} now={t} />}
            {mine && v.mode === 'versus' && <Pips won={v.wins[v.me] ?? 0} of={v.firstTo} />}
          </div>

          <button type="button" className="ttr-tune" onClick={() => setSheet(true)}>
            Controls
          </button>

          <div className="ttr-extra">
            {v.feed.length > 0 && others.length > 0 && (
              <ol className="ttr-feed" aria-label="What just happened">
                {v.feed.slice(-4).map((f) => (
                  <li key={f.seq} data-kind={f.kind}>
                    {feedLine(f, name)}
                  </li>
                ))}
              </ol>
            )}
            <dl className="ttr-keys">
              {(
                [
                  ['← →', 'Slide'],
                  ['↑ or X', 'Turn right'],
                  ['Z', 'Turn left'],
                  ['A', 'Half turn'],
                  ['↓', 'Pull down'],
                  ['Space', 'Drop'],
                  ['C', 'Hold'],
                ] as const
              ).map(([k, what]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{what}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      )}

      {!watching && (
        <div className="ttr-pad" role="group" aria-label="Controls">
          {PAD.map((b) => (
            <button
              key={b.input}
              type="button"
              className={`ttr-key ttr-key--${b.input}`}
              aria-label={b.label}
              {...pad(b.input)}
            >
              {b.glyph && (
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d={b.glyph} />
                </svg>
              )}
              {b.word && <span>{b.word}</span>}
            </button>
          ))}
        </div>
      )}

      <HandlingSheet
        open={sheet}
        onClose={() => setSheet(false)}
        value={handling}
        onChange={setHandling}
      />

      {verdict && (
        <VerdictMoment
          key={`round-${lastRound!.round}`}
          outcome={verdict.outcome}
          title={verdict.title}
          detail={verdict.detail}
          onDone={dismiss}
        />
      )}
    </div>
  );
};

/** This phone's own counters: ahead of what the server has heard. */
const counters = (r: Runner) => ({
  lines: r.stack.lines,
  score: r.stack.score,
  sent: r.stack.sent,
});

/** Columns and rows for a block of small windows, for the tall screens. */
function gridVars(n: number) {
  const c = n <= 1 ? 1 : n <= 4 ? 2 : 3;
  return { '--c': c, '--r': Math.max(1, Math.ceil(n / c)) };
}

/** A swipe faster than this (px a ms) as the finger lifts is a flick. */
const FLICK = 0.55;

/**
 * Playing on the glass: dragging sideways carries the piece a column for every cell, pulling down
 * brings it down with the finger, a flick down drops it, a flick up holds it, and a tap turns it
 * towards that side. Once the piece lands, the rest of the drag does nothing to the next one.
 */
function useSwipe(runner: Runner, canvas: React.RefObject<HTMLCanvasElement | null>) {
  const g = useRef<{
    id: number;
    x: number;
    y: number;
    fromY: number;
    at: number;
    pieces: number;
    axis: 'x' | 'y' | null;
    trail: { y: number; t: number }[];
  } | null>(null);

  const end = (e: ReactPointerEvent) => {
    const s = g.current;
    if (!s || s.id !== e.pointerId) return;
    g.current = null;
    if (s.pieces !== runner.stack.pieces) return;
    if (!s.axis && e.timeStamp - s.at < 350) {
      const box = canvas.current?.getBoundingClientRect();
      if (box) runner.tap(e.clientX < box.left + box.width / 2 ? 'ccw' : 'cw');
      return;
    }
    if (s.axis !== 'y') return;
    const from = s.trail.find((p) => e.timeStamp - p.t < 90) ?? s.trail[s.trail.length - 1]!;
    const speed = (e.clientY - from.y) / Math.max(8, e.timeStamp - from.t);
    const total = e.clientY - s.fromY;
    if (speed > FLICK && total > 30) runner.tap('hard');
    else if (speed < -FLICK && total < -30) runner.tap('hold');
  };

  return {
    onPointerDown: (e: ReactPointerEvent<HTMLElement>) => {
      unlockChime();
      if (g.current || (e.pointerType === 'mouse' && e.button !== 0)) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      g.current = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        fromY: e.clientY,
        at: e.timeStamp,
        pieces: runner.stack.pieces,
        axis: null,
        trail: [{ y: e.clientY, t: e.timeStamp }],
      };
    },
    onPointerMove: (e: ReactPointerEvent) => {
      const s = g.current;
      if (!s || s.id !== e.pointerId) return;
      s.trail = [...s.trail.slice(-7), { y: e.clientY, t: e.timeStamp }];
      if (s.pieces !== runner.stack.pieces) return;
      const cell = (canvas.current?.clientWidth ?? 240) / W;
      const dx = e.clientX - s.x;
      const dy = e.clientY - s.y;
      if (!s.axis) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < Math.max(9, cell * 0.45)) return;
        s.axis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
      } else if (s.axis === 'x' ? Math.abs(dy) > cell * 2.2 : Math.abs(dx) > cell * 1.6) {
        s.axis = s.axis === 'x' ? 'y' : 'x';
        s.x = e.clientX;
        s.y = e.clientY;
        return;
      }
      if (s.axis === 'x') {
        // The first column comes at half a cell, so the piece answers at once.
        const steps = Math.trunc(dx / cell + Math.sign(dx) * 0.4);
        for (let i = 0; i < Math.abs(steps); i++) runner.tap(dx > 0 ? 'right' : 'left');
        if (steps) {
          s.x += steps * cell;
          s.y = e.clientY;
        }
      } else if (dy > 0) {
        const steps = Math.trunc(dy / cell);
        for (let i = 0; i < steps; i++) runner.nudge();
        if (steps) {
          s.y += steps * cell;
          s.x = e.clientX;
        }
      }
    },
    onPointerUp: end,
    onPointerCancel: () => {
      g.current = null;
    },
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  };
}

/** What a small window says under it. */
function standing(v: TetraTableView, b: PublicBoard): string {
  if (v.mode === 'sprint')
    return b.finishMs !== null ? fmtTime(b.finishMs) : `${b.lines}/${SPRINT_LINES}`;
  return b.score.toLocaleString('en-GB');
}

function Rival({
  b,
  v,
  player,
}: {
  b: PublicBoard;
  v: TetraPlayerView;
  player: ScreenPlayer | undefined;
}) {
  const name = player?.name ?? 'Someone';
  return (
    <li className="ttr-rival" data-out={b.done || undefined}>
      <Lancet owing={b.owing} high={!b.done && isHigh(b.well)}>
        <Well well={b.well} lines={b.lines} dim={b.topped} label={`${name}'s well`} />
      </Lancet>
      <div className="ttr-rival__who">
        {player && <Token avatar={player.avatar} size={22} title={name} />}
        <span className="ttr-rival__name">{name}</span>
        {v.mode === 'versus' ? (
          <Pips won={v.wins[b.id] ?? 0} of={v.firstTo} />
        ) : (
          <span className="ttr-rival__stat">{standing(v, b)}</span>
        )}
      </div>
    </li>
  );
}

/** Out of the round, or not in it: everyone still playing, as big as they fit. */
function Watch({
  v,
  mine,
  boards,
  players,
}: {
  v: TetraPlayerView;
  mine: PublicBoard | undefined;
  boards: PublicBoard[];
  players: ScreenPlayer[];
}) {
  const left = boards.filter((b) => !b.done);
  const show = left.length > 0 ? left : boards;
  return (
    <div className="ttr-watch">
      <p className="ttr-watch__line">
        {!mine ? 'Watching' : mine.topped ? 'You topped out. Still going:' : 'Done. Still going:'}
      </p>
      <ul
        className="ttr-watch__grid"
        style={{ '--n': show.length, ...gridVars(show.length) } as CSSProperties}
      >
        {show.map((b) => (
          <Rival key={b.id} b={b} v={v} player={players.find((p) => p.id === b.id)} />
        ))}
      </ul>
    </div>
  );
}
