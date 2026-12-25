'use client';

import {
  OutcomeChip,
  RollingDie,
  Token,
  clockSeconds,
  useCountdown,
  type ScreenPlayer,
} from '@jackdaw/ui';
import { useEffect, useState } from 'react';
import { NEUTRAL, continentsHeld, territoriesOf } from '../board';
import type { MapDef } from '../maps';
import { beaten } from '../moments';
import type { Battle, Phase, RiskTableView } from '../rules';
import { armyColour } from './armies';
import { MARCH_MS, stillMotion, TUMBLE_MS } from './battle';

export const PHASE_LABEL: Record<Phase, string> = {
  draft: 'Placing armies',
  reinforce: 'Reinforce',
  attack: 'Attack',
  occupy: 'Move in',
  fortify: 'Fortify',
  over: 'Game over',
};

/** Names by player id, with the neutral army named too. */
export function namer(players: ScreenPlayer[]) {
  const byId = new Map(players.map((p) => [p.id, p]));
  return (pid: string) =>
    pid === NEUTRAL ? 'the neutral army' : (byId.get(pid)?.name ?? 'Someone');
}

/** A seat's public strength: territories held, armies (unknown in the fog) and cards in hand. */
export function strength(t: RiskTableView, id: string) {
  // In the fog only how many territories each holds is public.
  const lands = territoriesOf(t.owner, id);
  return {
    lands: t.held[id] ?? lands.length,
    armies: t.fog ? null : lands.reduce((sum, l) => sum + (t.armies[l] ?? 0), 0),
    cards: t.handCounts[id] ?? 0,
  };
}

export const territoryName = (map: MapDef, t: string) =>
  map.territories.find((x) => x.id === t)?.name ?? t;

/**
 * The turn clock, ticking in its own component: re-rendering the whole screen every second would
 * keep restarting a VerdictMoment's timer, so it would never clear itself.
 */
export function TurnClock({ at, now }: { at: number | null; now: () => number }) {
  const secs = useCountdown(at, now);
  return secs === null ? null : <span className="rk-turn__clock">{clockSeconds(secs)}</span>;
}

const PIPS: Record<number, [number, number][]> = {
  1: [[50, 50]],
  2: [
    [28, 28],
    [72, 72],
  ],
  3: [
    [28, 28],
    [50, 50],
    [72, 72],
  ],
  4: [
    [28, 28],
    [72, 28],
    [28, 72],
    [72, 72],
  ],
  5: [
    [28, 28],
    [72, 28],
    [50, 50],
    [28, 72],
    [72, 72],
  ],
  6: [
    [28, 26],
    [72, 26],
    [28, 50],
    [72, 50],
    [28, 74],
    [72, 74],
  ],
};

export function Die({
  face,
  colour,
  lost,
  roll,
  rolling,
  i,
  from,
}: {
  face: number;
  colour: string;
  lost: boolean;
  /** The battle's number: every throw tumbles its own way. */
  roll: number;
  rolling: boolean;
  i: number;
  /** Which side it's thrown from, in die widths. */
  from: number;
}) {
  if (rolling)
    return (
      <span className="rk-die" role="img" aria-label="Rolling">
        <RollingDie
          value={face}
          face={(n) => <DieFace face={n} colour={colour} />}
          roll={roll}
          i={i}
          ms={TUMBLE_MS - 260}
          from={[from, -0.8]}
        />
      </span>
    );
  return <DieFace face={face} colour={colour} lost={lost} />;
}

function DieFace({ face, colour, lost }: { face: number; colour: string; lost?: boolean }) {
  return (
    <svg
      viewBox="0 0 100 100"
      className={lost ? 'rk-die is-lost' : 'rk-die'}
      role="img"
      aria-label={`${face}${lost ? ', beaten' : ''}`}
    >
      <rect x="4" y="4" width="92" height="92" rx="14" style={{ fill: colour }} />
      {PIPS[face]!.map(([x, y], k) => (
        <circle key={k} cx={x} cy={y} r="9" className="rk-die__pip" />
      ))}
      {lost && <path d="M14 86L86 14" className="rk-die__strike" />}
    </svg>
  );
}

/**
 * True for a moment after a new battle arrives (not on first sight, so a refresh doesn't roll
 * again), while the dice tumble, and `more` milliseconds after. Reduced motion skips it.
 */
