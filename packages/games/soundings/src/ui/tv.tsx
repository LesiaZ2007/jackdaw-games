'use client';

import { memo, type CSSProperties } from 'react';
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
import { LastCall, place, useTick } from '@jackdaw/race/ui';
import { HULLS, type SoundingsTableView } from '../rules';
import { coast, Ship } from './chart';
import './soundings.css';

const LONG = 40;
/** A headland for one channel, its shore different for every seat. */
const Headland = memo(function Headland({ seat }: { seat: number }) {
  const rows = 6;
  const edge = Array.from({ length: rows }, (_, y) =>
    Math.round(1.6 + 1.5 * Math.sin(seat * 2.3 + y * 1.7)),
  );
  const d = coast((x, y) => x >= edge[y]!, LONG, rows);
  return (
    <svg
      className="snd-headland"
      viewBox={`-1 0 ${LONG + 1} ${rows}`}
      preserveAspectRatio="xMinYMid slice"
      aria-hidden="true"
    >
      <path className="snd-line" d={d} strokeWidth="2.1" />
      <path className="snd-shoal" d={d} strokeWidth="2" />
      <path className="snd-line" d={d} strokeWidth="1.1" />
      <path className="snd-shallow" d={d} strokeWidth="1" />
      <path className="snd-land" d={d} />
    </svg>
  );
});

/** Everyone's channel: the land draws back as they chart, and their ship follows. */
function Channels({
  t,
  players,
  reactions,
}: {
  t: SoundingsTableView;
  players: ScreenPlayer[];
  reactions: Reaction[];
}) {
  const order = ranking(t.run);
  const cols = order.length > 7 ? 2 : 1;
  return (
    <div
      className="snd-channels"
      style={{ '--cols': cols, '--rows': Math.ceil(order.length / cols) } as CSSProperties}
    >
      {t.run.players.map((id, seat) => {
        const p = players.find((x) => x.id === id);
        const { open, of, hits } = t.progress[id]!;
        const done = finished(t.run, id);
        const at = done ? 1 : (boardOf(t.run, id) + open / of) / t.run.count;
        const sunk = done ? !t.run.done[id]!.at(-1)!.won : false;
        return (
          <article key={id} className="snd-channel" style={{ '--at': at } as CSSProperties}>
            <Headland seat={seat} />
            <span className="snd-course" />
            <Ship sunk={sunk} />
            <header>
              <span className="snd-channel__who">
                {p && <Token avatar={p.avatar} size={44} away={!p.online} />}
                <PlayerReaction reactions={reactions} playerId={id} />
              </span>
              <b>{p?.name ?? 'Someone'}</b>
            </header>
            <footer>
              <span>
                {done
                  ? `${place(order.indexOf(id))}, ${clockMs(tookOf(t.run, id))}`
                  : `${t.run.count > 1 ? `${boardOf(t.run, id) + 1} of ${t.run.count}, ` : ''}${Math.floor((open / of) * 100)}%`}
              </span>
              <span
                className="snd-hulls"
                role="img"
                aria-label={`${plural(HULLS - hits, 'hull')} left`}
              >
                {Array.from({ length: HULLS }, (_, i) => (
                  <Ship key={i} sunk={i >= HULLS - hits} />
                ))}
              </span>
              <strong>{pointsOf(t.run, id)}</strong>
            </footer>
          </article>
        );
      })}
    </div>
  );
}

export const TvScreen: GameUi['TvScreen'] = ({ tableView, reactions, now, ...props }) => {
  const t = tableView as SoundingsTableView;
  const players = props.players as ScreenPlayer[];
  useTick();
  const through = t.run.players
    .filter((id) => finished(t.run, id))
    .sort((a, b) => tookOf(t.run, a) - tookOf(t.run, b));
  const [fresh, dismiss] = useMoment(through.length);
  const latest = fresh ? through[fresh - 1] : undefined;
  const who = players.find((p) => p.id === latest);
  return (
    <div className="snd snd-tv">
      <header className="snd-tv__head">
        <b>{plural(t.run.count, 'chart')}</b>
        <LastCall run={t.run} now={now} />
        <time>{clockMs(now() - t.run.startedAt)}</time>
      </header>
      <div className="snd-frame">
        <Channels t={t} players={players} reactions={reactions} />
      </div>
      {latest && (
        <VerdictMoment
          key={fresh}
          size="tv"
          outcome="reveal"
          title={`${who?.name ?? 'Someone'} is in`}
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
  const t = tableView as SoundingsTableView;
  useTick();
  return (
    <div className="snd snd--phone snd-watch">
      <header className="snd-head">
        <b>Watching</b>
        <LastCall run={t.run} now={now} />
        <time>{clockMs(now() - t.run.startedAt)}</time>
      </header>
      <div className="snd-frame">
        <Channels t={t} players={players as ScreenPlayer[]} reactions={reactions} />
      </div>
    </div>
  );
};
