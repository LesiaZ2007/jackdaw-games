'use client';

import type { CSSProperties } from 'react';
import type { Reaction } from '@jackdaw/engine';
import {
  clockMs,
  PlayerReaction,
  Token,
  useMoment,
  VerdictMoment,
  type GameUi,
  type ScreenPlayer,
} from '@jackdaw/ui';
import { boardOf, finished, pointsOf, ranking, tookOf } from '@jackdaw/race';
import { columnsFor, LastCall, place, useTick } from '@jackdaw/race/ui';
import type { ScarecrowTableView } from '../rules';
import { breakLines, Fence, Letter } from './parts';
import { SwapBefore } from './swaps';
import { Before } from './turns';
import './scarecrow.css';

/** Everyone's field: which places they've filled and the crows on their fence, never a letter. */
function Fields({
  t,
  players,
  reactions,
}: {
  t: ScarecrowTableView;
  players: ScreenPlayer[];
  reactions: Reaction[];
}) {
  const s = t.setting ?? t.swap;
  // Nobody guesses their own phrase, so the setter has no field.
  const order = ranking(t.run).filter((id) => id !== t.setting?.setter);
  // A field is wide and low, so it takes fewer columns than a tall board would.
  const cols =
    order.length <= 2 ? 1 : order.length <= 8 ? 2 : Math.min(3, columnsFor(order.length));
  return (
    <div
      className="scw-fields"
      style={{ '--cols': cols, '--rows': Math.ceil(order.length / cols) } as CSSProperties}
    >
      {order.map((id, i) => {
        const p = players.find((x) => x.id === id);
        const { filled, crows } = t.progress[id]!;
        const done = s ? s.out[id] !== undefined : finished(t.run, id);
        const entry = s ? s.out[id] : done ? t.run.done[id]!.at(-1) : undefined;
        const lines = breakLines(
          filled.map((w) => w.length),
          8,
        );
        return (
          <article key={id} className="scw-field">
            <header>
              <span className="scw-field__who">
                {p && <Token avatar={p.avatar} size={44} away={!p.online} />}
                <PlayerReaction reactions={reactions} playerId={id} />
              </span>
              <b>{p?.name ?? 'Someone'}</b>
              <span>
                {s
                  ? entry
                    ? entry.won
                      ? 'Found it'
                      : 'Lost it'
                    : ''
                  : done
                    ? `${place(i)}, ${clockMs(tookOf(t.run, id))}`
                    : t.run.count > 1
                      ? `${boardOf(t.run, id) + 1} of ${t.run.count}`
                      : ''}
              </span>
              <strong>{pointsOf(t.run, id)}</strong>
            </header>
            <div
              className="scw-field__phrase"
              style={
                {
                  '--lines': lines.length,
                  '--wide': Math.max(
                    ...lines.map((l) => l.reduce((n, w) => n + filled[w]!.length + 0.85, 0)),
                  ),
                } as CSSProperties
              }
            >
              {lines.map((line, l) => (
                <div key={l}>
                  {line.map((w) => (
                    <span key={w}>
                      {filled[w]!.map((on, n) => (
                        <i key={n} className={on ? 'is-on' : ''} />
                      ))}
                    </span>
                  ))}
                </div>
              ))}
            </div>
            <Fence
              key={s ? s.n : boardOf(t.run, id)}
              crows={crows}
              gone={entry ? (entry.won ? 'won' : undefined) : undefined}
            />
          </article>
        );
      })}
    </div>
  );
}

const Title = () => (
  <span className="scw-title" role="img" aria-label="Hangman">
    {[...'hangman'].map((c, i) => (
      <span key={i} className="scw-place">
        {i === 1 || i === 5 ? (
          <i className={`scw-crow${i === 5 ? ' is-flipped' : ''}`} />
        ) : (
          <Letter c={c} />
        )}
      </span>
    ))}
  </span>
);

