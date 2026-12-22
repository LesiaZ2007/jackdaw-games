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
import type { InklingTableView } from '../rules';
import { Letter } from './letter';
import { Pattern } from './proof';
import './inkling.css';

/** Everyone's sheet, letters hidden: only the ink shows. */
function Sheets({
  t,
  players,
  reactions,
}: {
  t: InklingTableView;
  players: ScreenPlayer[];
  reactions: Reaction[];
}) {
  const order = ranking(t.run);
  const cols = columnsFor(order.length);
  return (
    <div
      className={`ikl-sheets${order.length > cols ? ' is-wide' : ''}`}
      style={{ '--cols': cols, '--lines': Math.ceil(order.length / cols) } as CSSProperties}
    >
      {order.map((id, i) => {
        const p = players.find((x) => x.id === id);
        const done = finished(t.run, id);
        const rows = done ? (t.past[id]!.at(-1) ?? []) : t.patterns[id]!;
        return (
          <article key={id} className={`ikl-sheet${done ? ' is-done' : ''}`}>
            <Pattern rows={rows} letters={t.letters} tries={t.tries} />
            <footer>
              <span className="ikl-sheet__who">
                {p && <Token avatar={p.avatar} size={44} away={!p.online} />}
                <PlayerReaction reactions={reactions} playerId={id} />
              </span>
              <b>{p?.name ?? 'Someone'}</b>
              <span>{pointsOf(t.run, id)}</span>
            </footer>
            <p>
              {done
                ? `${place(i)} · ${clockMs(tookOf(t.run, id))}`
                : t.run.count > 1
                  ? `Word ${boardOf(t.run, id) + 1} of ${t.run.count}`
                  : `Guess ${rows.length + 1}`}
            </p>
          </article>
        );
      })}
    </div>
  );
}

/** The box lid's lettering, at poster size. */
function Poster() {
  return (
    <span className="ikl-poster" role="img" aria-label="Inkling">
      {['in', 'kl', 'ing'].map((line, r) => (
        <span key={line}>
          {[...line].map((c, i) => (
            <Letter key={i} c={c} mark={r === 1 && i === 1 ? 'near' : 'right'} />
          ))}
        </span>
      ))}
    </span>
  );
}

export const TvScreen: GameUi['TvScreen'] = ({ tableView, reactions, now, ...props }) => {
  const t = tableView as InklingTableView;
  const players = props.players as ScreenPlayer[];
  useTick();
  const through = t.run.players
    .filter((id) => finished(t.run, id))
    .sort((a, b) => tookOf(t.run, a) - tookOf(t.run, b));
  const [fresh, dismiss] = useMoment(through.length);
  const latest = fresh ? through[fresh - 1] : undefined;
  const who = players.find((p) => p.id === latest);
  return (
    <div className="ikl ikl-tv">
      <header className="ikl-tv__head">
        <Poster />
        <h1>
          {t.run.count === 1 ? 'One word' : `${t.run.count} words`}, {t.letters} letters
        </h1>
        <p className="ikl-tv__clock">{clockMs(now() - t.run.startedAt)}</p>
        <LastCall run={t.run} now={now} />
        <ul className="ikl-legend">
          {(
            [
              ['right', 'Right place'],
              ['near', 'In the word'],
              ['miss', 'Not in it'],
            ] as const
          ).map(([mark, say]) => (
            <li key={mark}>
              <Letter c="a" mark={mark} /> {say}
            </li>
          ))}
        </ul>
      </header>
      <Sheets t={t} players={players} reactions={reactions} />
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
  const t = tableView as InklingTableView;
  useTick();
  return (
    <div className="ikl ikl--phone ikl-watch">
      <header className="ikl-head">
        <b>Watching</b>
        <LastCall run={t.run} now={now} />
        <time>{clockMs(now() - t.run.startedAt)}</time>
      </header>
      <Sheets t={t} players={players as ScreenPlayer[]} reactions={reactions} />
    </div>
  );
};
