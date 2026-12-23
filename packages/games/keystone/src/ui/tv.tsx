'use client';

import type { CSSProperties } from 'react';
import type { Reaction } from '@jackdaw/engine';
import { PlayerReaction, Token, type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import type { KeystoneTableView } from '../rules';
import { Arch, Clock, inOrder } from './parts';
import './keystone.css';

/** Bricks laid in courses, the bottom course first. */
function courses(bricks: number[], wide: number): number[][] {
  const out: number[][] = [];
  for (let i = 0; i < bricks.length; i += wide) out.push(bricks.slice(i, i + wide));
  return out;
}

/** The arch with the clock in its doorway, and everyone's wall going up beside it. */
function Table({
  t,
  players,
  reactions,
  now,
  tv,
}: {
  t: KeystoneTableView;
  players: ScreenPlayer[];
  reactions: Reaction[];
  now: () => number;
  tv?: boolean;
}) {
  const wide = t.players.length > 6 ? 2 : 3;
  const tallest = Math.max(8, ...t.players.map((id) => Math.ceil(t.bricks[id]!.length / wide)));
  const top = Math.max(1, ...Object.values(t.points));
  return (
    <>
      <div className="kst-gate">
        <Arch
          letters={inOrder(t.letters)}
          label={`The letters. Every word needs ${t.letters[0]}`}
        />
        <Clock until={t.until} now={now} />
      </div>
      <ol
        className="kst-walls"
        style={{ '--courses': tallest, '--walls': t.players.length } as CSSProperties}
        aria-label="Everyone's walls"
      >
        {t.players.map((id) => {
          const p = players.find((x) => x.id === id);
          return (
            <li key={id} className={t.points[id] === top ? 'is-top' : ''}>
              <div className="kst-stack" aria-hidden>
                {courses(t.bricks[id]!, wide).map((row, r) => (
                  <div key={r}>
                    {row.map((n, i) => (
                      <i
                        key={i}
                        style={{ flexGrow: n }}
                        className={t.sevens[id]!.includes(r * wide + i) ? 'is-long' : ''}
                      />
                    ))}
                  </div>
                ))}
              </div>
              <p>
                <strong>{t.points[id]}</strong>
                <span className="kst-who">
                  {p && <Token avatar={p.avatar} size={tv ? 44 : 26} away={!p.online} />}
                  <PlayerReaction reactions={reactions} playerId={id} />
                </span>
                <b>{p?.name ?? 'Someone'}</b>
              </p>
            </li>
          );
        })}
      </ol>
    </>
  );
}

export const TvScreen: GameUi['TvScreen'] = ({ tableView, players, reactions, now }) => (
  <div className="kst kst-table kst-tv">
    <Table
      t={tableView as KeystoneTableView}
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
  <div className="kst kst-table">
    <Table
      t={tableView as KeystoneTableView}
      players={players as ScreenPlayer[]}
      reactions={reactions}
      now={now}
    />
  </div>
);