/** Taking turns on the TV: who is choosing, then everyone's fields filling up. */
const TvTurns: GameUi['TvScreen'] = ({ tableView, reactions, now, ...props }) => {
  const t = tableView as ScarecrowTableView;
  const s = t.setting!;
  const players = props.players as ScreenPlayer[];
  const setter = players.find((p) => p.id === s.setter);
  const name = setter?.name ?? 'Someone';
  const writing = s.stage === 'write' && !t.run.over;
  useTick();
  return (
    <div className="scw scw-tv">
      <header className="scw-tv__head">
        <Title />
        <span className="scw-tv__clue">
          {writing ? '' : `${name}’s phrase${s.clue ? `: ${s.clue}` : ''}`}
        </span>
        <b>{clockMs(Math.max(0, s.limitAt - now()))}</b>
      </header>
      {writing ? (
        <div className="scw-tv__write">
          <p>
            {setter && <Token avatar={setter.avatar} size={96} />}
            {name} is choosing a phrase
          </p>
          {t.last && <Before last={t.last} players={players} />}
        </div>
      ) : (
        <Fields t={t} players={players} reactions={reactions} />
      )}
    </div>
  );
};

/** Writing for each other on the TV: who is ready, then everyone's own phrase filling up. */
const TvSwaps: GameUi['TvScreen'] = ({ tableView, reactions, now, ...props }) => {
  const t = tableView as ScarecrowTableView;
  const s = t.swap!;
  const players = props.players as ScreenPlayer[];
  const writing = s.stage === 'write' && !t.run.over;
  useTick();
  return (
    <div className="scw scw-tv">
      <header className="scw-tv__head">
        <Title />
        <span className="scw-tv__clue">
          {writing ? `${s.ready.length} of ${t.run.players.length} ready` : ''}
        </span>
        <b>{clockMs(Math.max(0, s.limitAt - now()))}</b>
      </header>
      {writing ? (
        <div className="scw-tv__write">
          <p>Write a phrase for each other</p>
          {t.lastSwap && <SwapBefore last={t.lastSwap} players={players} tv />}
        </div>
      ) : (
        <Fields t={t} players={players} reactions={reactions} />
      )}
    </div>
  );
};

export const TvScreen: GameUi['TvScreen'] = (props) => {
  const t = props.tableView as ScarecrowTableView;
  return t.swap ? (
    <TvSwaps {...props} />
  ) : t.setting ? (
    <TvTurns {...props} />
  ) : (
    <TvRace {...props} />
  );
};

const TvRace: GameUi['TvScreen'] = ({ tableView, reactions, now, ...props }) => {
  const t = tableView as ScarecrowTableView;
  const players = props.players as ScreenPlayer[];
  useTick();
  const through = t.run.players
    .filter((id) => finished(t.run, id))
    .sort((a, b) => tookOf(t.run, a) - tookOf(t.run, b));
  const [fresh, dismiss] = useMoment(through.length);
  const latest = fresh ? through[fresh - 1] : undefined;
  const who = players.find((p) => p.id === latest);
  return (
    <div className="scw scw-tv">
      <header className="scw-tv__head">
        <Title />
        <LastCall run={t.run} now={now} />
        <b>{clockMs(now() - t.run.startedAt)}</b>
      </header>
      <Fields t={t} players={players} reactions={reactions} />
      {latest && (
        <VerdictMoment
          key={fresh}
          size="tv"
          outcome="reveal"
          title={`${who?.name ?? 'Someone'} is through`}
          detail={`${pointsOf(t.run, latest)} points in ${clockMs(tookOf(t.run, latest))}`}
          avatar={who?.avatar}
          ms={2600}
          onDone={dismiss}
        />
      )}
    </div>
  );
};

export const WatchScreen: NonNullable<GameUi['WatchScreen']> = ({
  tableView,
  players,
  reactions,
  now,
}) => {
  const t = tableView as ScarecrowTableView;
  const turn = t.setting ?? t.swap;
  const writing = turn?.stage === 'write' && !t.run.over;
  useTick();
  return (
    <div className="scw scw--phone scw-watch">
      <header className="scw-head">
        <b>{writing ? 'Choosing a phrase' : 'Watching'}</b>
        <LastCall run={t.run} now={now} />
        <time>{clockMs(turn ? Math.max(0, turn.limitAt - now()) : now() - t.run.startedAt)}</time>
      </header>
      {writing && t.last && <Before last={t.last} players={players as ScreenPlayer[]} />}
      {writing && t.lastSwap && (
        <SwapBefore last={t.lastSwap} players={players as ScreenPlayer[]} />
      )}
      <Fields t={t} players={players as ScreenPlayer[]} reactions={reactions} />
    </div>
  );
};
