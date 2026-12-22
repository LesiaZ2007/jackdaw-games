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
import { LastCall, place, useTick } from '@jackdaw/race/ui';
import { HULLS, type SoundingsTableView } from '../rules';
import { Ship } from './chart';
import './soundings.css';

/** Everyone's progress channel: sand pulls back as safe squares open, ship follows. */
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
      {t.run.players.map((id) => {
        const p = players.find((x) => x.id === id);
        const { open, of, hits } = t.progress[id]!;
        const done = finished(t.run, id);
        const at = done ? 1 : (boardOf(t.run, id) + open / of) / t.run.count;
        const lost = done ? !t.run.done[id]!.at(-1)!.won : false;
        const lives = Math.max(0, HULLS - hits);
        return (
          <article key={id} className="snd-channel" style={{ '--at': at } as CSSProperties}>
            <span className="snd-channel__sand" aria-hidden="true" />
            <span className="snd-course" aria-hidden="true" />
            <img
              className={`snd-channel__ship${lost ? ' is-sunk' : ''}`}
              src="/games/soundings/ship.webp"
              alt=""
              aria-hidden="true"
            />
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
                  ? lost
                    ? `Lost, ${clockMs(tookOf(t.run, id))}`
                    : `${place(order.indexOf(id))}, ${clockMs(tookOf(t.run, id))}`
                  : `${t.run.count > 1 ? `Board ${boardOf(t.run, id) + 1}/${t.run.count}, ` : ''}${Math.floor((open / of) * 100)}%`}
              </span>
              <span className="snd-lives" role="img" aria-label={`Lives: ${lives} of ${HULLS}`}>
                <span className="snd-hulls">
                  {Array.from({ length: HULLS }, (_, i) => (
                    <Ship key={i} sunk={i >= lives} />
                  ))}
                </span>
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
        <img src="/games/soundings/compass.webp" alt="" aria-hidden="true" />
        <b>Minesweeper · {plural(t.run.count, 'board')}</b>
        <LastCall run={t.run} now={now} />
        <img src="/games/soundings/serpent.webp" alt="" aria-hidden="true" />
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
          title={`${who?.name ?? 'Someone'} finished`}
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
