'use client';

import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { Reaction } from '@jackdaw/engine';
import {
  clockMs,
  PlayerReaction,
  Token,
  useMoment,
  type GameUi,
  type ScreenPlayer,
} from '@jackdaw/ui';
import { finished, plural, pointsOf, ranking, tookOf } from '@jackdaw/race';
import { LastCall, LaterVerdict, place, useTick } from '@jackdaw/race/ui';
import { cleared, isFree, isOver, playable, replay, SPOTS, step, SUMMIT, TURN } from '../day';
import { left, type DayView, type PeaksAction, type PeaksPlayerView } from '../rules';
import { Face, NAMES, suitsOf } from './card';
import { flyCard } from './fly';
import { neighbors, say, Sky, SummitSeals } from './scene';
import './peaks.css';

/** Moves that aren't followed by an hour go in after this long, so the others see them. */
const IDLE_MS = 5000;

/**
 * The day as this phone has it: moves show at once and are sent in a bunch when an hour is turned,
 * when the day is over, or after a pause.
 */
function useDay(
  v: PeaksPlayerView,
  day: DayView,
  live: boolean,
  send: (a: PeaksAction) => Promise<boolean>,
) {
  const [held, setHeld] = useState<{ board: number; moves: number[] }>({ board: -1, moves: [] });
  const ahead =
    live &&
    held.board === v.board &&
    held.moves.length >= day.moves.length &&
    day.moves.every((m, i) => m === held.moves[i]);
  const moves = ahead ? held.moves : day.moves;
  const latest = useRef({ v, day, moves, live });
  useEffect(() => {
    latest.current = { v, day, moves, live };
  });
  const busy = useRef(false);
  /** How much of a day the server has said yes to, which its view may not show yet. */
  const taken = useRef({ board: -1, count: 0 });
  const idle = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const flush = async () => {
    clearTimeout(idle.current);
    if (busy.current) return;
    busy.current = true;
    await new Promise((r) => setTimeout(r, 0));
    for (let tries = 0; ;) {
      const { v: at, day: d, moves: all, live: on } = latest.current;
      const known = taken.current.board === at.board ? taken.current.count : 0;
      const from = Math.max(d.moves.length, known);
      if (!on || all.length <= from) break;
      const ok = await send({ type: 'moves', board: at.board, from, moves: all.slice(from) });
      if (ok) taken.current = { board: at.board, count: all.length };
      else {
        taken.current = { board: -1, count: 0 };
        if (++tries > 12) {
          setHeld({ board: -1, moves: [] });
          break;
        }
        await new Promise((r) => setTimeout(r, Math.min(6000, 1500 * tries)));
      }
    }
    busy.current = false;
  };
  useEffect(() => () => clearTimeout(idle.current), []);
  const make = (move: number, over: boolean) => {
    setHeld({ board: v.board, moves: [...moves, move] });
    clearTimeout(idle.current);
    if (move === TURN || over) void flush();
    else idle.current = setTimeout(() => void flush(), IDLE_MS);
  };
  return [moves, make] as const;
}

/** Everyone in the race, the leader first: their crest, name and points. */
function Racers({
  v,
  players,
  points,
  reactions,
}: {
  v: PeaksPlayerView;
  players: ScreenPlayer[];
  /** Mine as this phone has them, which may be ahead of the server. */
  points: number;
  reactions: Reaction[];
}) {
  const order = ranking(v.run);
  const mine = order.indexOf(v.me);
  // The leaders, and always you.
  const shown = mine < 5 ? order.slice(0, 5) : [...order.slice(0, 4), v.me];
  return (
    <ol className="tpk-racers" aria-label="The race">
      {shown.map((id) => {
        const p = players.find((x) => x.id === id);
        const done = finished(v.run, id);
        return (
          <li key={id} className={id === v.me ? 'is-me' : undefined}>
            <span>
              {p && <Token avatar={p.avatar} size={52} away={p.online === false} />}
              <PlayerReaction reactions={reactions} playerId={id} />
            </span>
            <b>
              {id === v.me ? points : pointsOf(v.run, id) + (done ? 0 : v.progress[id]!.points)}
            </b>
            <small>{id === v.me ? 'You' : (p?.name ?? 'Someone')}</small>
          </li>
        );
      })}
    </ol>
  );
}