export function useTumble(seq: number | null, more = 0): boolean {
  const [seen, setSeen] = useState(seq);
  const [rolling, setRolling] = useState(false);
  if (seq !== seen) {
    setSeen(seq);
    if (seq !== null) setRolling(true);
  }
  useEffect(() => {
    if (!rolling) return;
    const stop = setTimeout(() => setRolling(false), stillMotion() ? 0 : TUMBLE_MS + more);
    return () => clearTimeout(stop);
  }, [rolling, seen, more]);
  return rolling;
}

/** True while a battle is still being acted out, so its banner waits for the winners to march in. */
export const useActing = (battle: Battle | null) =>
  useTumble(battle?.seq ?? null, battle?.conquered ? MARCH_MS + 100 : 500);

/**
 * The last exchange of dice and what the attack cost each side: the dice roll on the table
 * first, then show here with the beaten ones struck through.
 */
export function DiceStrip({
  battle,
  map,
  players,
  seats,
}: {
  battle: Battle | null;
  map: MapDef;
  players: ScreenPlayer[];
  seats: readonly string[];
}) {
  const rolling = useTumble(battle?.seq ?? null);
  if (!battle) return null;
  const name = namer(players);
  const lost = beaten(battle.attackDice, battle.defendDice);
  return (
    <div className={`rk-dice${rolling ? ' is-rolling' : ''}`} aria-live="polite">
      <span className="rk-dice__side" aria-hidden={rolling}>
        {battle.attackDice.map((f, i) => (
          <DieFace
            key={`${battle.seq}-a${i}`}
            face={f}
            colour={armyColour(battle.attacker, seats)}
            lost={lost.attack[i]!}
          />
        ))}
      </span>
      <span className="rk-dice__what">
        <span className="rk-dice__line">
          {territoryName(map, battle.from)} → {territoryName(map, battle.to)}
        </span>
        {rolling ? (
          <span className="rk-dice__line">{battle.mode === 'blitz' ? 'Blitz…' : 'Rolling…'}</span>
        ) : (
          <span className="rk-dice__line">
            {battle.mode === 'blitz' &&
              `Blitz, ${battle.throws} throw${battle.throws === 1 ? '' : 's'}: `}
            {name(battle.attacker)} −{battle.attackerLost} · {name(battle.defender)} −
            {battle.defenderLost}
            {battle.ended && (
              <OutcomeChip outcome={battle.conquered ? 'win' : 'loss'} className="rk-dice__chip">
                {battle.conquered ? 'Taken' : 'Held'}
              </OutcomeChip>
            )}
          </span>
        )}
      </span>
      <span className="rk-dice__side" aria-hidden={rolling}>
        {battle.defendDice.map((f, i) => (
          <DieFace
            key={`${battle.seq}-d${i}`}
            face={f}
            colour={armyColour(battle.defender, seats)}
            lost={lost.defend[i]!}
          />
        ))}
      </span>
    </div>
  );
}

/**
 * Each continent, what it's worth and who holds all of it (their army color in the swatch). In
 * fog of war a continent you can't see all of is "In the fog".
 */
export function Continents({
  map,
  t,
  players,
}: {
  map: MapDef;
  t: RiskTableView;
  players: ScreenPlayer[];
}) {
  const name = namer(players);
  const holders = [...t.seats, ...(t.neutral ? [NEUTRAL] : [])];
  return (
    <ul className="rk-continents">
      {map.continents.map((c) => {
        const holder = holders.find((p) => continentsHeld(map, t.owner, p).includes(c.id));
        const p = players.find((x) => x.id === holder);
        const unseen =
          t.fog && map.territories.some((x) => x.continent === c.id && !(x.id in t.owner));
        return (
          <li key={c.id} className="rk-continents__row">
            <span
              className="rk-continents__swatch"
              aria-hidden="true"
              style={holder ? { background: armyColour(holder, t.seats) } : undefined}
            />
            <span className="rk-continents__name">{c.name}</span>
            <span className="rk-continents__bonus">+{c.bonus}</span>
            <span className="rk-continents__holder">
              {p && <Token avatar={p.avatar} size={22} />}
              <span className="rk-continents__who">
                {holder ? name(holder) : unseen ? 'In the fog' : 'Nobody'}
              </span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
