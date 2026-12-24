'use client';

import type { GameUi, ScreenPlayer } from '@jackdaw/ui';
import { useEffect, useState } from 'react';
import { isRed, SETS, setOf, shortName, type FishCard } from '../cards';
import {
  declareBlock,
  rivals,
  type FishMove,
  type FishPlayerView,
  type FishReveal,
  type FishTableView,
} from '../rules';
import { TEAM_NAME } from '../teams';
import { DeclareSheet } from './declare';
import {
  CardName,
  cols,
  Creature,
  Floor,
  Hand,
  nameOf,
  Said,
  Seat,
  SetMoment,
  Sets,
  Shell,
  Sides,
} from './parts';
import './fish.css';

/** Whether the table is still looking at the last move, ending on time without a poll. */
function useHold(until: number, now: () => number) {
  const [, wake] = useState(0);
  const left = until - now();
  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => wake((n) => n + 1), left + 30);
    return () => clearTimeout(t);
    // Only a new hold needs a new timer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [until]);
  return left > 0;
}

export const PlayerScreen: GameUi['PlayerScreen'] = ({
  view,
  me,
  sendAction,
  reactions,
  now,
  ...props
}) => {
  const v = view as FishPlayerView;
  const players = props.players as ScreenPlayer[];
  const [card, setCard] = useState<FishCard | null>(null);
  const [to, setTo] = useState<string | null>(null);
  const [laying, setLaying] = useState(false);
  const [busy, setBusy] = useState(false);
  const holding = useHold(v.hold, now);

  const team = v.team[me]!;
  const across = v.ids.filter((id) => v.team[id] !== team);
  const mates = v.ids.filter((id) => id !== me && v.team[id] === team);
  const askable = rivals(v, me);
  const mine = [...new Set(v.hand.map(setOf))].sort((a, b) => a - b);
  const missing = mine.flatMap((i) => SETS[i]!.cards.filter((c) => !v.hand.includes(c)));
  // A pick lasts only while it still makes sense: hands change under it.
  const want = card && missing.includes(card) ? card : null;
  const who = to && askable.includes(to) ? to : askable.length === 1 ? askable[0]! : null;
  const owed = !v.over && v.ask?.owed ? v.ask : null;
  const giving = owed?.to === me ? owed : null;
  const myTurn = !v.over && v.turn === me && !owed;
  const block = declareBlock(v, me);
  const mustLay = (myTurn || v.last) && !block && (!askable.length || !missing.length);
  const gained = v.ask?.hit && !v.ask.owed && v.ask.by === me && !v.declared ? v.ask.card : null;

  const send = async (action: FishMove) => {
    setBusy(true);
    const ok = await sendAction(action);
    setBusy(false);
    return ok;
  };
  const ask = async () => {
    if (want && who && (await send({ type: 'ask', seq: v.seq, to: who, card: want })))
      setCard(null);
  };

  const handOver = () => {
    if (!busy) void send({ type: 'give', seq: v.seq });
  };

  const label = v.over
    ? 'Game over'
    : giving
      ? `Give ${nameOf(players, giving.by)} the ${shortName(giving.card)}`
      : owed
        ? `${nameOf(players, owed.to)} is handing it over`
        : !v.hand.length
          ? 'Out of cards. Your team plays on'
          : mustLay
            ? 'No one to ask. Declare a set'
            : !myTurn
              ? `${nameOf(players, v.turn)} is asking`
              : want && who
                ? `Ask ${nameOf(players, who)} for the ${shortName(want)}`
                : want
                  ? 'Pick who to ask'
                  : 'Pick a card to ask for';

  return (
    <Shell kind="play" rows={mine.length}>
      <Floor sets={v.sets} mine={team}>
        <Hand cards={v.hand} gained={gained} asked={giving?.card ?? null} onGive={handOver} />
      </Floor>
      <Sets sets={v.sets} />
      <div className="fsh-rivals" style={cols(across.length)} role="group" aria-label="Other team">
        {across.map((id) => (
          <Seat
            key={id}
            v={v}
            id={id}
            players={players}
            reactions={reactions}
            size={30}
            picked={who === id && Boolean(want)}
            onPick={() => setTo(id)}
          />
        ))}
      </div>
      <Said v={v} players={players} me={me} />
      <div className="fsh-tray" role="group" aria-label="Your cards, by set">
        {mine.map((i) => (
          <div key={i} className="fsh-tray__set" role="group" aria-label={SETS[i]!.name}>
            <Creature set={i} />
            {SETS[i]!.cards.map((c) =>
              v.hand.includes(c) ? (
                <span
                  key={c}
                  className={`fsh-card${isRed(c) ? ' is-red' : ''}${gained === c ? ' is-new' : ''}`}
                  role="img"
                  aria-label={`${shortName(c)}, yours`}
                >
                  <CardName card={c} />
                </span>
              ) : (
                <button
                  key={c}
                  type="button"
                  className={`fsh-gap${isRed(c) ? ' is-red' : ''}`}
                  aria-pressed={want === c}
                  aria-label={`Ask for the ${shortName(c)}`}
                  onClick={() => setCard(want === c ? null : c)}
                >
                  <CardName card={c} />
                </button>
              ),
            )}
          </div>
        ))}
      </div>
      <div className="fsh-mates" role="group" aria-label="Your team">
        <span>With you</span>
        {mates.map((id) => (
          <Seat key={id} v={v} id={id} players={players} reactions={reactions} size={24} />
        ))}
      </div>
      <div className="fsh-act">
        <button
          type="button"
          className={`fsh-btn${myTurn || giving ? ' is-mine' : ''}${giving ? ' is-give' : ''}`}
          disabled={busy || (!giving && !mustLay && (!myTurn || holding || !want || !who))}
          onClick={() => (giving ? handOver() : mustLay ? setLaying(true) : void ask())}
        >
          {label}
        </button>
        <button
          type="button"
          className="fsh-btn fsh-btn--line"
          disabled={Boolean(block) || busy}
          title={block ?? undefined}
          onClick={() => setLaying(true)}
        >
          Declare
        </button>
      </div>
      {laying && !block && (
        <DeclareSheet
          v={v}
          players={players}
          busy={busy}
          onClose={() => setLaying(false)}
          onLay={async (set, held) => {
            if (await send({ type: 'declare', set, held })) setLaying(false);
          }}
        />
      )}
      <SetMoment v={v} players={players} me={me} />
    </Shell>
  );
};

