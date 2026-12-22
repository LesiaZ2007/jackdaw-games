'use client';

import { useState } from 'react';
import type { Reaction } from '@jackdaw/engine';
import { useMoment, VerdictMoment, type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import { moves, type TrapAction, type TrapState } from '../rules';
import { GardenBoard, legalTargets, nameOf, Players, RoundLedger } from './parts';
import './trapcat.css';

function RoundMoment({
  v,
  players,
  me,
  tv,
}: {
  v: TrapState;
  players: ScreenPlayer[];
  me?: string;
  tv?: boolean;
}) {
  const [fresh, dismiss] = useMoment(v.log.length);
  const r = fresh ? v.log[fresh - 1] : undefined;
  if (!r || v.done) return null;
  const won = me ? r.winners.includes(me) : false;
  return (
    <VerdictMoment
      key={fresh}
      size={tv ? 'tv' : undefined}
      outcome={me ? (won ? 'win' : 'loss') : 'reveal'}
      title={r.escaped ? 'The cat escaped!' : 'Trapped!'}
      detail={
        r.escaped
          ? `${nameOf(players, r.keeper, me)} slipped out after ${r.moves} ${r.moves === 1 ? 'stone' : 'stones'}`
          : `${nameOf(players, r.by, me)} closed the last way out after ${r.moves} ${r.moves === 1 ? 'stone' : 'stones'}`
      }
      avatar={players.find((p) => p.id === (r.escaped ? r.keeper : r.by))?.avatar}
      ms={3000}
      onDone={dismiss}
    />
  );
}

function Scene({
  v,
  me,
  players,
  reactions,
  send,
  tv = false,
}: {
  v: TrapState;
  me?: string;
  players: ScreenPlayer[];
  reactions: Reaction[];
  send?: (a: TrapAction) => Promise<boolean>;
  tv?: boolean;
}) {
  const [pick, setPick] = useState<{ ply: number; at: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const together = v.options.mode === 'together';
  const paused = v.until !== null;
  const myTurn = !tv && me === v.turn && !v.done && !paused;
  const isCatTurn = v.keeper !== null && v.turn === v.keeper;
  const legal = myTurn && !busy ? legalTargets(v, isCatTurn) : [];
  const staged = myTurn && pick?.ply === v.ply && legal.includes(pick.at) ? pick.at : null;
  const lastRound = v.log.at(-1);

  const heading = together
    ? 'Together'
    : `Round ${Math.min(v.log.length + 1, v.ids.length)} of ${v.ids.length}`;
  const wallCount = moves(v);
  const say =
    paused && lastRound
      ? lastRound.escaped
        ? `${nameOf(players, lastRound.keeper, me)} escaped! Next round soon.`
        : `Trapped in ${lastRound.moves} ${lastRound.moves === 1 ? 'stone' : 'stones'}! Next round soon.`
      : myTurn
        ? staged !== null
          ? isCatTurn
            ? 'Tap Move here to step onto the marked tile.'
            : 'Tap Place it to block the marked tile.'
          : isCatTurn
            ? 'You are the cat. Pick a neighboring tile.'
            : 'Tap near an open tile to place a stone.'
        : `${nameOf(players, v.turn, me)} ${isCatTurn ? 'is moving the cat.' : 'is placing a stone.'}`;

  async function confirm() {
    if (!send || !myTurn || staged === null || busy) return;
    setBusy(true);
    try {
      await send({ type: isCatTurn ? 'move' : 'place', at: staged, ply: v.ply });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={`trpgt trpgt-scene${tv ? ' trpgt-tv' : ''}`}>
      <aside className="trpgt-side">
        <header className="trpgt-head">
          <b>{heading}</b>
          <span className="trpgt-meta">
            {wallCount} {wallCount === 1 ? 'stone' : 'stones'} · {v.trail.length - 1}{' '}
            {v.trail.length - 1 === 1 ? 'step' : 'steps'}
          </span>
        </header>
        <Players v={v} players={players} me={me} reactions={reactions} tv={tv} />
      </aside>

      <div className="trpgt-field">
        <GardenBoard
          v={v}
          staged={staged}
          legal={legal}
          isCatTurn={isCatTurn}
          onPick={myTurn && !busy ? (at) => setPick({ ply: v.ply, at }) : undefined}
        />
      </div>

      <footer className="trpgt-deck">
        <p role="status" className="trpgt-say" data-paused={paused}>
          {say}
        </p>
        {!tv && (
          <div className="trpgt-acts">
            <button
              type="button"
              className="trpgt-confirm"
              data-ready={staged !== null && myTurn && !busy}
              disabled={!myTurn || staged === null || busy}
              onClick={confirm}
            >
              {isCatTurn ? 'Move here' : 'Place it'}
            </button>
          </div>
        )}
      </footer>

      <RoundMoment v={v} players={players} me={me} tv={tv} />
    </div>
  );
}

export const PlayerScreen: GameUi['PlayerScreen'] = ({
  view,
  players,
  me,
  sendAction,
  reactions,
}) => (
  <Scene
    v={view as TrapState}
    players={players as ScreenPlayer[]}
    me={me}
    reactions={reactions}
    send={sendAction}
  />
);

export const TvScreen: GameUi['TvScreen'] = ({ tableView, players, reactions }) => (
  <Scene tv v={tableView as TrapState} players={players as ScreenPlayer[]} reactions={reactions} />
);

function End({
  v,
  players,
  me,
  tv,
}: {
  v: TrapState;
  players: ScreenPlayer[];
  me?: string;
  tv?: boolean;
}) {
  const last = v.log.at(-1);
  return (
    <div className={`trpgt trpgt-end${tv ? ' trpgt-tv' : ''}`}>
      <header className="trpgt-end__head">
        <b>{last?.escaped ? 'The cat escaped' : 'The cat is trapped'}</b>
        <span>
          {moves(v)} {moves(v) === 1 ? 'stone' : 'stones'} · {v.trail.length - 1}{' '}
          {v.trail.length - 1 === 1 ? 'step' : 'steps'}
        </span>
      </header>
      <div className="trpgt-end__board">
        <GardenBoard v={v} staged={null} legal={[]} />
      </div>
      <div className="trpgt-end__summary">
        <RoundLedger v={v} players={players} me={me} tv={tv} />
      </div>
    </div>
  );
}

export const Reveal: NonNullable<GameUi['Reveal']> = ({ result, players, me }) => (
  <End v={result.reveal as TrapState} players={players} me={me ?? undefined} />
);

export const TvReveal: NonNullable<GameUi['TvReveal']> = ({ result, players }) => (
  <End tv v={result.reveal as TrapState} players={players} />
);