export const PlayerScreen: GameUi['PlayerScreen'] = ({
  view,
  sendAction,
  now,
  reactions,
  ...props
}) => {
  const v = view as PeaksPlayerView;
  const players = props.players as ScreenPlayer[];
  const solo = v.run.players.length === 1;
  const doneAll = finished(v.run, v.me);
  useTick();

  const [fresh, dismiss] = useMoment(v.board);
  const closing = fresh !== null && fresh > 0;
  const past = (closing || doneAll) && v.last !== null;
  const shown = past ? v.last! : v.day!;
  const board = past ? v.board - 1 : v.board;

  const [moves, make] = useDay(v, shown, !past, (a) => sendAction(a));
  const deal = useMemo(() => ({ cards: shown.cards, pack: shown.pack }), [shown]);
  const day = useMemo(() => replay(deal, moves, shown.hours), [deal, moves, shown.hours]);
  const over = isOver(deal, day, shown.hours);
  const won = cleared(day);
  const live = !past && !over;
  const fits = live ? playable(deal, day) : [];
  const fitSet = new Set(fits);
  const hoursLeft = shown.hours - 1 - day.hour;
  const waits = hoursLeft > 0 && shown.pack[day.hour + 1] === undefined;
  const [prevRank, nextRank] = neighbors(day.up);
  const suits = useMemo(() => suitsOf([...shown.cards, ...shown.pack]), [shown]);
  const inPack = (hour: number) => suits[shown.cards.length + hour] ?? 0;
  const lastMove = moves.at(-1) ?? TURN;
  const upSuit = lastMove === TURN ? inPack(day.hour) : suits[lastMove]!;

  const [no, setNo] = useState<{ card: number; n: number } | null>(null);
  const root = useRef<HTMLDivElement>(null);
  /** The summits in the order they were reached. */
  const reached = moves.filter((m) => m >= 0 && SPOTS[m]!.row === 0);
  const play = (move: number) => {
    if (!live) return;
    const to = step(deal, day, move, shown.hours);
    if (!to) {
      if (move !== TURN) setNo((x) => ({ card: move, n: (x?.n ?? 0) + 1 }));
      return;
    }
    navigator.vibrate?.(8);
    const el = root.current;
    flyCard(
      el,
      el?.querySelector(move === TURN ? '.tpk-turn__pack' : `[data-spot="${move}"] .tpk-card`),
      el?.querySelector('.tpk-sun'),
      to.up,
      move === TURN ? inPack(to.hour) : suits[move]!,
      move === TURN,
    );
    make(move, isOver(deal, to, shown.hours));
  };

  const earlier = v.run.done[v.me]!.slice(0, board).reduce((n, e) => n + e.points, 0);
  const took = () => {
    const all = v.run.done[v.me]!;
    return all[board]!.at - (board ? all[board - 1]!.at : v.run.startedAt);
  };

  const total = earlier + day.points;
  const clock = clockMs(doneAll ? tookOf(v.run, v.me) : past ? took() : now() - v.since);
  const order = ranking(v.run);
  return (
    <div className={`tpk tpk--phone${solo ? ' is-solo' : ''}`} ref={root}>
      <Sky hour={day.hour} hours={shown.hours} dark={over && !won} className="tpk-main">
        <header className="tpk-head">
          <strong aria-label={plural(total, 'point')}>{total}</strong>
          <LastCall run={v.run} me={v.me} now={now} />
          <p>
            {!solo && (
              <b>
                {place(order.indexOf(v.me))} of {order.length}
              </b>
            )}
            <span>
              {v.run.count > 1 && !doneAll && `Day ${board + 1} of ${v.run.count}, `}
              <time>{clock}</time>
            </span>
          </p>
        </header>

        {!solo && <Racers v={v} players={players} points={total} reactions={reactions} />}

        {won && (
          <div className="tpk-banner" role="status">
            <SummitSeals />
            <strong>All three peaks cleared</strong>
            <span>{hoursLeft ? `${plural(hoursLeft, 'hour')} to spare` : 'Last light'}</span>
          </div>
        )}
        {over && !won && (
          <div className="tpk-night-note" role="status">
            Nightfall · {plural(left(day), 'card')} left
          </div>
        )}

        <div className="tpk-peaks" key={board} role="group" aria-label="The mountains">
          {SPOTS.map(({ row, x }, i) => {
            const card = shown.cards[i]!;
            const gone = Boolean(day.gone & (1 << i));
            const free = isFree(day.gone, i);
            const canTake = fitSet.has(i);
            return (
              <button
                key={i}
                data-spot={i}
                type="button"
                className={`tpk-slab${free ? ' is-free' : ''}${canTake ? ' is-fit' : ''}${gone ? ' is-gone' : ''}${row === 0 ? ' is-top' : ''}${no?.card === i ? ` is-no-${no.n % 2}` : ''}`}
                style={{ '--row': row, '--x': x, zIndex: row + 1 } as CSSProperties}
                disabled={gone || !live}
                tabIndex={free && live ? 0 : -1}
                aria-disabled={!free}
                aria-hidden={gone}
                aria-label={`${say(card)}${!free ? ', behind others' : canTake ? ', take' : ''}`}
                onClick={() => play(i)}
              >
                <Face rank={card} suit={suits[i]!} />
              </button>
            );
          })}
          <span className="tpk-mist is-near" aria-hidden="true" />
          {reached.map((spot, k) => (
            <span
              key={`s${spot}`}
              className="tpk-stamp"
              style={{ '--row': 0, '--x': SPOTS[spot]!.x } as CSSProperties}
              aria-label={`Summit, ${SUMMIT[k]} points`}
            >
              +{SUMMIT[k]}
            </span>
          ))}
        </div>
        <div className="tpk-ground">
          <p className="tpk-match" aria-label={`Match ${say(prevRank)} or ${say(nextRank)}`}>
            <span>Take {prevRank === 1 || prevRank === 8 ? 'an' : 'a'}</span>{' '}
            <strong>
              {NAMES[prevRank]} or {NAMES[nextRank]}
            </strong>
          </p>

          <span className="tpk-sun">
            <span role="status" aria-label={`${say(day.up)} is up`}>
              <span key={`${board}:${moves.length}`} className="tpk-sun__card">
                <Face rank={day.up} suit={upSuit} />
              </span>
            </span>
          </span>

          <button
            type="button"
            className={`tpk-turn${live && !fits.length ? ' is-due' : ''}${hoursLeft ? '' : ' is-out'}`}
            data-hour={day.hour}
            disabled={!live || hoursLeft === 0 || waits}
            aria-label={hoursLeft ? `Next hour, ${hoursLeft} left` : 'Last light'}
            onClick={() => play(TURN)}
          >
            <span className="tpk-turn__pack">
              <span className="tpk-back" />
              <span className="tpk-back" />
              <span className="tpk-back" />
            </span>
          </button>

          <p className="tpk-hours">
            {hoursLeft ? (
              <>
                <strong>{hoursLeft}</strong> <span>{hoursLeft === 1 ? 'hour' : 'hours'} left</span>
              </>
            ) : (
              <span>Last light</span>
            )}
          </p>
        </div>
      </Sky>

      {closing && v.last && (
        <LaterVerdict
          key={fresh}
          outcome={won ? 'win' : 'loss'}
          title={won ? 'All down' : 'Nightfall'}
          detail={
            won
              ? `${plural(day.points, 'point')}, ${hoursLeft ? `with ${plural(hoursLeft, 'hour')} to spare` : 'in the last of the light'}.`
              : `${plural(day.points, 'point')}, with ${plural(left(day), 'card')} still up.`
          }
          after={won ? 1100 : 1500}
          ms={2600}
          onDone={dismiss}
        />
      )}
    </div>
  );
};
