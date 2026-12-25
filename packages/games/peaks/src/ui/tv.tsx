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
import { left, type PeaksTableView } from '../rules';
import { Mountains, Sky, SummitSeals } from './scene';
import './peaks.css';

/** Everyone's day side by side, each at its own hour. */
function Views({
  t,
  players,
  reactions,
  small = false,
}: {
  t: PeaksTableView;
  players: ScreenPlayer[];
  reactions: Reaction[];
  small?: boolean;
}) {
  const order = ranking(t.run);
  const cols = columnsFor(order.length);
  return (
    <div
      className="tpk-views"
      style={{ '--cols': cols, '--rows': Math.ceil(order.length / cols) } as CSSProperties}
    >
      {t.run.players.map((id) => {
        const p = players.find((x) => x.id === id);
        const done = finished(t.run, id);
        const { gone, hour, points } = t.progress[id]!;
        const dark = done && !t.run.done[id]!.at(-1)!.won;
        return (
          <article key={id} className="tpk-view">
            <Sky hour={hour} hours={t.hours} dark={dark}>
              <Mountains gone={gone} hour={hour} hours={t.hours} />
              {gone === (1 << 28) - 1 && <SummitSeals small />}
              {dark && (
                <span className="tpk-reveal-count">{plural(left({ gone }), 'card')} left</span>
              )}
            </Sky>
            <footer>
              <span className="tpk-view__who">
                {p && <Token avatar={p.avatar} size={small ? 28 : 44} away={!p.online} />}
                <PlayerReaction reactions={reactions} playerId={id} />
              </span>
              <span className="tpk-view__name">
                <b>{p?.name ?? 'Someone'}</b>
                <small>
                  {done
                    ? `${place(order.indexOf(id))}, ${clockMs(tookOf(t.run, id))}`
                    : t.run.count > 1
                      ? `Day ${boardOf(t.run, id) + 1} of ${t.run.count}`
                      : `${plural(t.hours - 1 - hour, 'hour')} left`}
                </small>
              </span>
              {!done && !small && t.run.count > 1 && (
                <span className="tpk-view__hours">{t.hours - 1 - hour}h left</span>
              )}
              <strong>{pointsOf(t.run, id) + (done ? 0 : points)}</strong>
            </footer>
          </article>
        );
      })}
    </div>
  );
}

export const TvScreen: GameUi['TvScreen'] = ({ tableView, reactions, now, ...props }) => {
  const t = tableView as PeaksTableView;
  const players = props.players as ScreenPlayer[];
  useTick();
  const through = t.run.players
    .filter((id) => finished(t.run, id))
    .sort((a, b) => tookOf(t.run, a) - tookOf(t.run, b));
  const [fresh, dismiss] = useMoment(through.length);
  const latest = fresh ? through[fresh - 1] : undefined;
  const who = players.find((p) => p.id === latest);
  return (
    <div className="tpk tpk-tv">
      <Views t={t} players={players} reactions={reactions} />
      <div className="tpk-tv__call">
        <LastCall run={t.run} now={now} />
      </div>
      {latest && (
        <VerdictMoment
          key={fresh}
          size="tv"
          outcome="reveal"
          title={`${who?.name ?? 'Someone'} is down`}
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
  const t = tableView as PeaksTableView;
  useTick();
  return (
    <div className="tpk tpk-watch">
      <LastCall run={t.run} now={now} />
      <Views t={t} players={players as ScreenPlayer[]} reactions={reactions} small />
    </div>
  );
};
