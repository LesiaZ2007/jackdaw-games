'use client';

import type { CSSProperties } from 'react';
import type { Reaction } from '@jackdaw/engine';
import { PlayerReaction, RollingDie, Token, type ScreenPlayer } from '@jackdaw/ui';
import { BONUS, BONUS_AT, bonusOf, BOXES, LOWER, NAMES, UPPER, upperOf, type Box } from '../score';
import type { Cup, YachtView } from '../rules';

export const nameOf = (players: ScreenPlayer[], id: string, me?: string): string =>
  id === me ? 'You' : (players.find((p) => p.id === id)?.name ?? 'Someone');

/** Where a boat is on the course, 0 to 1: the far mark is a good score, or the leader's. */
export function courseOf(v: YachtView, id: string): number {
  return v.totals[id]! / Math.max(260, ...Object.values(v.totals).map((n) => n * 1.04));
}

/** Everyone's place on the course, with room between boats that are level. */
function spread(at: number[], room: number): number[] {
  const gap = Math.min(room, 1 / Math.max(1, at.length));
  const order = at.map((_, i) => i).sort((a, b) => at[a]! - at[b]! || b - a);
  const x = [...at];
  order.forEach((id, k) => {
    if (k) x[id] = Math.max(x[id]!, x[order[k - 1]!]! + gap);
  });
  let most = 1;
  for (const id of [...order].reverse()) {
    x[id] = Math.min(x[id]!, most);
    most = x[id]! - gap;
  }
  return x;
}

/** Everyone's boat, as far along as their score. */
export function Regatta({
  v,
  players,
  reactions,
  me,
  token,
  labels,
}: {
  v: YachtView;
  players: ScreenPlayer[];
  reactions: Reaction[];
  me?: string;
  /** Size of the badge on each sail. */
  token: number;
  labels?: boolean;
}) {
  const at = spread(
    v.ids.map((id) => courseOf(v, id)),
    labels ? 0.14 : 0.1,
  );
  return (
    <div
      className={`ychsl-sea${labels ? ' has-labels' : ''}`}
      style={{ '--boats': v.ids.length } as CSSProperties}
      role="img"
      aria-label={v.ids.map((id) => `${nameOf(players, id, me)}: ${v.totals[id]}`).join(', ')}
    >
      {v.ids.map((id, i) => {
        const p = players.find((x) => x.id === id);
        return (
          <span
            key={id}
            className={`ychsl-boat${v.up.includes(id) ? ' is-up' : ''}${id === me ? ' is-me' : ''}`}
            style={
              {
                '--at': at[i],
                '--lane': v.ids.length > 1 ? i / (v.ids.length - 1) : 0.6,
                zIndex: i + 1,
              } as CSSProperties
            }
          >
            <span className="ychsl-hull">
              {p && <Token avatar={p.avatar} size={token} away={p.online === false} />}
            </span>
            <PlayerReaction reactions={reactions} playerId={id} />
            {labels && (
              <b>
                {nameOf(players, id, me)} <i>{v.totals[id]}</i>
              </b>
            )}
          </span>
        );
      })}
    </div>
  );
}

