'use client';

import { useState } from 'react';
import { Token, useMoment, VerdictMoment, type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import { ROLLS, type YachtAction, type YachtView } from '../rules';
import { HOW, NAMES, openBoxes, worth, type Box } from '../score';
import { Log, nameOf, Page, Regatta, Tray } from './parts';
import './yacht.css';

/** Five of a kind, for everyone to see. */
function YachtMoment({
  v,
  players,
  me,
  tv,
}: {
  v: YachtView;
  players: ScreenPlayer[];
  me?: string;
  tv?: boolean;
}) {
  const yachts = v.log.filter((e) => e.points >= 50 && e.box === 'yacht');
  const [fresh, dismiss] = useMoment(yachts.length);
  const e = fresh ? yachts[fresh - 1] : undefined;
  if (!e) return null;
  return (
    <VerdictMoment
      key={fresh}
      size={tv ? 'tv' : undefined}
      outcome={e.id === me ? 'win' : 'reveal'}
      title="Yacht!"
      detail={`${nameOf(players, e.id, me)} rolled five ${NAMES[(['ones', 'twos', 'threes', 'fours', 'fives', 'sixes'] as const)[e.dice[0]! - 1]!].toLowerCase()}`}
      avatar={players.find((p) => p.id === e.id)?.avatar}
      ms={2400}
      onDone={dismiss}
    />
  );
}

export const PlayerScreen: GameUi['PlayerScreen'] = ({
  view,
  me,
  sendAction,
  reactions,
  ...props
}) => {
  const v = view as YachtView;
  const players = props.players as ScreenPlayer[];
  const mine = v.up.includes(me);
  const cup = v.cups[me]!;
  const turn = `${v.round}:${mine}:${cup.rolls}`;

  const [held, setHeld] = useState<{ turn: string; at: number[] }>({ turn, at: cup.kept });
  const [pick, setPick] = useState<{ turn: string; box: Box } | null>(null);
  const [busy, setBusy] = useState(false);
  const [look, setLook] = useState<string | null>(null);
  const holding = held.turn === turn ? held.at : cup.kept;
  const chosen = pick?.turn === turn ? pick.box : null;

  // In turns, everyone watches the dice of whoever is up.
  const roller = mine || v.options.pace === 'together' ? me : v.up[0]!;
  const shown = v.cups[roller]!;
  const page = look ?? (mine ? me : roller);
  const rolled = mine && cup.rolls > 0;
  const left = ROLLS - cup.rolls;
  const offers = rolled
    ? Object.fromEntries(openBoxes(v.cards[me]!).map((b) => [b, worth(b, cup.dice)]))
    : undefined;

  const send = async (a: YachtAction) => {
    if (busy) return;
    setBusy(true);
    await sendAction(a);
    setBusy(false);
  };
  const roll = () => {
    setLook(null);
    navigator.vibrate?.([12, 30, 12]);
    void send({ type: 'roll', round: v.round, after: cup.rolls, keep: rolled ? holding : [] });
  };
  const hold = (i: number) =>
    setHeld({
      turn,
      at: holding.includes(i) ? holding.filter((x) => x !== i) : [...holding, i],
    });
  const others = v.up.filter((id) => id !== me);
  const say = mine
    ? chosen
      ? `${HOW[chosen]}`
      : rolled
        ? left
          ? 'Tap dice to hold them, or fill a box.'
          : 'Last roll. Fill a box.'
        : 'Your turn.'
    : v.options.pace === 'together'
      ? `Waiting for ${others.length > 2 ? `${others.length} players` : others.map((id) => nameOf(players, id)).join(' and ')}`
      : `${nameOf(players, roller)} ${shown.rolls ? `rolled ${shown.rolls} of ${ROLLS}` : 'is up'}`;

  return (
    <div className="ychsl ychsl--play">
      <Regatta v={v} players={players} reactions={reactions} me={me} token={18} />
      <div className="ychsl-crew" role="group" aria-label="Scores">
        {v.ids.map((id) => {
          const p = players.find((x) => x.id === id);
          return (
            <button
              key={id}
              type="button"
              className={v.up.includes(id) ? 'is-up' : ''}
              aria-pressed={page === id}
              aria-label={`${nameOf(players, id, me)}, ${v.totals[id]}. Show card`}
              onClick={() => setLook(id === page || (id === me && mine) ? null : id)}
            >
              {p && <Token avatar={p.avatar} size={26} away={p.online === false} />}
              <b>{v.totals[id]}</b>
            </button>
          );
        })}
      </div>
      <div className="ychsl-book">
        <Page
          v={v}
          id={page}
          offers={page === me ? offers : undefined}
          pick={chosen}
          onPick={(box) => setPick({ turn, box })}
        />
      </div>
      <div className="ychsl-wide">
        <Log v={v} players={players} me={me} />
      </div>
      <div className="ychsl-deck">
        <p role="status">{say}</p>
        <Tray
          key={roller}
          cup={shown}
          held={mine ? (rolled ? holding : []) : shown.kept}
          onHold={rolled && left ? hold : undefined}
          stale={!shown.rolls}
        />
        <div className="ychsl-acts">
          <button
            type="button"
            className={chosen || !left ? '' : 'is-main'}
            disabled={!mine || !left || busy || (rolled && holding.length === 5)}
            onClick={roll}
          >
            {rolled ? 'Roll again' : 'Roll'}
            <span className="ychsl-left" role="img" aria-label={`${mine ? left : 0} rolls left`}>
              {[0, 1, 2].map((i) => (
                <i key={i} className={mine && i < left ? 'is-on' : ''} />
              ))}
            </span>
          </button>
          <button
            type="button"
            className={chosen || (rolled && !left) ? 'is-main' : ''}
            disabled={!chosen || busy}
            onClick={() => chosen && void send({ type: 'score', round: v.round, box: chosen })}
          >
            {chosen ? `Write ${worth(chosen, cup.dice)}` : 'Pick a box'}
          </button>
        </div>
      </div>
      <YachtMoment v={v} players={players} me={me} />
    </div>
  );
};

export const TvScreen: GameUi['TvScreen'] = ({ tableView, reactions, ...props }) => {
  const v = tableView as YachtView;
  const players = props.players as ScreenPlayer[];
  const together = v.options.pace === 'together';
  const roller = v.up[0] ?? v.ids[0]!;
  const cup = v.cups[roller]!;
  const last = v.log.at(-1);
  return (
    <div className="ychsl ychsl-tv">
      <Regatta v={v} players={players} reactions={reactions} token={44} labels />
      <div className="ychsl-tv__low">
        <section>
          {together ? (
            <ul className="ychsl-cups">
              {v.ids.map((id) => (
                <li key={id} className={v.up.includes(id) ? '' : 'is-in'}>
                  <span>{nameOf(players, id)}</span>
                  <Tray cup={v.cups[id]!} held={v.cups[id]!.kept} stale={!v.up.includes(id)} />
                </li>
              ))}
            </ul>
          ) : (
            <>
              <h2>{nameOf(players, roller)}</h2>
              <p>{cup.rolls ? `Roll ${cup.rolls} of ${ROLLS}` : 'Picking up the dice'}</p>
              <Tray key={roller} cup={cup} held={cup.kept} stale={!cup.rolls} />
              <p className="ychsl-tv__last">
                {last &&
                  `${nameOf(players, last.id)} ${last.points ? `wrote ${last.points} in` : 'crossed out'} ${NAMES[last.box]}`}
              </p>
            </>
          )}
        </section>
        <Log v={v} players={players} />
      </div>
      <YachtMoment v={v} players={players} tv />
    </div>
  );
};

export const Reveal: NonNullable<GameUi['Reveal']> = ({ result, players, me }) => (
  <div className="ychsl ychsl-end">
    <Log v={result.reveal as YachtView} players={players} me={me ?? undefined} final />
  </div>
);
export const TvReveal: NonNullable<GameUi['TvReveal']> = ({ result, players }) => (
  <div className="ychsl ychsl-end is-tv">
    <Log v={result.reveal as YachtView} players={players} final />
  </div>
);
