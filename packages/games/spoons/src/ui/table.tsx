'use client';

import { useState, type CSSProperties, type ReactNode } from 'react';
import type { Code } from '@jackdaw/cards';
import { FrenchCard } from '@jackdaw/cards/ui';
import type { Reaction } from '@jackdaw/engine';
import { cx, PlayerReaction, Token, type ScreenPlayer } from '@jackdaw/ui';
import { letterWord, type SpoonsTableView } from '../rules';

export const nameOf = (players: ScreenPlayer[], id: string, me?: string): string =>
  id === me ? 'You' : (players.find((p) => p.id === id)?.name ?? 'Someone');

/** The word everybody is trying not to spell, with the letters they have taken lit up. */
export function Letters({ count, max }: { count: number; max: number }) {
  return (
    <span className="spn-letters" role="img" aria-label={`${count} of ${max} letters`}>
      {[...letterWord(max)].map((ch, i) => (
        <span key={i} className={i < count ? 'is-hit' : undefined}>
          {ch}
        </span>
      ))}
    </span>
  );
}

/** Who holds which spoon. Two people can reach for the same one, so the later gets the next free. */
export function holders(v: SpoonsTableView): Record<number, string> {
  const missed = new Set(v.phase === 'grab' ? [] : v.lastOutcome?.losers);
  const held: Record<number, string> = {};
  if (v.phase === 'beat') return held;
  for (const g of v.grabs) {
    if (missed.has(g.playerId)) continue;
    let i = g.spoonIndex;
    for (let n = 0; n < v.spoonsCount && held[i]; n++) i = (i + 1) % v.spoonsCount;
    if (!held[i]) held[i] = g.playerId;
  }
  return held;
}

/** The spoon's length against its width. */
const LONG = 4.31;

/** `n` spoons fanned out: how far apart they turn, and the room that takes in spoon widths. */
function fan(n: number, wide: boolean) {
  // Spoons turn about a point this many widths below their middles.
  const r = wide ? 8 : 9.7;
  const step = wide ? Math.min(11, 60 / n) : 5.1;
  const most = (((n - 1) / 2) * step * Math.PI) / 180;
  return {
    r,
    step,
    across: 2 * (r + LONG / 2) * Math.sin(most) + Math.cos(most),
    tall: LONG / 2 + r - (r - LONG / 2) * Math.cos(most) + 0.45 * Math.sin(most),
  };
}

/**
 * Where everyone else sits, clockwise from your left, so a card you pass goes to the first. A tall
 * table has them along the top, a wide one down both sides. Across and down are 0 to 1 of the
 * room for seats; `bow` drops the ends of a row a little, like the edge of a round table.
 */
function seat(i: number, n: number) {
  const rows = n > 5 ? 2 : 1;
  const top = Math.ceil(n / rows);
  const row = i < top ? 0 : 1;
  const share = row ? n - top : top;
  const k = row ? i - top : i;
  // The second row is dealt back the other way, so a card never crosses the table.
  const x = ((row ? share - 1 - k : k) + 0.5) / share;
  const left = Math.ceil(n / 2);
  const side = i < left ? 0 : 1;
  return {
    '--x': x,
    '--row': row,
    '--bow': n > 2 ? (2 * x - 1) ** 2 : 0,
    '--wx': side,
    // Toward the middle of the table: where what they hold goes.
    '--in': side ? -1 : 1,
    '--wy': side ? (i - left + 0.5) / (n - left) : (left - 1 - i + 0.5) / left,
  };
}

/** The same place, under the names a flying card sets out from. */
const away = (at: Record<string, number>) =>
  Object.fromEntries(Object.entries(at).map(([k, v]) => [k.replace('--', '--f'), v]));

/** Counts up each time the hands shift round, and stays 0 until this screen has seen it happen. */
function useShift(v: SpoonsTableView): number {
  const [seen, setSeen] = useState({ round: v.round, beat: v.beat, n: 0 });
  if (seen.round !== v.round || seen.beat !== v.beat)
    setSeen({
      round: v.round,
      beat: v.beat,
      n: seen.round === v.round && v.beat === seen.beat + 1 ? seen.n + 1 : 0,
    });
  return seen.n;
}

