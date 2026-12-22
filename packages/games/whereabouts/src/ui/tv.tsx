'use client';

import type { Reaction } from '@jackdaw/engine';
import { PlayerReaction, Token, type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import { miText, type WhereaboutsTableView } from '../rules';
import { WorldMap } from './map';
import { Clock, Name, Routes, spotsOf } from './parts';
import './whereabouts.css';

/** The whole map with the name across it; then every route at once, and who came how close. */
function Table({
  t,
  players,
  reactions,
  now,
  tv,
}: {
  t: WhereaboutsTableView;
  players: ScreenPlayer[];
  reactions: Reaction[];
  now: () => number;
  tv?: boolean;
}) {
  const g = t.answer?.guesses;
  const order = [...t.players].sort((a, b) =>
    g ? (g[a]?.km ?? Infinity) - (g[b]?.km ?? Infinity) : t.totals[b]! - t.totals[a]!,
  );
  return (
    <>
      <WorldMap
        label={t.answer ? `${t.question.name} and everyone's pins` : 'Map of the world'}
        inset={
          tv ? ({ w, h }) => ({ l: w * 0.06, r: h * 0.66, t: h * 0.1, b: h * 0.42 }) : undefined
        }
        focus={{
          key: `${t.round}${t.answer ? 'show' : 'ask'}`,
          spots: t.answer ? spotsOf(t.answer) : null,
        }}
      >
        {(p) =>
          t.answer && <Routes p={p} answer={t.answer} players={players} size={tv ? 48 : 28} />
        }
      </WorldMap>
      <header className="wha-ask">
        <p>
          <span>
            {t.round + 1} of {t.count}
          </span>
        </p>
        <Name>{t.question.name}</Name>
        <em>{t.answer?.where ?? t.question.where ?? ''}</em>
        {t.phase === 'ask' && <Clock key={t.until} until={t.until} seconds={t.seconds} now={now} />}
      </header>
      <ol className="wha-table" aria-label={g ? 'Closest first' : 'Points'}>
        {order.map((id) => {
          const p = players.find((x) => x.id === id);
          const mine = g?.[id];
          return (
            <li key={id} className={!g && t.pinned.includes(id) ? 'is-in' : ''}>
              <span className="wha-table__who">
                {p && <Token avatar={p.avatar} size={tv ? 40 : 26} away={!p.online} />}
                <PlayerReaction reactions={reactions} playerId={id} />
              </span>
              <b>{p?.name ?? 'Someone'}</b>
              <span>
                {g ? (mine ? miText(mine.km) : 'No pin') : t.pinned.includes(id) ? 'In' : ''}
              </span>
              <strong>{g ? `+${mine?.points ?? 0}` : t.totals[id]!.toLocaleString('en-US')}</strong>
            </li>
          );
        })}
      </ol>
    </>
  );
}

export const TvScreen: GameUi['TvScreen'] = ({ tableView, players, reactions, now }) => (
  <div className="wha wha-tv">
    <Table
      t={tableView as WhereaboutsTableView}
      players={players as ScreenPlayer[]}
      reactions={reactions}
      now={now}
      tv
    />
  </div>
);

export const WatchScreen: NonNullable<GameUi['WatchScreen']> = ({
  tableView,
  players,
  reactions,
  now,
}) => (
  <div className="wha wha--phone wha-watch">
    <Table
      t={tableView as WhereaboutsTableView}
      players={players as ScreenPlayer[]}
      reactions={reactions}
      now={now}
    />
  </div>
);
