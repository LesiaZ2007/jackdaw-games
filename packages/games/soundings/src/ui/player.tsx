'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from 'react';
import { clockMs, useMoment, type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import { finished, plural, pointsOf, ranking, tookOf } from '@jackdaw/race';
import { LastCall, Lanes, LaterVerdict, place, useTick } from '@jackdaw/race/ui';
import { around } from '../field';
import {
  HULLS,
  MAX_OPEN,
  type ChartView,
  type SoundingsAction,
  type SoundingsPlayerView,
} from '../rules';
import { Chart, Flag, Mine, Ship } from './chart';
import { Sea, type Wash } from './sea';
import './soundings.css';

function savedMarks(key: string): ReadonlySet<number> {
  try {
    return new Set(JSON.parse(sessionStorage.getItem(key) ?? '[]') as number[]);
  } catch {
    return new Set();
  }
}

/** Flags stay on this phone only and persist across refreshes via sessionStorage. */
function useMarks(key: string): [ReadonlySet<number>, (cells: number[], on: boolean) => void] {
  const [held, setHeld] = useState(() => ({ key, marks: savedMarks(key) }));
  if (held.key !== key) setHeld({ key, marks: savedMarks(key) });
  const set = useCallback(
    (cells: number[], on: boolean) =>
      setHeld((h) => {
        const marks = new Set(h.key === key ? h.marks : []);
        for (const c of cells) {
          if (on) marks.add(c);
          else marks.delete(c);
        }
        try {
          sessionStorage.setItem(key, JSON.stringify([...marks]));
        } catch {
          // ignore storage errors in private browsing
        }
        return { key, marks };
      }),
    [key],
  );
  return [held.marks, set];
}

const ticks = () => performance.now();

/** When each newly opened square goes under: outward from the tap, then any mines, one by one. */
function washed(
  was: ChartView,
  chart: ChartView,
  tapped: number,
  seat: (i: number) => number,
): Wash {
  const far = (a: number, b: number) =>
    Math.hypot(
      (a % chart.cols) - (b % chart.cols),
      Math.floor(a / chart.cols) - Math.floor(b / chart.cols),
    );
  const fresh = chart.cells.flatMap((n, i) => (n !== null && was.cells[i] === null ? [i] : []));
  const from = fresh.includes(tapped) ? tapped : (fresh[0] ?? tapped);
  const sink: Record<number, number> = {};
  const blasts: Wash['blasts'] = [];
  const hit = chart.hits.find((i) => !was.hits.includes(i));
  for (const i of fresh) if (chart.cells[i]! >= 0) sink[seat(i)] = Math.min(760, far(i, from) * 52);
  if (hit !== undefined) {
    sink[seat(hit)] = 0;
    blasts.push({ cell: seat(hit), at: 0, big: true });
  }
  // A lost board gives up the rest of its mines in a chain, nearest first.
  if (chart.won === false) {
    const rest = fresh.filter((i) => chart.cells[i] === -1 && i !== hit);
    rest.sort((a, b) => far(a, hit ?? from) - far(b, hit ?? from));
    rest.forEach((i, k) => {
      const at = 520 + k * Math.min(90, 1100 / rest.length);
      sink[seat(i)] = at;
      blasts.push({ cell: seat(i), at, big: false });
    });
  }
  return { sink, blasts };
}

/** True when turning the board sideways fits larger squares. */
function useWide(cols: number, rows: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [wide, setWide] = useState(false);
  useEffect(() => {
    if (!ref.current) return;
    const seen = new ResizeObserver(([e]) => {
      const { width, height } = e!.contentRect;
      setWide(Math.min(width / rows, height / cols) > Math.min(width / cols, height / rows));
    });
    seen.observe(ref.current);
    return () => seen.disconnect();
  }, [cols, rows]);
  return [ref, wide] as const;
}

export const PlayerScreen: GameUi['PlayerScreen'] = ({
  view,
  sendAction,
  now,
  reactions,
  ...props
}) => {
  const v = view as SoundingsPlayerView;
  const players = props.players as ScreenPlayer[];
  const solo = v.run.players.length === 1;
  const doneAll = finished(v.run, v.me);
  useTick();

  const [freshBoard, dismiss] = useMoment(v.board);
  const closing = freshBoard !== null && freshBoard > 0;
  const chart = (closing || doneAll) && v.last ? v.last : v.chart!;
  const over = chart.won !== undefined;
  const board = over ? v.board - 1 : v.board;
  const live = !over;
  const won = Boolean(chart.won);
  const lost = over && !won;
  const took = (n: number) => {
    const all = v.run.done[v.me]!;
    return all[n]!.at - (n ? all[n - 1]!.at : v.run.startedAt);
  };

  const [marks, mark] = useMarks(`soundings:${v.run.startedAt}:${v.me}:${board}`);
  const [flagging, setFlagging] = useState(false);
  const [box, wide] = useWide(chart.cols, chart.rows);
  const ns = around(chart);

  const queue = useRef<{ board: number; cells: number[] }>({ board: 0, cells: [] });
  const busy = useRef(false);
  const latest = useRef(v);
  useEffect(() => {
    latest.current = v;
  });
  // What to wash away: worked out as the squares change, so their numbers surface in step with it.
  const seat = (i: number) =>
    wide ? (i % chart.cols) * chart.rows + Math.floor(i / chart.cols) : i;
  const [tapped, setTapped] = useState(chart.start);
  const [planted, setPlanted] = useState<ReadonlySet<number>>(new Set());
  const shape = `${board}:${chart.cells.join()}:${chart.hits.length}`;
  const [shown, setShown] = useState<{
    shape: string;
    board: number;
    chart: ChartView;
    wash: Wash;
  }>({ shape, board, chart, wash: { sink: {}, blasts: [] } });
  if (shown.shape !== shape) {
    const wash =
      shown.board === board ? washed(shown.chart, chart, tapped, seat) : { sink: {}, blasts: [] };
    setShown({ shape, board, chart, wash });
    if (shown.board !== board) setPlanted(new Set());
  }
  const { wash } = shown;
  useEffect(() => {
    if (wash.blasts.length) navigator.vibrate?.([70, 40, 130]);
  }, [wash]);

  const [waiting, setWaiting] = useState<number[]>([]);
  const flush = async () => {
    if (busy.current) return;
    busy.current = true;
    const hits = v.chart?.hits.length ?? 0;
    try {
      for (;;) {
        const { chart: c, board: at } = latest.current;
        const q = queue.current;
        const cells =
          c && q.board === at && c.hits.length === hits
            ? q.cells.filter((i) => c.cells[i] === null)
            : [];
        queue.current = { board: q.board, cells: cells.slice(MAX_OPEN) };
        if (!cells.length) break;
        const sent = await sendAction({
          type: 'open',
          board: q.board,
          cells: cells.slice(0, MAX_OPEN),
        } satisfies SoundingsAction);
        await new Promise((r) => setTimeout(r, 0));
        if (!sent) break;
      }
    } finally {
      queue.current = { board: 0, cells: [] };
      busy.current = false;
      setWaiting([]);
    }
  };
  const open = (cells: number[]) => {
    const fresh = cells.filter(
      (c) => chart.cells[c] === null && !marks.has(c) && !waiting.includes(c),
    );
    if (!live || !fresh.length) return;
    setTapped(cells[0]!);
    const q = queue.current;
    queue.current = { board, cells: [...(q.board === board ? q.cells : []), ...fresh] };
    setWaiting((w) => [...w, ...fresh]);
    void flush();
  };
  const flip = (cell: number) => {
    if (!live || chart.cells[cell] !== null) return;
    const up = marks.has(cell);
    mark([cell], !up);
    setPlanted((p) => new Set(up ? [...p].filter((i) => i !== cell) : [...p, cell]));
    // Anything still washing away carries on being gone.
    setShown((s) => ({
      ...s,
      wash: { sink: {}, blasts: [], puffs: [{ cell: seat(cell), out: up }] },
    }));
    navigator.vibrate?.(up ? 8 : [0, 90, 22]);
  };
  const tap = (cell: number) => {
    const n = chart.cells[cell]!;
    if (n === null) {
      if (flagging || marks.has(cell)) flip(cell);
      else open([cell]);
    } else if (n > 0) {
      const known = ns[cell]!.filter((i) => chart.cells[i] === -1 || marks.has(i)).length;
      if (known === n) {
        open(ns[cell]!);
        setTapped(cell);
      }
    }
  };

  const press = useRef<{ x: number; y: number; timer: ReturnType<typeof setTimeout> } | null>(null);
  const held = useRef(0);
  const lift = () => {
    if (press.current) clearTimeout(press.current.timer);
    press.current = null;
  };
  useEffect(() => lift, [board]);
  const hold = (cell: number) => {
    lift();
    if (ticks() - held.current < 500) return;
    held.current = ticks();
    flip(cell);
  };

  const [cursor, setCursor] = useState(chart.start);
  const [cursorBoard, setCursorBoard] = useState(board);
  if (cursorBoard !== board) {
    setCursorBoard(board);
    setCursor(chart.start);
  }
  const grid = useRef<HTMLDivElement>(null);
  const keys = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[
      e.key
    ];
    if (e.key.toLowerCase() === 'm' || e.key.toLowerCase() === 'f') return flip(cursor);
    if (!step) return;
    e.preventDefault();
    const [dx, dy] = (wide ? [step[1], step[0]] : step) as [number, number];
    const x = Math.min(chart.cols - 1, Math.max(0, (cursor % chart.cols) + dx));
    const y = Math.min(chart.rows - 1, Math.max(0, Math.floor(cursor / chart.cols) + dy));
    const to = y * chart.cols + x;
    setCursor(to);
    grid.current?.querySelector<HTMLElement>(`[data-cell="${to}"]`)?.focus();
  };

  const left = chart.mines - chart.hits.length - marks.size;
  const lives = Math.max(0, HULLS - chart.hits.length);
  const showHint = live && chart.moves < 3;

  const land: boolean[] = [];
  chart.cells.forEach((n, i) => {
    land[seat(i)] = n === null || (won && n === -1 && !chart.hits.includes(i));
  });
  const cells = chart.cells.map((n, i) => {
    const flagged = marks.has(i);
    const covered = n === null;
    const hit = chart.hits.includes(i);
    const wrongFlag = lost && flagged && n !== -1;
    const winFlag = won && n === -1 && !hit;
    const x = i % chart.cols;
    const y = Math.floor(i / chart.cols);
    const stateClass = hit
      ? ' is-hit'
      : wrongFlag
        ? ' is-open is-wrong'
        : covered || winFlag
          ? ' is-land'
          : ' is-open';
    const desc = hit
      ? 'mine hit'
      : wrongFlag
        ? 'wrong flag'
        : winFlag
          ? 'flagged mine'
          : covered
            ? flagged
              ? 'flagged'
              : 'covered'
            : n === -1
              ? 'mine'
              : n === 0
                ? 'empty'
                : String(n);
    return (
      <button
        key={i}
        type="button"
        data-cell={i}
        tabIndex={i === cursor ? 0 : -1}
        className={`snd-cell${stateClass}${waiting.includes(i) && covered ? ' is-waiting' : ''}${wash.sink[seat(i)] !== undefined ? ' is-fresh' : ''}`}
        style={
          {
            gridArea: wide ? `${x + 1} / ${y + 1}` : `${y + 1} / ${x + 1}`,
            '--at': `${winFlag ? 200 + (i % 7) * 70 : (wash.sink[seat(i)] ?? 0)}ms`,
          } as CSSProperties
        }
        aria-label={`Row ${(wide ? x : y) + 1}, column ${(wide ? y : x) + 1}: ${desc}`}
        onClick={(e) => {
          setCursor(i);
          if (e.detail === 0 || ticks() - held.current > 700) tap(i);
        }}
        onPointerDown={(e) => {
          lift();
          if (e.button !== 0 || n !== null) return;
          press.current = {
            x: e.clientX,
            y: e.clientY,
            timer: setTimeout(() => hold(i), 380),
          };
        }}
        onPointerMove={(e) => {
          const p = press.current;
          if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 10) lift();
        }}
        onPointerUp={lift}
        onPointerCancel={lift}
        onContextMenu={(e) => {
          e.preventDefault();
          hold(i);
        }}
      >
        {hit ? (
          <Mine />
        ) : wrongFlag ? (
          <Flag wrong />
        ) : winFlag || (covered && flagged) ? (
          <Flag planted={winFlag ? !flagged : planted.has(i)} />
        ) : n === -1 ? (
          <Mine />
        ) : n && n > 0 ? (
          <span className={`snd-num is-${n}`}>{n}</span>
        ) : null}
      </button>
    );
  });

  return (
    <div className="snd snd--phone">
      <div className={`snd-main${solo ? ' is-solo' : ''}`}>
        <header className="snd-head">
          {!doneAll && (
            <span className="snd-lives" role="img" aria-label={`Lives: ${lives} of ${HULLS}`}>
              <span className="snd-lives__label">Lives</span>
              <span className="snd-hulls">
                {Array.from({ length: HULLS }, (_, i) => (
                  <Ship key={i} sunk={i >= lives} />
                ))}
              </span>
            </span>
          )}
          <span className="snd-left" aria-label={`${left} mines left`}>
            <Flag />
            <b>{left}</b>
          </span>
          {doneAll && !solo ? (
            <span className="snd-round">{place(ranking(v.run).indexOf(v.me))} place</span>
          ) : v.run.count > 1 ? (
            <span className="snd-round">
              Board {board + 1} of {v.run.count}
            </span>
          ) : null}
          <LastCall run={v.run} me={v.me} now={now} />
          <time>
            {clockMs(doneAll ? tookOf(v.run, v.me) : over ? took(board) : now() - v.since)}
          </time>
        </header>

        {showHint && <p className="snd-hint">A number says how many mines touch that square.</p>}

        {won && (
          <div className="snd-sail-lane" aria-hidden="true">
            <img className="snd-sail-ship" src="/games/soundings/ship.webp" alt="" />
          </div>
        )}

        <div className="snd-sheet" ref={box}>
          <img
            className="snd-ornament snd-ornament--compass"
            src="/games/soundings/compass.webp"
            alt=""
            aria-hidden="true"
          />
          <div
            className="snd-frame"
            key={board}
            ref={grid}
            onKeyDown={keys}
            style={
              {
                '--w': wide ? chart.rows : chart.cols,
                '--h': wide ? chart.cols : chart.rows,
              } as CSSProperties
            }
          >
            <Chart
              cols={chart.cols}
              rows={chart.rows}
              turned={wide}
              label="Minesweeper board"
              sea={
                <Sea
                  cols={wide ? chart.rows : chart.cols}
                  rows={wide ? chart.cols : chart.rows}
                  land={land}
                  scars={chart.hits.map(seat)}
                  wash={wash}
                />
              }
            >
              <div className="snd-grid">{cells}</div>
            </Chart>
          </div>
          <img
            className="snd-ornament snd-ornament--serpent"
            src="/games/soundings/serpent.webp"
            alt=""
            aria-hidden="true"
          />
        </div>

        {(live || closing) && (
          <div
            className={`snd-tools${live ? '' : ' is-over'}`}
            role="group"
            aria-label="What a tap does"
          >
            <button type="button" aria-pressed={!flagging} onClick={() => setFlagging(false)}>
              Open
            </button>
            <button type="button" aria-pressed={flagging} onClick={() => setFlagging(true)}>
              <Flag />
              Flag
              <b>{left}</b>
            </button>
          </div>
        )}

        {!solo && (
          <aside className="snd-side">
            <Lanes
              run={v.run}
              players={players}
              me={v.me}
              now={now}
              reactions={reactions}
              extra={(id) => {
                const p =
                  closing && id === v.me && v.last
                    ? { hits: v.last.hits.length, open: v.last.won ? 1 : 0, of: 1 }
                    : v.progress[id]!;
                if (!p.open) return <span className="snd-pct">Lost</span>;
                return (
                  <span className="snd-pct">
                    {p.hits > 0 && (
                      <span aria-label={`${plural(p.hits, 'mine')} hit`}>
                        <Mine />
                        {p.hits}
                      </span>
                    )}
                    {Math.floor((p.open / p.of) * 100)}%
                  </span>
                );
              }}
            />
          </aside>
        )}
      </div>

      {/* The last board of the game goes straight on to the results, which have their own banner. */}
      {closing && v.last && !v.run.over && (
        <LaterVerdict
          key={freshBoard}
          outcome={v.last.won ? 'win' : 'loss'}
          title={v.last.won ? 'Board cleared' : 'Hit 3 mines'}
          detail={
            v.last.won
              ? `${v.last.hits.length === 0 ? 'Clean run' : v.last.hits.length === 1 ? '1 mine hit' : `${v.last.hits.length} mines hit`}. ${pointsOf(v.run, v.me)} points so far.`
              : 'All mines are now shown.'
          }
          after={v.last.won ? 1500 : 2100}
          ms={2600}
          onDone={dismiss}
        />
      )}
    </div>
  );
};
