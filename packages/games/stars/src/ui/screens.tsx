'use client';

import { useState } from 'react';
import type { GameUi, ScreenPlayer } from '@jackdaw/ui';
import { reachableMoves } from '../board';
import type { StarsAction, StarsPlayerView, StarsTableView } from '../rules';
import { Star } from './star';
import './stars.css';

export const PlayerScreen: GameUi['PlayerScreen'] = ({ view, players, sendAction }) => {
  const v = view as StarsPlayerView;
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

  const handleTap = (idx: number, dragged?: number) => {
    if (!v.canMove || busy) return;
    // Dragged from one hole to another: that's the stone, and where it's to go.
    if (dragged !== undefined && v.board[dragged] === v.mySeat) {
      if (reachableMoves(v.board, dragged).has(idx)) {
        setSelected(dragged);
        setStaged(idx);
      }
      return;
    }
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
          ? 'Tap a marked hole to go there.'
          : 'Your turn. Tap one of your stones.';

  const ready = v.canMove && selected !== null && staged !== null;

  return (
    <div className="strmq strmq--hand">
      <Star
        t={v}
        players={roster}
        me={v.me}
        selected={v.canMove ? selected : null}
        staged={v.canMove ? staged : null}
        onTap={v.canMove ? handleTap : undefined}
      >
        <p className="strmq-say" role="status">
          {statusText}
        </p>
      </Star>
      <div className="strmq-actions">
        {selected !== null && (
          <button
            type="button"
            className="strmq-btn strmq-btn--quiet"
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
          className="strmq-btn"
          disabled={!ready}
          onClick={() => void confirmMove()}
        >
          {ready ? 'Move it' : v.winners.length ? 'Finished' : 'Pick a stone'}
        </button>
      </div>
    </div>
  );
};

export const TvScreen: GameUi['TvScreen'] = ({ tableView, players }) => {
  const t = tableView as StarsTableView;
  const roster = players as ScreenPlayer[];
  const byId = new Map(roster.map((p) => [p.id, p]));
  const name = (id: string) => byId.get(id)?.name ?? 'Someone';
  const lastText = t.lastMove
    ? t.lastMove.hops > 1
      ? `${name(t.lastMove.playerId)} chained ${t.lastMove.hops} hops`
      : t.lastMove.hops === 1
        ? `${name(t.lastMove.playerId)} hopped over a stone`
        : `${name(t.lastMove.playerId)} stepped forward`
    : 'Waiting for the opening move';

  return (
    <div className="strmq strmq--tv">
      <Star t={t} players={roster} size="tv">
        <div className="strmq-say">
          <p>
            {t.winners.length ? `${name(t.winners[0]!)} won!` : `${name(t.turn ?? '')} to move`}
          </p>
          <small>{lastText}</small>
        </div>
      </Star>
    </div>
  );
};
