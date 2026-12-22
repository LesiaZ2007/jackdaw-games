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
import { MISTAKES, type FoursTableView } from '../rules';
import { Spares, Tray } from './blocks';
import './fours.css';

/** Everyone's blocks from across the room: the birds they've joined up, never the words. */
function Row({
  t,
  players,
  reactions,
}: {
  t: FoursTableView;
  players: ScreenPlayer[];
  reactions: Reaction[];
}) {
  const order = ranking(t.run);
  const cols = columnsFor(order.length);
  return (
    <div
      className="fok-row"
      style={{ '--cols': cols, '--lines': Math.ceil(order.length / cols) } as CSSProperties}
    >
      {order.map((id, i) => {
        const p = players.find((x) => x.id === id);
        const done = finished(t.run, id);
        const { found, mistakes } = t.tally[id]!;
        return (
          <article key={id} className={`fok-chest${done ? ' is-done' : ''}`}>
            <header>
              <span className="fok-chest__who">
                {p && <Token avatar={p.avatar} size={44} away={!p.online} />}
                <PlayerReaction reactions={reactions} playerId={id} />
              </span>
              <b>{p?.name ?? 'Someone'}</b>
              <strong>{pointsOf(t.run, id)}</strong>
            </header>
            <Tray found={found} />
            <footer>
              <span>
                {done
                  ? `${place(i)}, ${clockMs(tookOf(t.run, id))}`
                  : t.run.count > 1
                    ? `Puzzle ${boardOf(t.run, id) + 1} of ${t.run.count}`
                    : `${found.length} of 4 found`}
              </span>
              <Spares left={MISTAKES - mistakes} of={MISTAKES} />
            </footer>
          </article>
        );
      })}
    </div>
  );
}

export const TvScreen: GameUi['TvScreen'] = ({ tableView, reactions, now, ...props }) => {
  const t = tableView as FoursTableView;
  const players = props.players as ScreenPlayer[];
  useTick();
  const through = t.run.players
    .filter((id) => finished(t.run, id))
    .sort((a, b) => tookOf(t.run, a) - tookOf(t.run, b));
  const [fresh, dismiss] = useMoment(through.length);
  const latest = fresh ? through[fresh - 1] : undefined;
  const who = players.find((p) => p.id === latest);
  return (
    <div className="fok fok-tv">
      <header className="fok-tv__head">
        <h1>Four of a Kind</h1>
        <p>{t.run.count === 1 ? 'Sixteen words, four groups' : `${t.run.count} puzzles`}</p>
        <LastCall run={t.run} now={now} />
        <b>{clockMs(now() - t.run.startedAt)}</b>
      </header>
      <Row t={t} players={players} reactions={reactions} />
      {latest && (
        <VerdictMoment
          key={fresh}
          size="tv"
          outcome="reveal"
          title={`${who?.name ?? 'Someone'} is done`}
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
  const t = tableView as FoursTableView;
  useTick();
  return (
    <div className="fok fok--phone fok-watch">
      <LastCall run={t.run} now={now} />
      <Row t={t} players={players as ScreenPlayer[]} reactions={reactions} />
    </div>
  );
};
