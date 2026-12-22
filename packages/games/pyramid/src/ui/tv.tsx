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
import { boardOf, finished, plural, pointsOf, ranking, tookOf } from '@jackdaw/race';
import { columnsFor, LastCall, place, useTick } from '@jackdaw/race/ui';
import type { PyramidTableView } from '../rules';
import { MiniPyramid } from './scene';
import './pyramid.css';

function BoardViews({
  t,
  players,
  reactions,
}: {
  t: PyramidTableView;
  players: ScreenPlayer[];
  reactions: Reaction[];
}) {
  const order = ranking(t.run);
  const cols = columnsFor(order.length);
  return (
    <div
      className="pyrmd-views"
      style={{ '--cols': cols, '--rows': Math.ceil(order.length / cols) } as CSSProperties}
    >
      {t.run.players.map((id) => {
        const p = players.find((x) => x.id === id);
        const done = finished(t.run, id);
        const prog = t.progress[id]!;
        return (
          <article key={id} className={`pyrmd-view${prog.cleared ? ' is-won' : ''}`}>
            <div className="pyrmd-view__scene">
              <MiniPyramid gone={prog.gone} />
              <span className="pyrmd-view__badge">
                {prog.cleared ? 'Cleared' : `${prog.left} left`}
              </span>
            </div>
            <footer>
              <span className="pyrmd-view__who">
                {p && <Token avatar={p.avatar} size={44} away={!p.online} />}
                <PlayerReaction reactions={reactions} playerId={id} />
              </span>
              <span className="pyrmd-view__name">
                <b>{p?.name ?? 'Someone'}</b>
                <small>
                  {done
                    ? `${place(order.indexOf(id))}, ${clockMs(tookOf(t.run, id))}`
                    : t.run.count > 1
                      ? `Board ${boardOf(t.run, id) + 1} of ${t.run.count}`
                      : `Pass ${prog.pass}/${t.maxPasses}`}
                </small>
              </span>
              <strong>{pointsOf(t.run, id) + (done ? 0 : prog.points)}</strong>
            </footer>
          </article>
        );
      })}
    </div>
  );
}

export const TvScreen: GameUi['TvScreen'] = ({ tableView, reactions, now, ...props }) => {
  const t = tableView as PyramidTableView;
  const players = props.players as ScreenPlayer[];
  useTick();
  const through = t.run.players
    .filter((id) => finished(t.run, id))
    .sort((a, b) => tookOf(t.run, a) - tookOf(t.run, b));
  const [fresh, dismiss] = useMoment(through.length);
  const latest = fresh ? through[fresh - 1] : undefined;
  const who = players.find((p) => p.id === latest);
  return (
    <div className="pyrmd pyrmd-tv">
      <BoardViews t={t} players={players} reactions={reactions} />
      <div className="pyrmd-tv__call">
        <LastCall run={t.run} now={now} />
      </div>
      {latest && (
        <VerdictMoment
          key={fresh}
          size="tv"
          outcome="reveal"
          title={`${who?.name ?? 'Someone'} finished`}
          detail={`${plural(pointsOf(t.run, latest), 'point')} in ${clockMs(tookOf(t.run, latest))}`}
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
  const t = tableView as PyramidTableView;
  useTick();
  return (
    <div className="pyrmd pyrmd-watch">
      <LastCall run={t.run} now={now} />
      <BoardViews t={t} players={players as ScreenPlayer[]} reactions={reactions} />
    </div>
  );
};