export const WatchScreen: NonNullable<GameUi['WatchScreen']> = ({
  tableView,
  players,
  reactions,
}) => {
  const v = tableView as FishTableView;
  const ps = players as ScreenPlayer[];
  return (
    <Shell kind="watch">
      <Floor sets={v.sets} />
      <Sets sets={v.sets} />
      <Said v={v} players={ps} />
      <Sides v={v} players={ps} reactions={reactions} size={34} />
      <SetMoment v={v} players={ps} />
    </Shell>
  );
};

export const TvScreen: GameUi['TvScreen'] = ({ tableView, reactions, ...props }) => {
  const v = tableView as FishTableView;
  const players = props.players as ScreenPlayer[];
  return (
    <Shell kind="tv">
      <Floor sets={v.sets} />
      <Said v={v} players={players} />
      <Sets sets={v.sets} />
      <Sides v={v} players={players} reactions={reactions} size={52} />
      <SetMoment v={v} players={players} tv />
    </Shell>
  );
};

function Finished({ rv, players, tv }: { rv: FishReveal; players: ScreenPlayer[]; tv?: boolean }) {
  return (
    <div className={`fsh fsh-end${tv ? ' fsh-end--tv' : ''}`}>
      <ul aria-label="Who won each set">
        {SETS.map((s, i) => {
          const l = rv.laid.find((x) => x.set === i);
          return (
            <li key={i} className={l ? `is-${l.team}` : ''}>
              <Creature set={i} />
              <span>
                <b>{s.name}</b>
                <small>
                  {l
                    ? `${TEAM_NAME[l.team]}${l.right ? `, by ${nameOf(players, l.by)}` : `, from ${nameOf(players, l.by)}’s slip`}`
                    : 'Never declared'}
                </small>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
export const Reveal: NonNullable<GameUi['Reveal']> = ({ result, players }) => (
  <Finished rv={result.reveal as FishReveal} players={players} />
);
export const TvReveal: NonNullable<GameUi['TvReveal']> = ({ result, players }) => (
  <Finished rv={result.reveal as FishReveal} players={players} tv />
);
