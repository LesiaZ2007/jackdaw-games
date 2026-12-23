'use client';

import { useState } from 'react';
import { Token, useTheme, type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import type { SnakesAction, SnakesPlayerView, SnakesTableView } from '../rules';
import { Board } from './board';
import { DieFace } from './tokens';
import './snakes.css';

function describeStatus(
  t: SnakesTableView,
  name: (id: string) => string,
  me?: string,
): { main: string; moral?: string; tone?: 'ladder' | 'snake' } {
  if (t.winners.length) {
    return { main: `${name(t.winners[0]!)} reached 100 and won!` };
  }
  const m = t.lastMove;
  if (!m) {
    return {
      main: t.turn === me ? 'Your turn. Roll to start.' : `${name(t.turn ?? '')} to roll`,
    };
  }
  const again = m.again ? ' · rolls again' : '';
  if (m.jump) {
    const verb = m.jump.kind === 'ladder' ? 'climbs' : 'slides down';
    return {
      main: `${name(m.playerId)} rolled ${m.die} and ${verb} ${m.jump.label} (${m.jump.from}→${m.jump.to})${again}`,
      moral: m.jump.note,
      tone: m.jump.kind,
    };
  }
  if (m.bounce) {
    return { main: `${name(m.playerId)} rolled ${m.die}, bounced to ${m.landed}${again}` };
  }
  return {
    main: `${name(m.playerId)} rolled ${m.die} to ${m.landed}${again}`,
  };
}

function PlayerList({
  t,
  players,
  me,
}: {
  t: SnakesTableView;
  players: ScreenPlayer[];
  me?: string;
}) {
  const byId = new Map(players.map((p) => [p.id, p]));
  return (
    <ol className="snkpt-seats" aria-label="Players">
      {t.players.map((id) => {
        const p = byId.get(id);
        const sq = t.positions[id] ?? 0;
        const isTurn = t.turn === id;
        return (
          <li
            key={id}
            className={`snkpt-seat${isTurn ? ' is-turn' : ''}${id === me ? ' is-me' : ''}`}
          >
            {p && <Token avatar={p.avatar} size={24} away={p.online === false} />}
            <span className="snkpt-seat__name">{id === me ? 'You' : (p?.name ?? 'Player')}</span>
            <span className="snkpt-seat__sq">{sq === 0 ? 'Start' : sq}</span>
          </li>
        );
      })}
    </ol>
  );
}

export const PlayerScreen: GameUi['PlayerScreen'] = ({ view, players, sendAction }) => {
  const v = view as SnakesPlayerView;
  const look = useTheme();
  const roster = players as ScreenPlayer[];
  const byId = new Map(roster.map((p) => [p.id, p]));
  const name = (id: string) => (id === v.me ? 'You' : (byId.get(id)?.name ?? 'Someone'));
  const status = describeStatus(v, name, v.me);
  const [busy, setBusy] = useState(false);
  const roll = async () => {
    setBusy(true);
    await sendAction({ type: 'roll', seq: v.lastMove?.seq ?? 0 } satisfies SnakesAction);
    setBusy(false);
  };

  return (
    <div className="snkpt snkpt--phone" data-look={look}>
      {/* Single status line replaces repeated title and separate message box */}
      <header className={`snkpt-head${status.tone ? ` is-${status.tone}` : ''}`} role="status">
        <div className="snkpt-head__status">
          <b>{status.main}</b>
          {status.moral && <small>{status.moral}</small>}
        </div>
        {!v.winners.length && v.lastMove && (
          <div className="snkpt-head__turn">{v.canRoll ? 'Your turn' : name(v.turn ?? '')}</div>
        )}
      </header>

      <div className="snkpt-main">
        <div className="snkpt-stage">
          <Board
            players={v.players}
            roster={roster}
            positions={v.positions}
            lastMove={v.lastMove}
            turn={v.turn}
          />
        </div>

        <aside className="snkpt-side">
          <PlayerList t={v} players={roster} me={v.me} />

          <div className="snkpt-action">
            <DieFace value={v.lastMove?.die ?? null} size={58} rollKey={v.lastMove?.seq} />
            <button
              type="button"
              className="snkpt-roll"
              disabled={!v.canRoll || busy}
              onClick={() => void roll()}
            >
              {v.winners.length ? 'Finished' : v.canRoll ? 'Roll die' : 'Waiting…'}
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
};

export const TvScreen: GameUi['TvScreen'] = ({ tableView, players }) => {
  const t = tableView as SnakesTableView;
  const look = useTheme();
  const roster = players as ScreenPlayer[];
  const byId = new Map(roster.map((p) => [p.id, p]));
  const name = (id: string) => byId.get(id)?.name ?? 'Someone';
  const status = describeStatus(t, name);

  return (
    <div className="snkpt snkpt--tv" data-look={look}>
      <div className="snkpt-tv__board">
        <Board
          players={t.players}
          roster={roster}
          positions={t.positions}
          lastMove={t.lastMove}
          turn={t.turn}
        />
      </div>

      <aside className="snkpt-tv__side">
        <header className="snkpt-tv__head">
          <p className="snkpt-tv__kicker">Round {t.round}</p>
          <p className="snkpt-tv__turn">
            {t.winners.length ? `${name(t.winners[0]!)} won!` : `${name(t.turn ?? '')} to roll`}
          </p>
        </header>

        <div className="snkpt-tv__die">
          <DieFace value={t.lastMove?.die ?? null} size={104} rollKey={t.lastMove?.seq} />
          <div className={`snkpt-tv__note${status.tone ? ` is-${status.tone}` : ''}`}>
            <b>{status.main}</b>
            {status.moral && <span>{status.moral}</span>}
          </div>
        </div>

        <ol className="snkpt-tv__seats" aria-label="Players">
          {t.players.map((id) => {
            const p = byId.get(id);
            const sq = t.positions[id] ?? 0;
            const isTurn = t.turn === id;
            return (
              <li key={id} className={`snkpt-tv__seat${isTurn ? ' is-turn' : ''}`}>
                {p && <Token avatar={p.avatar} size={44} away={p.online === false} />}
                <span className="snkpt-tv__name">{p?.name ?? 'Player'}</span>
                <span className="snkpt-tv__sq">{sq === 0 ? 'Start' : sq}</span>
              </li>
            );
          })}
        </ol>
      </aside>
    </div>
  );
};
