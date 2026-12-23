'use client';

import { useState } from 'react';
import type { Reaction } from '@jackdaw/engine';
import { useMoment, VerdictMoment, type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import { matching, names, time, tries, type Flip, type PairsView } from '../rules';
import { Board, Clock, Collection, Gallery } from './parts';
import './pairs.css';

function StreakMoment({
  v,
  players,
  me,
  tv,
}: {
  v: PairsView;
  players: ScreenPlayer[];
  me?: string;
  tv?: boolean;
}) {
  const streaks = v.captures.filter((c) => c.run >= 3);
  const [fresh, dismiss] = useMoment(streaks.length);
  const c = fresh ? streaks[fresh - 1] : undefined;
  if (!c || v.done) return null;
  const who = c.by === me ? 'You' : (players.find((p) => p.id === c.by)?.name ?? 'Player');
  return (
    <VerdictMoment
      key={fresh}
      size={tv ? 'tv' : undefined}
      outcome={c.by === me ? 'win' : 'reveal'}
      title={`${c.run} in a row!`}
      detail={`${who} found the ${names[c.face]!.toLowerCase()} pair`}
      avatar={players.find((p) => p.id === c.by)?.avatar}
      ms={1650}
      onDone={dismiss}
    />
  );
}

function Scene({
  v,
  me,
  players,
  now,
  reactions,
  send,
  tv = false,
}: {
  v: PairsView;
  me?: string;
  players: ScreenPlayer[];
  now: () => number;
  reactions: Reaction[];
  send?: (a: Flip) => Promise<boolean>;
  tv?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const mine = me === v.turn;
  const active = mine && !busy && !v.done && v.until === null;
  const name = players.find((p) => p.id === v.turn)?.name ?? 'Player';
  const hit = matching(v);
  const paused = v.until !== null;
  const message = paused
    ? hit
      ? `${names[v.captures.at(-1)!.face]} pair! ${v.captures.length * 2 === v.cards.length ? 'That was the last one.' : mine ? 'Go again.' : `${name} goes again.`}`
      : 'No match. Remember both.'
    : mine
      ? v.ply % 2
        ? 'Find its twin.'
        : 'Turn over a card.'
      : `${name} to turn ${v.ply % 2 ? 'another card' : 'a card'}.`;

  async function flip(at: number) {
    if (!send || !active) return;
    setBusy(true);
    try {
      await send({ type: 'flip', at, ply: v.ply });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={`cncbs cncbs-scene${tv ? ' cncbs-tv' : ''}`}>
      <aside className="cncbs-side">
        <header className="cncbs-head">
          <b>
            {v.captures.length} / {v.cards.length / 2} pairs
          </b>
          <Clock v={v} now={now} />
        </header>
        <Collection v={v} me={me} players={players} reactions={reactions} tv={tv} />
      </aside>
      <div className="cncbs-board">
        <Board v={v} flip={active ? flip : undefined} />
      </div>
      <div
        role="status"
        key={`${v.ply}-${paused}`}
        data-verdict={paused ? (hit ? 'win' : 'loss') : undefined}
        className="cncbs-say"
      >
        {message}
      </div>
      <StreakMoment v={v} players={players} me={me} tv={tv} />
    </div>
  );
}

export const PlayerScreen: GameUi['PlayerScreen'] = ({
  view,
  players,
  me,
  sendAction,
  now,
  reactions,
}) => (
  <Scene
    v={view as PairsView}
    players={players as ScreenPlayer[]}
    me={me}
    send={sendAction}
    now={now}
    reactions={reactions}
  />
);

export const TvScreen: GameUi['TvScreen'] = ({ tableView, players, reactions, now }) => (
  <Scene
    tv
    v={tableView as PairsView}
    players={players as ScreenPlayer[]}
    now={now}
    reactions={reactions}
  />
);

function End({
  v,
  players,
  me,
  tv,
}: {
  v: PairsView;
  players: ScreenPlayer[];
  me?: string;
  tv?: boolean;
}) {
  const n = tries(v);
  const elapsed = v.started === null ? 0 : v.last - v.started;
  return (
    <div className={`cncbs cncbs-end${tv ? ' cncbs-tv' : ''}`}>
      <header className="cncbs-end__head">
        <b>The bestiary</b>
        <span>
          {n} {n === 1 ? 'try' : 'tries'} · {time(elapsed)}
        </span>
      </header>
      <Gallery v={v} />
      <Collection v={v} players={players} me={me} tv={tv} final />
    </div>
  );
}

export const Reveal: NonNullable<GameUi['Reveal']> = ({ result, players, me }) => (
  <End v={result.reveal as PairsView} players={players} me={me ?? undefined} />
);

export const TvReveal: NonNullable<GameUi['TvReveal']> = ({ result, players }) => (
  <End tv v={result.reveal as PairsView} players={players} />
);
