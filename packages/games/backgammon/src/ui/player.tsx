'use client';

import { useState } from 'react';
import { Plaque, useTheme, VerdictMoment, type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import { diceLeft, nextSteps, playStep, pool, type Position, type Side, type Step } from '../board';
import type { BackgammonAction, BackgammonPlayerView } from '../rules';
import {
  Clock,
  diceWords,
  endLine,
  lastLine,
  tableStatus,
  useFlights,
  useGameEnd,
  type Name,
} from './parts';
import { flightsFor, locOf, undoing, type Flight, type LocKey } from './places';
import { Room } from './room';
import './backgammon.css';

/**
 * Backgammon in the hand: the board as big as the screen allows, turned on end on a phone held
 * upright, with your home nearest you. On your turn you pick up a checker and set it down on a
 * marked point (or drag it there), one die at a time, with Undo, and send the whole turn with Done.
 */
export const PlayerScreen: GameUi['PlayerScreen'] = ({
  view,
  sendAction,
  now,
  reactions,
  ...props
}) => {
  const v = view as BackgammonPlayerView;
  const look = useTheme();
  const players = props.players as ScreenPlayer[];
  const byId = new Map(players.map((p) => [p.id, p]));
  const name: Name = (id) => byId.get(id)?.name ?? 'Someone';
  const me: Side = v.side ?? 0;
  const foe: Side = me === 0 ? 1 : 0;

  const [draft, setDraft] = useState<Step[]>([]);
  const [picked, setPicked] = useState<number | null>(null);
  const [slide, setSlide] = useState<{ n: number; flights: Flight[] }>({ n: 0, flights: [] });
  const [busy, setBusy] = useState(false);
  // A new roll, a new turn or a new game drops whatever was half played.
  const turnKey = `${v.game}:${v.last?.seq ?? 0}:${v.phase}:${v.toAct ?? ''}`;
  const [tracked, setTracked] = useState(turnKey);
  if (tracked !== turnKey) {
    setTracked(turnKey);
    setDraft([]);
    setPicked(null);
    setSlide({ n: 0, flights: [] });
  }

  const moving = v.side !== null && v.phase === 'move' && v.toAct === v.me && v.dice !== null;
  const dice = v.dice;
  let pos: Position = v.pos;
  if (moving) for (const step of draft) pos = playStep(pos, me, step).pos;
  const options = moving && dice ? nextSteps(v.pos, me, dice, draft) : [];
  const complete = moving && draft.length > 0 && options.length === 0;
  // The bar comes first, so it is picked up for you.
  const from = picked ?? (options.length > 0 && options.every((s) => s.from === 25) ? 25 : null);

  const movable = new Set<LocKey>(options.map((s) => locOf(me, s.from)));
  /** Where the picked checker may go, with the smallest die that takes it there. */
  const targets = new Map<LocKey, number>();
  if (from !== null) {
    for (const s of options.filter((o) => o.from === from).sort((a, b) => a.die - b.die)) {
      const key = locOf(me, s.from - s.die);
      if (!targets.has(key)) targets.set(key, s.die);
    }
  }

  const play = (step: Step) => {
    const next = [...draft, step];
    setDraft(next);
    setSlide((x) => ({ n: x.n + 1, flights: flightsFor(me, [playStep(pos, me, step).played]) }));
    // Keep hold of the checker if it can go on from where it landed.
    const landed = Math.max(0, step.from - step.die);
    const after = dice ? nextSteps(v.pos, me, dice, next) : [];
    setPicked(landed > 0 && after.some((s) => s.from === landed) ? landed : null);
  };
  const onLoc = (key: LocKey, drawn?: LocKey) => {
    // Dragged there: whatever was held before doesn't matter.
    const way = drawn
      ? options
          .filter((s) => locOf(me, s.from) === drawn && locOf(me, s.from - s.die) === key)
          .sort((a, b) => a.die - b.die)[0]
      : undefined;
    if (way) return play(way);
    if (from !== null && targets.has(key)) return play({ from, die: targets.get(key)! });
    const pip = options.find((s) => locOf(me, s.from) === key)?.from;
    if (pip === undefined) return;
    setPicked(picked === pip ? null : pip);
  };
  const undo = () => {
    let at = v.pos;
    for (const step of draft.slice(0, -1)) at = playStep(at, me, step).pos;
    const { played } = playStep(at, me, draft.at(-1)!);
    setDraft(draft.slice(0, -1));
    setSlide((x) => ({ n: x.n + 1, flights: undoing(me, played) }));
    setPicked(null);
  };

  const send = async (action: BackgammonAction) => {
    setBusy(true);
    await sendAction(action);
    setBusy(false);
  };

  const flights = useFlights(v, moving ? me : v.side);
  const [ended, dismissEnd] = useGameEnd(v);

  // The dice on the board: spent ones first, faded.
  let shown: number[] | null = null;
  let spent = 0;
  if (v.phase === 'move' && dice && v.turn !== null) {
    if (moving) {
      const left = diceLeft(dice, draft);
      const all = pool(dice);
      const used = all.slice();
      for (const d of left) used.splice(used.indexOf(d), 1);
      shown = [...used, ...left];
      spent = used.length;
    } else shown = pool(dice);
  }

  const status = (() => {
    if (moving) {
      if (complete) return 'Done?';
      if (options.length === 0) return 'No move';
      return draft.length
        ? `Move ${diceWords(dice)}: ${diceLeft(dice!, draft).join(' ')} left`
        : `Move ${diceWords(dice)}`;
    }
    if (v.phase === 'roll' && v.toAct === v.me)
      return v.canDouble ? 'Roll, or double' : 'Your roll';
    if (v.phase === 'double' && v.toAct === v.me)
      return `${name(v.players[foe])} doubles to ${v.cube * 2}`;
    if (v.phase === 'double') return `Doubled to ${v.cube * 2}`;
    return tableStatus(v, name);
  })();

  const endOutcome = ended
    ? v.side === null
      ? 'reveal'
      : ended.winner === v.me
        ? 'win'
        : 'loss'
    : null;
  const matchOver = ended && v.winner !== null;

  return (
    <div className="bgm bgm--phone" data-look={look}>
      <Room
        t={v}
        players={byId}
        name={name}
        reactions={reactions}
        you={v.side !== null}
        pos={pos}
        viewer={me}
        step={slide.n}
        dice={shown}
        spent={spent}
        flights={moving ? slide.flights : flights.flights}
        flightKey={moving ? `mine${slide.n}` : flights.key}
        hand={
          moving
            ? {
                movable,
                selected: from === null ? null : locOf(me, from),
                targets: new Set(targets.keys()),
                onLoc,
              }
            : undefined
        }
        label={`The board. ${v.pips[me]} pips for you, ${v.pips[foe]} for ${name(v.players[foe])}.`}
      >
        <div className="bgm-say">
          <h2 className="bgm-status">
            {status} <Clock at={v.actBy} now={now} />
          </h2>
          {!(v.toAct === v.me) && (
            <p role="status">
              {v.phase === 'between' && v.lastEnd ? endLine(v.lastEnd) : lastLine(v.last, name)}
            </p>
          )}
        </div>
        <div className="bgm-dock">
          {moving ? (
            <>
              <button
                type="button"
                className="bgm-btn"
                disabled={draft.length === 0 || busy}
                onClick={undo}
              >
                Undo
              </button>
              <Plaque
                go
                disabled={!complete || busy}
                onClick={() => void send({ type: 'move', steps: draft })}
              >
                Done
              </Plaque>
            </>
          ) : v.phase === 'roll' && v.toAct === v.me ? (
            <>
              {v.canDouble && (
                <button
                  type="button"
                  className="bgm-btn bgm-btn--cube"
                  disabled={busy}
                  onClick={() => void send({ type: 'double' })}
                >
                  Double to {v.cube * 2}
                </button>
              )}
              <Plaque go disabled={busy} onClick={() => void send({ type: 'roll' })}>
                Roll
              </Plaque>
            </>
          ) : v.phase === 'double' && v.toAct === v.me ? (
            <>
              <button
                type="button"
                className="bgm-btn"
                disabled={busy}
                onClick={() => void send({ type: 'drop' })}
              >
                Drop, lose {v.cube}
              </button>
              <Plaque go disabled={busy} onClick={() => void send({ type: 'take' })}>
                Take at {v.cube * 2}
              </Plaque>
            </>
          ) : v.phase === 'between' && v.side !== null ? (
            <>
              <Plaque go disabled={busy} onClick={() => void send({ type: 'next' })}>
                Next game
              </Plaque>
            </>
          ) : null}
        </div>
      </Room>

      {ended && endOutcome && (
        <VerdictMoment
          key={`end-${ended.game}`}
          outcome={endOutcome}
          title={
            matchOver
              ? ended.winner === v.me
                ? 'You win the match'
                : `${name(ended.winner)} wins the match`
              : ended.winner === v.me
                ? `You win game ${ended.game}`
                : `${name(ended.winner)} wins game ${ended.game}`
          }
          detail={endLine(ended)}
          onDone={dismissEnd}
        />
      )}
    </div>
  );
};
