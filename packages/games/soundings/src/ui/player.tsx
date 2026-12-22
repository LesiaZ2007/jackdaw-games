'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from 'react';
import { clockMs, useMoment, type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import { finished, pointsOf, ranking, tookOf } from '@jackdaw/race';
import { LastCall, Lanes, LaterVerdict, place, useTick } from '@jackdaw/race/ui';
import { around } from '../field';
import { HULLS, MAX_OPEN, type SoundingsAction, type SoundingsPlayerView } from '../rules';
import { Chart, Danger, Mine, Ship } from './chart';
import './soundings.css';

function savedMarks(key: string): ReadonlySet<number> {
  try {
    return new Set(JSON.parse(sessionStorage.getItem(key) ?? '[]') as number[]);
  } catch {
    // Private windows may refuse storage; marks then last until a refresh.
    return new Set();
  }
}

/** Marks live on this phone only; they survive a refresh, and nobody else ever needs them. */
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
          // as above
        }
        return { key, marks };
      }),
    [key],
  );
  return [held.marks, set];
}

/** True while the chart would be bigger lying on its side. */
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

  // The finished chart stays up under the verdict, then the next one takes its place.
  const [freshBoard, dismiss] = useMoment(v.board);
  const closing = freshBoard !== null && freshBoard > 0;
  const chart = (closing || doneAll) && v.last ? v.last : v.chart!;
  const over = chart.won !== undefined;
  const board = over ? v.board - 1 : v.board;
  const live = !over;
  const took = (n: number) => {
    const all = v.run.done[v.me]!;
    return all[n]!.at - (n ? all[n - 1]!.at : v.run.startedAt);
  };

  const [marks, mark] = useMarks(`soundings:${v.run.startedAt}:${v.me}:${board}`);
  const [marking, setMarking] = useState(false);
  const [box, wide] = useWide(chart.cols, chart.rows);
  const ns = around(chart);

  // Quick taps go together: one request opens everything tapped while the last one was away.
  const queue = useRef<{ board: number; cells: number[] }>({ board: 0, cells: [] });
  const busy = useRef(false);
  const [waiting, setWaiting] = useState<number[]>([]);
  const [last, setLast] = useState(chart.start);
  const flush = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    while (queue.current.cells.length) {
      const { board, cells } = queue.current;
      queue.current = { board, cells: cells.slice(MAX_OPEN) };
      await sendAction({
        type: 'open',
        board,
        cells: cells.slice(0, MAX_OPEN),
      } satisfies SoundingsAction);
    }
    busy.current = false;
    setWaiting([]);
  }, [sendAction]);
  const open = (cells: number[]) => {
    const fresh = cells.filter((c) => chart.cells[c] === null && !marks.has(c));
    if (!live || !fresh.length) return;
    const q = queue.current;
    const before = q.board === board ? q.cells : [];
    queue.current = { board, cells: [...before, ...fresh.filter((c) => !before.includes(c))] };
    setWaiting((w) => [...w, ...fresh]);
    setLast(fresh[0]!);
    void flush();
  };
  const flip = (cell: number) => {
    if (!live || chart.cells[cell] !== null) return;
    mark([cell], !marks.has(cell));
    navigator.vibrate?.(12);
  };
  const tap = (cell: number) => {
    const n = chart.cells[cell]!;
    if (n === null) {
      // A marked square never opens by a slip of the thumb: tapping it takes the mark off.
      if (marking || marks.has(cell)) flip(cell);
      else open([cell]);
    } else if (n > 0) {
      // A number with all its mines marked opens the rest around it.
      const known = ns[cell]!.filter((i) => chart.cells[i] === -1 || marks.has(i)).length;
      if (known === n) open(ns[cell]!);
    }
  };

  // What the water has just reached, for the shore to draw back from the tap outward.
  const shown = useMemo(() => chart.cells.map((c) => c !== null), [chart.cells]);
  const [held, setHeld] = useState({ board, shown });
  const [wash, setWash] = useState<{ cell: number; delay: number }[]>([]);
  if (held.shown !== shown) {
    setHeld({ board, shown });
    if (held.board === board) {
      const far = (i: number) =>
        Math.hypot(
          (i % chart.cols) - (last % chart.cols),
          Math.floor(i / chart.cols) - Math.floor(last / chart.cols),
        );
      const fresh = shown.flatMap((on, i) =>
        on && !held.shown[i] && chart.cells[i]! >= 0
          ? [{ cell: i, delay: Math.round(far(i) * 45) }]
          : [],
      );
      if (fresh.length) setWash(fresh);
    } else setWash([]);
  }
  const delay = new Map(wash.map((w) => [w.cell, w.delay]));

  // A long press marks, whichever tool is in hand.
  const press = useRef<{ timer: ReturnType<typeof setTimeout>; done: boolean } | null>(null);
  const lift = () => press.current && clearTimeout(press.current.timer);

  const [cursor, setCursor] = useState(chart.start);
  const grid = useRef<HTMLDivElement>(null);
  const keys = (e: KeyboardEvent) => {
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
  const cells = chart.cells.map((n, i) => {
    const marked = n === null && marks.has(i);
    const hit = chart.hits.includes(i);
    const x = i % chart.cols;
    const y = Math.floor(i / chart.cols);
    return (
      <button
        key={i}
        type="button"
        data-cell={i}
        tabIndex={i === cursor ? 0 : -1}
        className={`snd-cell${n === null ? ' is-land' : ''}${waiting.includes(i) && n === null ? ' is-waiting' : ''}${hit ? ' is-hit' : ''}`}
        style={
          {
            gridArea: wide ? `${x + 1} / ${y + 1}` : `${y + 1} / ${x + 1}`,
            '--wait': `${delay.get(i) ?? 0}ms`,
          } as CSSProperties
        }
        aria-label={`Row ${y + 1}, column ${x + 1}: ${n === null ? (marked ? 'marked' : 'covered') : n < 0 ? 'mine' : n === 0 ? 'open water' : n}`}
        onClick={() => {
          setCursor(i);
          if (press.current?.done) press.current = null;
          else tap(i);
        }}
        onPointerDown={(e) => {
          lift();
          press.current = null;
          if (e.button !== 0 || n !== null) return;
          const p = { timer: setTimeout(() => ((p.done = true), flip(i)), 380), done: false };
          press.current = p;
        }}
        onPointerUp={lift}
        onPointerLeave={lift}
        onPointerCancel={lift}
        onContextMenu={(e) => {
          e.preventDefault();
          if (!press.current?.done) flip(i);
        }}
      >
        {marked ? (
          <Danger />
        ) : n === -1 ? (
          <Mine />
        ) : n ? (
          <span className={`snd-num is-${Math.min(n, 4)}`}>{n}</span>
        ) : null}
      </button>
    );
  });

  return (
    <div className="snd snd--phone">
      <div className={`snd-main${solo ? ' is-solo' : ''}`}>
        <header className="snd-head">
          <span
            className="snd-hulls"
            role="img"
            aria-label={`${HULLS - chart.hits.length} hulls left`}
          >
            {Array.from({ length: HULLS }, (_, i) => (
              <Ship key={i} sunk={i >= HULLS - chart.hits.length} />
            ))}
          </span>
          <span>
            {doneAll && !solo
              ? `${place(ranking(v.run).indexOf(v.me))} place`
              : v.run.count > 1
                ? `Chart ${board + 1} of ${v.run.count}`
                : ''}
          </span>
          <LastCall run={v.run} me={v.me} now={now} />
          <time>
            {clockMs(doneAll ? tookOf(v.run, v.me) : over ? took(board) : now() - v.since)}
          </time>
        </header>
        <div className="snd-sheet" ref={box}>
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
              rose={chart.start}
              covered={chart.cells.map((n, i) => n === null || (n < 0 && !chart.hits.includes(i)))}
              wash={wash}
              label="The chart"
            >
              <div className="snd-grid">{cells}</div>
            </Chart>
          </div>
        </div>
        {(live || closing) && (
          <div
            className={`snd-tools${live ? '' : ' is-over'}`}
            role="group"
            aria-label="What a tap does"
          >
            <button type="button" aria-pressed={!marking} onClick={() => setMarking(false)}>
              Open
            </button>
            <button type="button" aria-pressed={marking} onClick={() => setMarking(true)}>
              <Danger />
              Mark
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
                const p = v.progress[id]!;
                return (
                  <span className="snd-pct">
                    {p.hits > 0 && (
                      <span aria-label={`${p.hits} mines hit`}>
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
      {closing && v.last && (
        <LaterVerdict
          key={freshBoard}
          outcome={v.last.won ? 'win' : 'loss'}
          title={v.last.won ? 'Charted' : 'Sunk'}
          detail={
            v.last.won
              ? `${v.last.hits.length === 0 ? 'Not a scratch' : v.last.hits.length === 1 ? 'One mine hit' : `${v.last.hits.length} mines hit`}. ${pointsOf(v.run, v.me)} points so far.`
              : 'That was the third mine.'
          }
          after={v.last.won ? 1500 : 2200}
          ms={2600}
          onDone={dismiss}
        />
      )}
    </div>
  );
};