/** Everyone round a plain cloth, with one spoon fewer than there are players fanned out between. */
export function Table({
  v,
  players,
  me,
  passed,
  hideGrabs,
  live,
  canGrab,
  onGrab,
  reactions,
  tv,
  children,
}: {
  v: SpoonsTableView;
  players: ScreenPlayer[];
  me?: string;
  /** The card you just passed on, seen going to your left. */
  passed?: Code | null;
  /** You are still racing, so nobody else's grab is shown yet. */
  hideGrabs?: boolean;
  /** Four of a kind is out: the spoons are there for the taking. */
  live: boolean;
  canGrab?: boolean;
  onGrab?: (spoon: number) => void;
  reactions?: Reaction[];
  tv?: boolean;
  children?: ReactNode;
}) {
  const shift = useShift(v);
  const mine = me ? v.ids.indexOf(me) : -1;
  const others = mine < 0 ? v.ids : [...v.ids.slice(mine + 1), ...v.ids.slice(0, mine)];
  const places = new Map(others.map((id, i) => [id, seat(i, others.length)]));
  const alive = [me, ...others].filter((id): id is string => !!id && v.aliveIds.includes(id));

  const held = hideGrabs ? {} : holders(v);
  const left = v.spoonsCount - Object.keys(held).length;
  const n = v.spoonsCount;
  const [f, w] = [fan(n, false), fan(n, true)];
  const times =
    v.phase === 'roundEnd' ? new Map(v.lastOutcome?.order.map((e) => [e.playerId, e])) : null;

  return (
    <div
      className={cx('spn', 'spn--table', tv && 'spn--tv', mine >= 0 && 'has-hand')}
      style={
        {
          '--per': Math.ceil(others.length / (others.length > 5 ? 2 : 1)),
          '--rows': others.length > 5 ? 2 : 1,
          '--side': Math.ceil(others.length / 2),
          '--r': f.r,
          '--across': f.across,
          '--tall': f.tall,
          '--wr': w.r,
          '--wacross': w.across,
          '--wtall': w.tall,
        } as CSSProperties
      }
    >
      <ul className="spn-seats" aria-label="Players">
        {others.map((id) => {
          const p = players.find((x) => x.id === id);
          const out = !v.aliveIds.includes(id);
          const ready = v.phase === 'beat' && v.passedIds.includes(id);
          const time = times?.get(id);
          return (
            <li
              key={id}
              className={cx('spn-seat', out && 'is-out')}
              style={places.get(id) as CSSProperties}
            >
              <span className="spn-crest">
                {p && <Token avatar={p.avatar} size={tv ? 150 : 110} away={p.online === false} />}
                <PlayerReaction reactions={reactions} playerId={id} name={p?.name} />
                {ready && (
                  <span className="spn-ready" role="img" aria-label="has picked a card">
                    <span className="fcd__back" />
                  </span>
                )}
              </span>
              <span className="spn-name">
                <b>{nameOf(players, id, me)}</b>
                {time?.wonSpoon ? (
                  <span className="spn-ms">
                    {id === v.lastOutcome?.starterId ? 'First!' : `${time.reactionMs} ms`}
                  </span>
                ) : (
                  <Letters count={v.letters[id] ?? 0} max={v.maxLetters} />
                )}
              </span>
            </li>
          );
        })}
      </ul>

      <div
        className={cx('spn-table', live && 'is-live')}
        role="group"
        aria-label={`${left} ${left === 1 ? 'spoon' : 'spoons'} on the table`}
      >
        {Array.from({ length: n }, (_, i) => {
          const by = held[i];
          const turn = i - (n - 1) / 2;
          const cls = cx('spn-spoon', by && 'is-taken', by && by === me && 'is-mine');
          const style = {
            '--a': `${turn * f.step}deg`,
            '--wa': `${turn * w.step}deg`,
            ...(by ? places.get(by) : undefined),
          } as CSSProperties;
          const label = by
            ? `Spoon ${i + 1}, taken by ${nameOf(players, by, me)}`
            : `Grab spoon ${i + 1}`;
          return onGrab ? (
            <button
              key={i}
              type="button"
              className={cls}
              style={style}
              disabled={!canGrab || !!by}
              onClick={() => onGrab(i)}
              aria-label={label}
            >
              <i />
            </button>
          ) : (
            <span key={i} className={cls} style={style}>
              <i />
            </span>
          );
        })}
      </div>

      {/* Every hand moves one to the left. Yours lands in your own cards instead. */}
      {shift > 0 && v.phase === 'beat' && (
        <div className="spn-passing" key={shift} aria-hidden="true">
          {alive.map((id, i) => {
            const to = alive[(i + 1) % alive.length]!;
            if (to === me) return null;
            const from = places.get(id);
            return (
              <span
                key={id}
                className={cx('spn-pass', !from && 'is-mine')}
                style={{ ...places.get(to), ...(from && away(from)), '--i': i } as CSSProperties}
              >
                {!from && passed ? (
                  <FrenchCard card={passed} small />
                ) : (
                  <span className="fcd__back" />
                )}
              </span>
            );
          })}
        </div>
      )}
      {children}
    </div>
  );
}
