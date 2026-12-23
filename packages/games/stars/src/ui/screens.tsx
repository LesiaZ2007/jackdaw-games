'use client';

import { useState } from 'react';
import { Token, useTheme, type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import { reachableMoves } from '../board';
import type { StarsAction, StarsPlayerView, StarsTableView } from '../rules';
import { StarBoard } from './star-board';
import { StoneBadge, stoneOf } from './stones';
import './stars.css';

function PlayersStrip({
  t,
  players,
  me,
  tv,
}: {
  t: StarsTableView;
  players: ScreenPlayer[];
  me?: string;
  tv?: boolean;
}) {
  const byId = new Map(players.map((p) => [p.id, p]));
  return (
    <ol className={tv ? 'strmq-tv__seats' : 'strmq-seats'} aria-label="Players">
      {t.players.map((id, seat) => {
        const p = byId.get(id);
        const home = t.inHome[id] ?? 0;
        const isTurn = t.turn === id;
        return (
          <li
            key={id}
            className={`${tv ? 'strmq-tv__seat' : 'strmq-seat'}${isTurn ? ' is-turn' : ''}${id === me ? ' is-me' : ''}`}
          >
            {p && <Token avatar={p.avatar} size={tv ? 40 : 22} away={p.online === false} />}
            <span className={tv ? 'strmq-tv__name' : 'strmq-seat__name'}>
              {id === me ? 'You' : (p?.name ?? stoneOf(seat).name)}
            </span>
            <StoneBadge seat={seat} size={tv ? 34 : 22} active={isTurn} />
            <span className={tv ? 'strmq-tv__count' : 'strmq-seat__count'}>{home} of 10 home</span>
          </li>
        );
      })}
    </ol>
  );
}

export const PlayerScreen: GameUi['PlayerScreen'] = ({ view, players, sendAction }) => {
  const v = view as StarsPlayerView;
  const look = useTheme();
  const roster = players as ScreenPlayer[];
  const [selected, setSelected] = useState<number | null>(null);
  const [staged, setStaged] = useState<number | null>(null);
  const [seenTurn, setSeenTurn] = useState<string>(`${v.lastMove?.seq ?? 0}:${v.turn}`);

  const turnKey = `${v.lastMove?.seq ?? 0}:${v.turn}`;
  if (seenTurn !== turnKey) {
    setSeenTurn(turnKey);
    setSelected(null);
    setStaged(null);
  }

  const byId = new Map(roster.map((p) => [p.id, p]));
  const names = Object.fromEntries(roster.map((p) => [p.id, p.name]));
  const name = (id: string) => (id === v.me ? 'You' : (byId.get(id)?.name ?? 'Someone'));

  // The stone stays put until the table answers, so a failed send loses nothing.
  const [busy, setBusy] = useState(false);
  const confirmMove = async () => {
    if (selected === null || staged === null || !v.canMove || busy) return;
    const from = selected;
    const to = staged;
    setBusy(true);
    const ok = await sendAction({ type: 'move', from, to } satisfies StarsAction);
    setBusy(false);
    if (!ok) return;
    setSelected(null);
    setStaged(null);
  };

  const handleTap = (idx: number) => {
    if (!v.canMove || busy) return;
    const occ = v.board[idx] ?? -1;
    if (occ === v.mySeat) {
      setSelected(idx === selected ? null : idx);
      setStaged(null);
      return;
    }
    if (selected !== null) {
      const reach = reachableMoves(v.board, selected);
      if (reach.has(idx)) {
        if (staged === idx) {
          void confirmMove();
        } else {
          setStaged(idx);
        }
      }
    }
  };

  const statusText = v.winners.length
    ? `${name(v.winners[0]!)} reached home!`
    : !v.canMove
      ? `${name(v.turn ?? '')} to move`
      : staged !== null
        ? 'Tap Move it to confirm.'
        : selected !== null
          ? 'Tap a lit hole to choose destination'
          : 'Your turn. Tap one of your stones.';

  const ready = v.canMove && selected !== null && staged !== null;

  return (
    <div className="strmq strmq--phone" data-look={look}>
      {/* Live status line replaces the repeated game title */}
      <header className="strmq-head" role="status">
        <span className="strmq-head__status">{statusText}</span>
      </header>

      <div className="strmq-main">
        <div className="strmq-stage">
          <StarBoard
            board={v.board}
            homePoints={v.homePoints}
            targetPoints={v.targetPoints}
            winners={v.winners}
            players={v.players}
            names={names}
            mySeat={v.mySeat}
            interactive={v.canMove}
            selected={v.canMove ? selected : null}
            staged={v.canMove ? staged : null}
            lastMove={v.lastMove}
            onHoleTap={handleTap}
          />
        </div>

        <aside className="strmq-side">
          <PlayersStrip t={v} players={roster} me={v.me} />

          <div className="strmq-actions">
            {selected !== null && (
              <button
                type="button"
                className="strmq-btn strmq-btn--ghost"
                onClick={() => {
                  setSelected(null);
                  setStaged(null);
                }}
              >
                Cancel
              </button>
            )}
            <button
              type="button"
              className="strmq-btn strmq-btn--go"
              disabled={!ready}
              onClick={() => void confirmMove()}
            >
              {ready ? 'Move it' : v.winners.length ? 'Finished' : 'Pick a stone'}
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
};

export const TvScreen: GameUi['TvScreen'] = ({ tableView, players }) => {
  const t = tableView as StarsTableView;
  const look = useTheme();
  const roster = players as ScreenPlayer[];
  const byId = new Map(roster.map((p) => [p.id, p]));
  const names = Object.fromEntries(roster.map((p) => [p.id, p.name]));
  const name = (id: string) => byId.get(id)?.name ?? 'Someone';
  const lastText = t.lastMove
    ? t.lastMove.hops > 1
      ? `${name(t.lastMove.playerId)} chained ${t.lastMove.hops} hops`
      : t.lastMove.hops === 1
        ? `${name(t.lastMove.playerId)} hopped over a stone`
        : `${name(t.lastMove.playerId)} stepped forward`
    : 'Waiting for the opening move';

  return (
    <div className="strmq strmq--tv" data-look={look}>
      <div className="strmq-tv__board">
        <StarBoard
          board={t.board}
          homePoints={t.homePoints}
          targetPoints={t.targetPoints}
          winners={t.winners}
          players={t.players}
          names={names}
          mySeat={-1}
          interactive={false}
          selected={null}
          staged={null}
          lastMove={t.lastMove}
        />
      </div>

      <aside className="strmq-tv__side">
        <header>
          <p className="strmq-tv__kicker">Round {t.round}</p>
          <p className="strmq-tv__turn">
            {t.winners.length ? `${name(t.winners[0]!)} won!` : `${name(t.turn ?? '')} to move`}
          </p>
        </header>

        <p className="strmq-tv__note">{lastText}</p>

        <PlayersStrip t={t} players={roster} tv />
      </aside>
    </div>
  );
};