const PIPS: Record<number, number[]> = {
  1: [4],
  2: [2, 6],
  3: [2, 4, 6],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

export function Die({ face }: { face: number }) {
  return (
    <span className="ychsl-die" aria-hidden="true">
      {(PIPS[face] ?? []).map((p) => (
        <i key={p} style={{ gridArea: `${Math.floor(p / 3) + 1} / ${(p % 3) + 1}` }} />
      ))}
    </span>
  );
}

/** Five dice on canvas. With `onHold` they can be tapped to hold. */
export function Tray({
  cup,
  held,
  onHold,
  stale,
}: {
  cup: Cup;
  held: number[];
  onHold?: (i: number) => void;
  /** Last turn's dice, waiting to be picked up. */
  stale?: boolean;
}) {
  return (
    <div
      className={`ychsl-tray${stale ? ' is-stale' : ''}`}
      role="group"
      aria-label={cup.dice.length ? `Dice: ${cup.dice.join(', ')}` : 'Dice'}
    >
      {[0, 1, 2, 3, 4].map((i) => {
        const face = cup.dice[i];
        const on = held.includes(i);
        const spun = !stale && !cup.kept.includes(i);
        return (
          <button
            key={i}
            type="button"
            className={`ychsl-slot${on ? ' is-held' : ''}`}
            disabled={!onHold || !face}
            aria-pressed={onHold ? on : undefined}
            aria-label={face ? `${face}${on ? ', held' : ''}` : 'No die yet'}
            onClick={() => onHold?.(i)}
          >
            <span key={spun ? cup.rolls : 'kept'} className="ychsl-spot">
              {face && spun ? (
                <RollingDie
                  value={face}
                  face={(n) => <Die face={n} />}
                  roll={cup.rolls + cup.dice.reduce((a, b) => a * 7 + b, 0)}
                  i={i}
                  from={[-1.4, -1]}
                  ms={900}
                />
              ) : face ? (
                <Die face={face} />
              ) : (
                <span className="ychsl-die is-blank" />
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function BonusRow({ v, id }: { v: YachtView; id: string }) {
  const upper = upperOf(v.cards[id]!);
  return (
    <div className="ychsl-row is-bonus">
      <span>
        Bonus {BONUS}{' '}
        <small>
          {Math.min(upper, BONUS_AT)}/{BONUS_AT}
        </small>
      </span>
      <b>{bonusOf(v.cards[id]!) || ''}</b>
    </div>
  );
}

/** One player's card as two halves of a log page. */
export function Page({
  v,
  id,
  offers,
  pick,
  onPick,
}: {
  v: YachtView;
  id: string;
  /** What the dice are worth in each open box, when it's this phone's turn to write. */
  offers?: Partial<Record<Box, number>>;
  pick?: Box | null;
  onPick?: (box: Box) => void;
}) {
  const card = v.cards[id]!;
  const best = offers ? Math.max(...Object.values(offers)) : 0;
  const row = (box: Box) => {
    const done = card[box];
    const offer = offers?.[box];
    const open = done === undefined && offer !== undefined;
    return (
      <button
        key={box}
        type="button"
        className={`ychsl-row${done !== undefined ? ' is-done' : ''}${pick === box ? ' is-pick' : ''}${open && offer === best && best > 0 ? ' is-best' : ''}`}
        disabled={!open || !onPick}
        aria-pressed={open ? pick === box : undefined}
        aria-label={`${NAMES[box]}: ${done !== undefined ? `${done}, written` : open ? `worth ${offer}` : 'open'}`}
        onClick={() => onPick?.(box)}
      >
        <span>{NAMES[box]}</span>
        <b>{done ?? (open ? offer : '')}</b>
      </button>
    );
  };
  return (
    <div className="ychsl-page">
      <div>
        {UPPER.map(row)}
        <BonusRow v={v} id={id} />
      </div>
      <div>{LOWER.map(row)}</div>
    </div>
  );
}

/** Everyone's cards side by side. */
export function Log({
  v,
  players,
  me,
  final,
}: {
  v: YachtView;
  players: ScreenPlayer[];
  me?: string;
  final?: boolean;
}) {
  const last = v.log.at(-1);
  const top = Math.max(...Object.values(v.totals));
  return (
    <table
      className={`ychsl-log${final ? ' is-final' : ''}`}
      style={{ '--boats': v.ids.length } as CSSProperties}
    >
      <thead>
        <tr>
          <th scope="col">
            {final
              ? 'Final log'
              : `Round ${Math.min(v.round + 1, BOXES.length)} of ${BOXES.length}`}
          </th>
          {v.ids.map((id) => {
            const p = players.find((x) => x.id === id);
            return (
              <th key={id} scope="col" className={v.up.includes(id) ? 'is-up' : ''}>
                {p && <Token avatar={p.avatar} size={final ? 26 : 30} />}
                <span>{nameOf(players, id, me)}</span>
              </th>
            );
          })}
        </tr>
      </thead>
      <tbody>
        {BOXES.map((box) => (
          <tr key={box} className={box === 'three' ? 'is-half' : ''}>
            <th scope="row">{NAMES[box]}</th>
            {v.ids.map((id) => (
              <td
                key={id}
                className={`${!final && last?.id === id && last.box === box ? 'is-new' : ''}${v.cards[id]![box] === 0 ? ' is-zero' : ''}`}
              >
                {v.cards[id]![box] ?? ''}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <th scope="row">Total</th>
          {v.ids.map((id) => (
            <td key={id} className={final && v.totals[id] === top ? 'is-first' : ''}>
              {v.totals[id]}
              {final && v.totals[id] !== top && <small> {v.totals[id]! - top}</small>}
            </td>
          ))}
        </tr>
      </tfoot>
    </table>
  );
}
