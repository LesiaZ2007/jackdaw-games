'use client';

import type { CSSProperties } from 'react';
import {
  clockMs,
  Token,
  useMoment,
  VerdictMoment,
  type GameUi,
  type ScreenPlayer,
} from '@jackdaw/ui';
import { boardOf, finished, ranking, tookOf } from '@jackdaw/race';
import { LastCall, place, useTick } from '@jackdaw/race/ui';
import type { SudokuTableView } from '../rules';
import { Bridge } from './bridge';
import { edges } from './look';
import './sudoku.css';

/** Everyone's grid as inked and empty squares: how full, never what. */
function Sheets({ t, players }: { t: SudokuTableView; players: ScreenPlayer[] }) {
  const order = ranking(t.run);
  return (
    <div
      className="sdkbr-sheets"
      style={{ '--cols': t.run.players.length, '--n': t.size } as CSSProperties}
    >
      {t.run.players.map((id) => {
        const p = players.find((x) => x.id === id);
        const done = finished(t.run, id);
        const { squares, left } = t.progress[id]!;
        return (
          <article key={id} className={done ? 'is-done' : ''}>
            <div className="sdkbr-mini" aria-hidden="true">
              {[...squares].map((s, i) => (
                <i
                  key={i}
                  className={`${s === 'c' ? 'is-clue' : s === 'x' || done ? 'is-in' : ''}${edges(t.size, i)}`}
                />
              ))}
            </div>
            <footer>
              {p && <Token avatar={p.avatar} size={44} away={!p.online} />}
              <span>
                <b>{p?.name ?? 'Someone'}</b>
                <small>
                  {done
                    ? `${place(order.indexOf(id))}, ${clockMs(tookOf(t.run, id))}`
                    : `${t.run.count > 1 ? `${boardOf(t.run, id) + 1} of ${t.run.count}, ` : ''}${left} to go`}
                </small>
              </span>
            </footer>
          </article>
        );
      })}
    </div>
  );
}

export const TvScreen: GameUi['TvScreen'] = ({ tableView, reactions, now, ...props }) => {
  const t = tableView as SudokuTableView;
  const players = props.players as ScreenPlayer[];
  useTick();
  const through = t.run.players
    .filter((id) => finished(t.run, id))
    .sort((a, b) => tookOf(t.run, a) - tookOf(t.run, b));
  const [fresh, dismiss] = useMoment(through.length);
  const latest = fresh ? through[fresh - 1] : undefined;
  const who = players.find((p) => p.id === latest);
  return (
    <div className="sdkbr sdkbr-tv">
      <div className="sdkbr-tv__scene">
        <Bridge t={t} players={players} reactions={reactions} top={84} bottom={410} size={76} />
        <div className="sdkbr-tv__clock">
          <time>{clockMs(now() - t.run.startedAt)}</time>
          <LastCall run={t.run} now={now} />
        </div>
      </div>
      <Sheets t={t} players={players} />
      {latest && (
        <VerdictMoment
          key={fresh}
          size="tv"
          outcome="reveal"
          title={`${who?.name ?? 'Someone'} is across`}
          detail={clockMs(tookOf(t.run, latest))}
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
  const t = tableView as SudokuTableView;
  useTick();
  return (
    <div className="sdkbr sdkbr-watch">
      <Bridge t={t} players={players as ScreenPlayer[]} reactions={reactions} />
      <LastCall run={t.run} now={now} />
      <Sheets t={t} players={players as ScreenPlayer[]} />
    </div>
  );
};
