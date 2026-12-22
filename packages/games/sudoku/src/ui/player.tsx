'use client';

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { clockMs, useMoment, type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import { finished, plural, ranking, tookOf } from '@jackdaw/race';
import { Lanes, LastCall, LaterVerdict, place, useTick } from '@jackdaw/race/ui';
import { clashes, countEmpty, EMPTY, peers, put, sizeOf } from '../grid';
import type { SudokuAction, SudokuPlayerView } from '../rules';
import { Bridge } from './bridge';
import { edges } from './look';
import './sudoku.css';

/** How long after the last digit a grid is sent, so a flurry of them is one request. */
const IDLE_MS = 5000;

type Notes = Record<number, string>;

function recall(key: string): Notes {
  try {
    return JSON.parse(sessionStorage.getItem(key) ?? '{}') as Notes;
  } catch {
    return {};
  }
}

/** One grid, worked on the phone and sent in bunches. Give it a key per puzzle. */
function Desk({
  v,
  send,
  onLeft,
  live,
}: {
  v: SudokuPlayerView;
  send: (a: SudokuAction) => Promise<boolean>;
  onLeft: (left: number) => void;
  live: boolean;
}) {
  const size = sizeOf(v.clues);
  const key = `jackdaw:sudoku:${v.run.startedAt}:${v.board}`;
  const [grid, setGrid] = useState(v.grid);
  const [notes, setNotes] = useState<Notes>(() => recall(key));
  const [past, setPast] = useState<{ grid: string; notes: Notes }[]>([]);
  const [at, setAt] = useState(() => v.clues.indexOf(EMPTY));
  const [pencil, setPencil] = useState(false);
  const [asking, setAsking] = useState(false);
  const sent = useRef(v.grid);
  const idle = useRef<ReturnType<typeof setTimeout>>(undefined);
  const root = useRef<HTMLDivElement>(null);

  const deliver = async (next: string, tries = 0) => {
    if (next === sent.current) return;
    const before = sent.current;
    sent.current = next;
    if (!(await send({ type: 'grid', board: v.board, grid: next })) && tries < 4) {
      if (sent.current === next) sent.current = before;
      idle.current = setTimeout(() => void deliver(next, tries + 1), 2500);
    }
  };
  useEffect(() => () => clearTimeout(idle.current), []);
  useEffect(() => {
    try {
      sessionStorage.setItem(key, JSON.stringify(notes));
    } catch {
      // Notes just won't outlive a refresh.
    }
  }, [key, notes]);

  const bad = clashes(grid);
  const change = (next: string, nextNotes: Notes, keep = true) => {
    if (keep) setPast((p) => [...p.slice(-60), { grid, notes }]);
    setGrid(next);
    setNotes(nextNotes);
    onLeft(countEmpty(next));
    clearTimeout(idle.current);
    if (!countEmpty(next) && !clashes(next).size) void deliver(next);
    else idle.current = setTimeout(() => void deliver(next), IDLE_MS);
  };
  const fixed = (cell: number) => v.clues[cell] !== EMPTY || v.hinted.includes(cell);
  const write = (digit: string) => {
    if (!live || fixed(at)) return;
    navigator.vibrate?.(6);
    if (pencil && digit !== EMPTY) {
      if (grid[at] !== EMPTY) return;
      const had = notes[at] ?? '';
      const now = had.includes(digit) ? had.replace(digit, '') : [...had, digit].sort().join('');
      change(grid, { ...notes, [at]: now });
      return;
    }
    const value = grid[at] === digit ? EMPTY : digit;
    if (value === grid[at] && !notes[at]) return;
    const next = { ...notes, [at]: '' };
    // A digit settles the same note in its row, column and box.
    if (value !== EMPTY)
      for (const p of peers(size, at)) if (next[p]) next[p] = next[p].replace(value, '');
    change(put(grid, at, value), next);
  };
  const undo = () => {
    const last = past.at(-1);
    if (!last || !live) return;
    setPast(past.slice(0, -1));
    change(last.grid, last.notes, false);
  };
  const hint = async () => {
    if (asking) return;
    clearTimeout(idle.current);
    setAsking(true);
    await send({ type: 'hint', board: v.board, grid });
    setAsking(false);
  };
  // A hint comes back from the server as a new square in `hinted`.
  const [hintsSeen, seeHints] = useState(v.hinted.length);
  if (hintsSeen !== v.hinted.length) {
    seeHints(v.hinted.length);
    const cell = v.hinted.at(-1);
    if (cell !== undefined) {
      setGrid(put(grid, cell, v.grid[cell]!));
      setNotes({ ...notes, [cell]: '' });
      setAt(cell);
      setPast([]);
    }
  }

  const go = (cell: number) => {
    setAt(cell);
    root.current?.querySelector<HTMLButtonElement>(`[data-cell="${cell}"]`)?.focus();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) {
      if (e.key.toLowerCase() === 'z' && !e.altKey) {
        e.preventDefault();
        undo();
      }
      return;
    }
    const step = { ArrowUp: -size, ArrowDown: size, ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (step) {
      e.preventDefault();
      const next = at + step;
      const sameRow = Math.floor(next / size) === Math.floor(at / size);
      if (next >= 0 && next < size * size && (Math.abs(step) > 1 || sameRow)) go(next);
    } else if (e.key >= '1' && e.key <= String(size)) write(e.key);
    else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') write(EMPTY);
    else if (e.key.toLowerCase() === 'n') setPencil((p) => !p);
  };

  const near = peers(size, at);
  const chosen = grid[at]!;
  const full = !countEmpty(grid);
  return (
    <div
      className="sdkbr-desk"
      ref={root}
      onKeyDown={onKey}
      style={{ '--n': size } as CSSProperties}
    >
      <div className="sdkbr-fit">
        <div className="sdkbr-grid" role="group" aria-label="Grid">
          {[...grid].map((digit, cell) => {
            const clue = v.clues[cell] !== EMPTY;
            const note = notes[cell];
            return (
              <button
                key={cell}
                type="button"
                data-cell={cell}
                tabIndex={cell === at ? 0 : -1}
                className={`sdkbr-sq${edges(size, cell)}${clue ? ' is-clue' : ''}${cell === at && live ? ' is-at' : near.has(cell) && live ? ' is-near' : ''}${digit !== EMPTY && digit === chosen && live ? ' is-same' : ''}${bad.has(cell) ? ' is-bad' : ''}${v.hinted.includes(cell) ? ' is-hint' : ''}`}
                aria-label={`Row ${Math.floor(cell / size) + 1}, column ${(cell % size) + 1}, ${digit === EMPTY ? (note ? `notes ${[...note].join(' ')}` : 'empty') : digit}${clue ? ', printed' : ''}${bad.has(cell) ? ', clashes' : ''}`}
                aria-current={cell === at || undefined}
                onClick={() => setAt(cell)}
              >
                {digit !== EMPTY ? (
                  <b key={digit}>{digit}</b>
                ) : (
                  note && (
                    <span className="sdkbr-notes">
                      {[...note].map((d) => (
                        <i key={d} style={{ '--d': Number(d) - 1 } as CSSProperties}>
                          {d}
                        </i>
                      ))}
                    </span>
                  )
                )}
              </button>
            );
          })}
        </div>
      </div>
      {live && (
        <div className="sdkbr-tools">
          <div className="sdkbr-pad" role="group" aria-label="Digits">
            {Array.from({ length: size }, (_, i) => {
              const d = String(i + 1);
              const left = size - (grid.split(d).length - 1);
              return (
                <button
                  key={d}
                  type="button"
                  disabled={fixed(at)}
                  className={left <= 0 ? 'is-spent' : ''}
                  aria-label={`${pencil ? 'Note' : 'Place'} ${d}, ${Math.max(0, left)} left`}
                  onClick={() => write(d)}
                >
                  <b>{d}</b>
                  <small>{left > 0 ? left : ''}</small>
                </button>
              );
            })}
          </div>
          <div className="sdkbr-acts">
            <button type="button" aria-pressed={pencil} onClick={() => setPencil(!pencil)}>
              Notes
            </button>
            <button
              type="button"
              disabled={fixed(at) || (grid[at] === EMPTY && !notes[at])}
              onClick={() => write(EMPTY)}
            >
              Erase
            </button>
            <button type="button" disabled={!past.length} onClick={undo}>
              Undo
            </button>
            {v.run.players.length === 1 && (
              <button
                type="button"
                disabled={asking || (!countEmpty(grid) && !bad.size)}
                onClick={() => void hint()}
              >
                Hint
              </button>
            )}
          </div>
          <p className="sdkbr-say" role="status">
            {full && bad.size ? `${plural(bad.size, 'square')} clash` : ''}
          </p>
        </div>
      )}
    </div>
  );
}

export const PlayerScreen: GameUi['PlayerScreen'] = ({
  view,
  sendAction,
  now,
  reactions,
  ...props
}) => {
  const v = view as SudokuPlayerView;
  const players = props.players as ScreenPlayer[];
  const solo = v.run.players.length === 1;
  const doneAll = finished(v.run, v.me);
  useTick();
  const [mine, setMine] = useState<{ board: number; hints: number; left: number } | null>(null);
  // A hint changes the grid from the server's side, so its count is the one to believe.
  const left =
    mine?.board === v.board && mine.hints === v.hinted.length ? mine.left : countEmpty(v.grid);
  const [fresh, dismiss] = useMoment(v.board);
  const splits = v.run.done[v.me]!;
  const lastTook = splits.length ? splits.at(-1)!.at - (splits.at(-2)?.at ?? v.run.startedAt) : 0;

  return (
    <div className={`sdkbr sdkbr--play${solo ? ' is-solo' : ''}`}>
      <Bridge
        t={v}
        players={players}
        reactions={reactions}
        me={v.me}
        mine={doneAll ? 0 : left}
        top={112}
        bottom={392}
      />
      <header className="sdkbr-head">
        <strong>
          {doneAll && !solo
            ? `${place(ranking(v.run).indexOf(v.me))} across`
            : v.run.count > 1
              ? `Puzzle ${Math.min(v.board + 1, v.run.count)} of ${v.run.count}`
              : doneAll
                ? 'Across'
                : `${left} to go`}
        </strong>
        <LastCall run={v.run} me={v.me} now={now} />
        <time>{clockMs(doneAll ? tookOf(v.run, v.me) : now() - v.since)}</time>
      </header>
      <Desk
        key={v.board}
        v={v}
        live={!doneAll}
        send={(a) => sendAction(a)}
        onLeft={(n) => setMine({ board: v.board, hints: v.hinted.length, left: n })}
      />
      {!solo && (
        <aside className="sdkbr-side">
          <Lanes
            run={v.run}
            players={players}
            me={v.me}
            now={now}
            reactions={reactions}
            extra={(id) =>
              finished(v.run, id) ? null : (
                <span className="sdkbr-left">
                  {id === v.me ? left : v.progress[id]!.left} to go
                </span>
              )
            }
          />
        </aside>
      )}
      {fresh !== null && fresh > 0 && (
        <LaterVerdict
          key={fresh}
          after={700}
          outcome="win"
          title={doneAll ? 'You’re across' : `Puzzle ${fresh} solved`}
          detail={`${clockMs(lastTook)}${splits.at(-1)?.note?.includes('hint') ? ` with ${splits.at(-1)!.note}` : ''}`}
          ms={2400}
          onDone={dismiss}
        />
      )}
    </div>
  );
};
