'use client';

import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { clockMs, Shuffle, useMoment, type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import { finished, plural, ranking, tookOf } from '@jackdaw/race';
import { Lanes, LastCall, LaterVerdict, place, useTick } from '@jackdaw/race/ui';
import {
  canDraw,
  cardAt,
  cleared,
  decodeMove,
  describeMove,
  DRAW,
  isFree,
  isOver,
  kingMove,
  leftCount,
  pairMove,
  rankName,
  replay,
  SPOTS,
  step,
  suggestMove,
  valueOf,
  WASTE_SLOT,
} from '../board';
import type { BoardView, PyramidAction, PyramidPlayerView } from '../rules';
import { cardAria, CardBack, CardFace } from './scene';
import './pyramid.css';

const IDLE_MS = 4000;

function useBoardMoves(
  v: PyramidPlayerView,
  current: BoardView,
  live: boolean,
  send: (a: PyramidAction) => Promise<boolean>,
) {
  // `over` is the server's list this one replaces after an undo, until the shorter one arrives.
  const [held, setHeld] = useState<{ board: number; moves: number[]; over?: string }>({
    board: -1,
    moves: [],
  });
  const ahead =
    live &&
    held.board === v.board &&
    (held.over === current.moves.join() ||
      (held.moves.length >= current.moves.length &&
        current.moves.every((m, i) => m === held.moves[i])));
  const moves = ahead ? held.moves : current.moves;
  const latest = useRef({ v, current, moves, live });
  useEffect(() => {
    latest.current = { v, current, moves, live };
  });
  const busy = useRef(false);
  const undoing = useRef(false);
  const taken = useRef({ board: -1, count: 0 });
  /** How many moves the save now on its way covers. */
  const sending = useRef({ board: -1, count: 0 });
  const idle = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const flush = async () => {
    clearTimeout(idle.current);
    if (busy.current) return;
    busy.current = true;
    await new Promise((r) => setTimeout(r, 0));
    for (let tries = 0; ;) {
      const { v: at, current: cur, moves: all, live: on } = latest.current;
      const from = taken.current.board === at.board ? taken.current.count : cur.moves.length;
      if (!on || all.length <= from) break;
      sending.current = { board: at.board, count: all.length };
      const ok = await send({ type: 'moves', board: at.board, from, moves: all.slice(from) });
      if (ok) taken.current = { board: at.board, count: all.length };
      else {
        taken.current = { board: -1, count: 0 };
        if (++tries > 10) {
          setHeld({ board: -1, moves: [] });
          break;
        }
        await new Promise((r) => setTimeout(r, Math.min(5000, 1200 * tries)));
      }
    }
    sending.current = { board: -1, count: 0 };
    busy.current = false;
  };

  useEffect(() => () => clearTimeout(idle.current), []);

  const push = (move: number, over: boolean) => {
    // An undo on its way would take this move with it.
    if (undoing.current) return false;
    setHeld((h) => ({ board: v.board, moves: [...moves, move], over: h.over }));
    clearTimeout(idle.current);
    if (move === DRAW || over) void flush();
    else idle.current = setTimeout(() => void flush(), IDLE_MS);
    return true;
  };

  const undo = async () => {
    if (!v.solo || !live || moves.length === 0) return;
    clearTimeout(idle.current);
    const told = Math.max(
      current.moves.length,
      ...[taken.current, sending.current].map((x) => (x.board === v.board ? x.count : 0)),
    );
    if (moves.length > told) {
      setHeld((h) => ({ board: v.board, moves: moves.slice(0, -1), over: h.over }));
      // Moves before the one taken back may still be waiting to be saved.
      if (moves.length - 1 > told) idle.current = setTimeout(() => void flush(), IDLE_MS);
      return;
    }
    // Let moves on their way land first, then take the newest one back on the server.
    if (undoing.current) return;
    undoing.current = true;
    while (busy.current) await new Promise((r) => setTimeout(r, 60));
    const { moves: all, current: cur, live: on } = latest.current;
    if (on && all.length > 0) {
      busy.current = true;
      const expected = all.length;
      const key = `${Date.now()}-${expected}`;
      const ok = await send({ type: 'undo', board: v.board, from: expected, key });
      if (ok) {
        taken.current = { board: v.board, count: Math.max(0, expected - 1) };
        setHeld({ board: v.board, moves: all.slice(0, -1), over: cur.moves.join() });
      }
      busy.current = false;
    }
    undoing.current = false;
  };

  return [moves, push, undo] as const;
}

export const PlayerScreen: GameUi['PlayerScreen'] = ({
  view,
  sendAction,
  now,
  reactions,
  ...props
}) => {
  const v = view as PyramidPlayerView;
  const players = props.players as ScreenPlayer[];
  const solo = v.solo;
  const doneAll = finished(v.run, v.me);
  useTick();

  const [fresh, dismiss] = useMoment(v.board);
  const closing = fresh !== null && fresh > 0;
  const past = (closing || doneAll) && v.last !== null;
  const shown = past ? v.last! : v.current!;
  const boardNum = past ? v.board - 1 : v.board;

  const [moves, pushMove, undoMove] = useBoardMoves(v, shown, !past, (a) => sendAction(a));
  const deal = useMemo(() => ({ cards: shown.cards, stock: shown.stock }), [shown]);
  const b = useMemo(() => replay(deal, moves, shown.maxPasses), [deal, moves, shown.maxPasses]);
  const won = cleared(b);
  const over = isOver(deal, b, shown.maxPasses);
  const live = !past && !over;
  // On a slow connection the next card may not have arrived yet; it can't be turned until it has.
  const nextIn = b.queue.length === 0 || deal.stock[b.queue[0]!] !== null;
  const drawable = live && canDraw(b, shown.maxPasses) && nextIn;
  const wasteCard = cardAt(deal, b, WASTE_SLOT);
  const rem = leftCount(b.gone);

  const [picked, setPicked] = useState<number | null>(null);
  const [hintMove, setHintMove] = useState<number | null>(null);
  const [shake, setShake] = useState<{ slot: number; n: number } | null>(null);

  // Validate selection stays free/present.
  const selected = picked !== null && cardAt(deal, b, picked) ? picked : null;
  const selectedCard = selected !== null ? cardAt(deal, b, selected) : null;
  const selectedVal = selectedCard ? valueOf(selectedCard) : null;
  const needed = selectedVal !== null && selectedVal < 13 ? 13 - selectedVal : null;

  const hintSlots = useMemo(() => {
    const s = new Set<number>();
    if (hintMove === null) return s;
    const d = decodeMove(hintMove);
    if (!d || d.type === 'draw') return s;
    if (d.type === 'king') s.add(d.slot);
    if (d.type === 'pair') {
      s.add(d.a);
      s.add(d.b);
    }
    return s;
  }, [hintMove]);

  const perform = (move: number) => {
    const next = step(deal, b, move, shown.maxPasses);
    if (!next || !pushMove(move, isOver(deal, next, shown.maxPasses))) return false;
    setPicked(null);
    setHintMove(null);
    navigator.vibrate?.(8);
    return true;
  };

  const tapSlot = (slot: number) => {
    if (!live) return;
    const c = cardAt(deal, b, slot);
    if (!c) {
      setShake((prev) => ({ slot, n: (prev?.n ?? 0) + 1 }));
      return;
    }
    const val = valueOf(c);
    if (val === 13) {
      perform(kingMove(slot));
      return;
    }
    if (selected === null) {
      setPicked(slot);
      setHintMove(null);
      return;
    }
    if (selected === slot) {
      setPicked(null);
      return;
    }
    if (selectedVal !== null && selectedVal + val === 13) {
      perform(pairMove(selected, slot));
      return;
    }
    // Switching selection to another free card keeps play effortless.
    setPicked(slot);
    setHintMove(null);
  };

  const tapStock = () => {
    if (!drawable) return;
    perform(DRAW);
  };

  const showHint = () => {
    if (!solo || !live) return;
    const m = suggestMove(deal, b, shown.maxPasses, true);
    setHintMove(m);
    setPicked(null);
  };

  const earlier = v.run.done[v.me]!.slice(0, boardNum).reduce((n, e) => n + e.points, 0);
  const statusLine = won
    ? 'Pyramid cleared!'
    : over
      ? `No moves left · ${plural(rem, 'card')} left`
      : hintMove !== null
        ? `Hint: ${describeMove(deal, b, hintMove)}`
        : selectedVal !== null && needed !== null
          ? `${rankName(selectedVal)} needs ${/^(A|8)/.test(rankName(needed)) ? 'an' : 'a'} ${rankName(needed)}`
          : 'Pick two open cards that add to 13';

  return (
    <div className={`pyrmd pyrmd--play${solo ? ' is-solo' : ''}`}>
      <div className="pyrmd-main">
        <header className="pyrmd-head">
          <strong className="pyrmd-score" aria-label={`${plural(earlier + b.points, 'point')}`}>
            {earlier + b.points}
          </strong>
          <span className="pyrmd-head__info">
            {doneAll && !solo
              ? `${place(ranking(v.run).indexOf(v.me))} place`
              : v.run.count > 1
                ? `${boardNum + 1} of ${v.run.count}`
                : `${rem} left`}
          </span>
          <LastCall run={v.run} me={v.me} now={now} />
          <time className="pyrmd-time">
            {clockMs(doneAll ? tookOf(v.run, v.me) : now() - v.since)}
          </time>
        </header>

        <p
          className={`pyrmd-status${won ? ' is-win' : over ? ' is-over' : needed !== null ? ' is-need' : ''}`}
          role="status"
        >
          {statusLine}
        </p>

        <div className="pyrmd-field" key={boardNum} role="group" aria-label="The pyramid">
          {SPOTS.map(({ row, x }, i) => (
            <i
              key={`tile-${i}`}
              className="pyrmd-tile"
              style={{ '--row': row, '--x': x } as CSSProperties}
              aria-hidden="true"
            />
          ))}
          {SPOTS.map(({ row, x }, i) => {
            const card = shown.cards[i]!;
            const gone = Boolean(b.gone & (1 << i));
            const free = isFree(b.gone, i);
            const val = valueOf(card);
            const isSel = selected === i;
            const isMatch = live && free && !isSel && needed !== null && val === needed;
            const isHint = hintSlots.has(i);
            const shakeCls = shake?.slot === i ? ` is-no-${shake.n % 2}` : '';
            return (
              <button
                key={i}
                type="button"
                className={`pyrmd-card${free ? ' is-free' : ' is-held'}${gone ? ' is-gone' : ''}${isSel ? ' is-picked' : ''}${isMatch ? ' is-match' : ''}${isHint ? ' is-hint' : ''}${shakeCls}`}
                style={{ '--row': row, '--x': x, zIndex: isSel ? 30 : row + 1 } as CSSProperties}
                disabled={gone || !live}
                tabIndex={free && live ? 0 : -1}
                aria-disabled={!free}
                aria-hidden={gone}
                aria-pressed={isSel}
                aria-label={cardAria(
                  card,
                  !free
                    ? 'covered'
                    : isMatch
                      ? 'matches selected'
                      : val === 13
                        ? 'remove king'
                        : '',
                )}
                onClick={() => tapSlot(i)}
              >
                <CardFace card={card} />
              </button>
            );
          })}
        </div>
      </div>

      <div className="pyrmd-dock">
        <div className="pyrmd-piles">
          <button
            type="button"
            className={`pyrmd-pile pyrmd-stock${hintMove === DRAW ? ' is-hint' : ''}${drawable && b.queue.length === 0 ? ' is-recycle' : ''}`}
            disabled={!drawable}
            aria-label={
              b.queue.length > 0
                ? `Draw from stock, ${b.queue.length} left`
                : drawable
                  ? `Turn waste over for pass ${b.pass + 1} of ${shown.maxPasses}`
                  : 'Stock empty'
            }
            onClick={tapStock}
          >
            {b.queue.length > 0 ? (
              <>
                <CardBack labelText={`${b.queue.length} cards in stock`} />
                <Shuffle key={v.board} on={!past && moves.length === 0} card={<CardBack />} />
              </>
            ) : drawable ? (
              <span className="pyrmd-empty is-turn">↻</span>
            ) : (
              <span className="pyrmd-empty">—</span>
            )}
            <span className="pyrmd-pile__meta">
              <b>{b.queue.length}</b> · pass {b.pass}/{shown.maxPasses}
            </span>
          </button>

          <button
            type="button"
            className={`pyrmd-pile pyrmd-waste${wasteCard ? '' : ' is-bare'}${selected === WASTE_SLOT ? ' is-picked' : ''}${wasteCard && live && needed !== null && valueOf(wasteCard) === needed ? ' is-match' : ''}${hintSlots.has(WASTE_SLOT) ? ' is-hint' : ''}`}
            disabled={!live || !wasteCard}
            aria-pressed={selected === WASTE_SLOT}
            aria-label={wasteCard ? cardAria(wasteCard, 'on waste') : 'Waste empty'}
            onClick={() => tapSlot(WASTE_SLOT)}
          >
            {wasteCard ? <CardFace card={wasteCard} /> : <span className="pyrmd-empty" />}
            <span className="pyrmd-pile__meta">
              <b>{b.waste.length}</b> turned
            </span>
          </button>
        </div>

        {solo && (
          <div className="pyrmd-tools">
            <button
              type="button"
              className="pyrmd-btn"
              disabled={!live || moves.length === 0}
              onClick={() => void undoMove()}
            >
              Undo
            </button>
            <button type="button" className="pyrmd-btn" disabled={!live} onClick={showHint}>
              Hint
            </button>
          </div>
        )}
      </div>

      {!solo && (
        <aside className="pyrmd-side">
          <Lanes
            run={v.run}
            players={players}
            me={v.me}
            now={now}
            reactions={reactions}
            extra={(id) => {
              const p = id === v.me ? { left: rem } : v.progress[id]!;
              return <span className="pyrmd-left">{p.left} left</span>;
            }}
          />
        </aside>
      )}

      {closing && v.last && (
        <LaterVerdict
          key={fresh}
          outcome={won ? 'win' : 'loss'}
          title={won ? 'Cleared' : 'No moves left'}
          detail={
            won
              ? `${plural(b.points, 'point')} on pass ${b.pass}.`
              : `${plural(b.points, 'point')} · ${plural(rem, 'card')} left on the pyramid.`
          }
          after={won ? 900 : 1200}
          ms={2600}
          onDone={dismiss}
        />
      )}
    </div>
  );
};
