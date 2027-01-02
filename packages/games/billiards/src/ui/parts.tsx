'use client';

import { useEffect, useState } from 'react';
import { Token, useMoment, VerdictMoment, type ScreenPlayer } from '@jackdaw/ui';
import {
  legalTargets,
  ownBalls,
  practiceScore,
  shooterOf,
  sideOf,
  type BilliardsView,
} from '../rules';
import { ballColor } from './stage';

export const nameOf = (players: ScreenPlayer[], id: string, me?: string | null) =>
  id === me ? 'You' : (players.find((p) => p.id === id)?.name ?? 'Someone');

/** "{id} sank the 3" with names in. */
export const say = (text: string, players: ScreenPlayer[], me?: string | null) =>
  text.replace(/\{([^}]+)\}/g, (_, id: string) => nameOf(players, id, me));

const joined = (names: string[]) =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;

export function MiniBall({ n, down }: { n: number; down?: boolean }) {
  const dye = `rgb(${ballColor(n).join(' ')})`;
  return (
    <svg className="blr-mini" viewBox="0 0 20 20" data-down={down || undefined} aria-hidden="true">
      {down ? (
        <circle className="blr-mini__gone" cx="10" cy="10" r="5" />
      ) : (
        <>
          <circle className="blr-mini__ivory" cx="10" cy="10" r="9.2" />
          {n > 8 ? (
            <path d="M1.9 6.2A9 9 0 0 1 18.1 6.2V13.8A9 9 0 0 1 1.9 13.8Z" fill={dye} />
          ) : (
            <circle cx="10" cy="10" r="9.2" fill={dye} />
          )}
          <circle className="blr-mini__disc" cx="10" cy="10" r="5.6" />
          <text x="10" y="13.2" textAnchor="middle">
            {n}
          </text>
          <circle className="blr-mini__rim" cx="10" cy="10" r="9.2" />
        </>
      )}
    </svg>
  );
}

/** What a side is playing for: its own balls, the 8 once they're gone, or nothing yet. */
function Balls({ v, side }: { v: BilliardsView; side: number }) {
  if (v.mode === 'Nine-ball') return null;
  const own = ownBalls(v, side);
  if (!own.length) return <span className="blr-side__open">Open table</span>;
  const left = own.filter((n) => v.balls[n]);
  if (v.mode === 'Eight-ball' && !left.length) {
    return (
      <span className="blr-side__balls" aria-label="On the 8">
        <MiniBall n={8} /> <b>On the 8</b>
      </span>
    );
  }
  return (
    <span className="blr-side__balls" role="img" aria-label={`${left.length} balls left`}>
      {own.map((n) => (
        <MiniBall key={n} n={n} down={!v.balls[n]} />
      ))}
    </span>
  );
}

export function Sides({
  v,
  players,
  me,
  tv,
}: {
  v: BilliardsView;
  players: ScreenPlayer[];
  me?: string | null;
  tv?: boolean;
}) {
  if (v.ids.length === 1) {
    const stats = v.stats[v.ids[0]!]!;
    return (
      <div className="blr-sides blr-practice" aria-label="Practice">
        <div className="blr-side" data-up>
          <b>Practice</b>
          <span>Shots {stats.shots}</span>
          <span>Fouls {stats.fouls}</span>
          <b>{legalTargets(v).length} left</b>
        </div>
      </div>
    );
  }
  const up = v.phase === 'play' ? shooterOf(v) : null;
  // Six names in a row: "Bot Wren" is "Wren" there.
  const short = (name: string) => (v.sides.length > 3 ? name.replace(/^Bot /, '') : name);
  return (
    <ul className="blr-sides" data-n={v.sides.length} aria-label="Players">
      {v.sides.map((ids, i) => (
        <li
          key={ids.join()}
          className="blr-side"
          data-up={(up !== null && i === v.turn) || undefined}
          data-out={
            (v.mode === 'Cutthroat' && !ownBalls(v, i).some((n) => v.balls[n])) || undefined
          }
        >
          <span className="blr-side__who">
            {ids.map((id) => {
              const p = players.find((x) => x.id === id);
              return (
                <span key={id} className="blr-who" data-up={id === up || undefined}>
                  {p && <Token avatar={p.avatar} size={tv ? 52 : 26} away={p.online === false} />}
                  <b>{short(nameOf(players, id, me))}</b>
                </span>
              );
            })}
          </span>
          {v.target > 1 && (
            <span className="blr-side__wins" aria-label={`${v.wins[i]} racks won`}>
              {v.wins[i]}
            </span>
          )}
          <Balls v={v} side={i} />
        </li>
      ))}
    </ul>
  );
}

/** Nine-ball: what's left on the table, the next one first. */
export function Order({ v }: { v: BilliardsView }) {
  if (v.mode !== 'Nine-ball') return null;
  return (
    <span className="blr-order" role="img" aria-label={`Next ball: ${legalTargets(v)[0] ?? 9}`}>
      {v.balls.map((p, n) => (p && n ? <MiniBall key={n} n={n} /> : null))}
    </span>
  );
}

const GROUP = { solids: 'solids', stripes: 'stripes' };

/** One plain line: what just happened, or what to do. */
export function statusOf(
  v: BilliardsView,
  players: ScreenPlayer[],
  me: string | null,
  rolling: boolean,
): string {
  if (v.ids.length === 1 && v.phase !== 'play') return 'Table cleared';
  if (v.phase !== 'play' || !v.sides.length) return v.rackWon ? 'Rack over' : '';
  const id = shooterOf(v);
  const mine = id === me;
  if (rolling) return mine ? 'Your shot' : `${nameOf(players, id)}’s shot`;
  const who = mine ? 'You' : nameOf(players, id);
  if (v.ids.length === 1) {
    if (v.last?.foul)
      return `${v.last.foul}. ${mine ? 'Place the cue ball anywhere.' : 'Ball in hand.'}`;
    return v.rackShot
      ? 'Sink any ball. Every shot counts.'
      : 'Clear the table in as few shots as you can.';
  }
  if (v.rackShot === 0) {
    return mine ? 'Your break. Drag the cue ball along the line if you like.' : `${who} to break`;
  }
  const l = v.last;
  const before = l && (l.foul || l.potted.length) ? `${say(l.text, players, me)}. ` : '';
  if (v.hand !== 'none') {
    return mine
      ? `${before}Drag the cue ball anywhere.`
      : `${before}${who} ${before ? 'can place' : 'places'} the cue ball.`;
  }
  const side = v.groups?.[v.turn];
  const on = legalTargets(v);
  const goal =
    v.mode === 'Nine-ball'
      ? `the ${on[0]} first`
      : v.mode === 'Eight-ball' && side
        ? on[0] === 8
          ? 'the 8'
          : GROUP[side]
        : v.mode === 'Eight-ball' && mine
          ? 'any ball but the 8'
          : null;
  if (before && !l!.foul && l!.text.startsWith(`{${id}}`)) {
    return `${say(l!.text, players, me)} and ${mine ? 'play' : 'plays'} on${goal ? `, ${goal}` : ''}.`;
  }
  return `${before}${mine ? 'Your shot' : `${who} to play`}${goal ? `, ${goal}` : ''}.`;
}

/** What the last shot did, stamped on the table for a moment once the balls stop. */
export function Call({ v }: { v: BilliardsView }) {
  const l = v.last;
  const [fresh, dismiss] = useMoment(l?.shot ?? 0);
  const worth = Boolean(fresh && l && !v.rackWon && (l.foul || l.potted.length));
  useEffect(() => {
    if (!worth) return;
    const id = window.setTimeout(dismiss, 1700);
    return () => window.clearTimeout(id);
  }, [worth, dismiss, fresh]);
  if (!worth || !l) return null;
  const down = l.potted.map((p) => p.n).filter(Boolean);
  return (
    <div className="blr-call" key={l.shot} data-foul={Boolean(l.foul) || undefined}>
      {l.foul ? (
        <>
          <strong>Foul</strong>
          <span>{l.foul}</span>
        </>
      ) : (
        <>
          <strong>Down</strong>
          <span className="blr-call__balls">
            {down.map((n) => (
              <MiniBall key={n} n={n} />
            ))}
          </span>
        </>
      )}
    </div>
  );
}

export function RackMoment({
  v,
  players,
  me,
  tv,
}: {
  v: BilliardsView;
  players: ScreenPlayer[];
  me?: string | null;
  tv?: boolean;
}) {
  const [fresh, dismiss] = useMoment(v.racks);
  if (!fresh || !v.rackWon) return null;
  const ids = v.sides[v.rackWon.side]!;
  const mine = me ? sideOf(v, me) : -1;
  const won = mine === v.rackWon.side;
  const who = joined(ids.map((id) => nameOf(players, id, won ? me : null)));
  const plain = v.target === 1 ? 'the game' : `rack ${v.racks}`;
  return (
    <VerdictMoment
      key={fresh}
      size={tv ? 'tv' : undefined}
      outcome={mine < 0 ? 'reveal' : won ? 'win' : 'loss'}
      title={
        v.ids.length === 1
          ? 'Table cleared'
          : `${who} ${won || ids.length > 1 ? 'win' : 'wins'} ${plain}`
      }
      detail={
        v.ids.length === 1
          ? practiceScore(v)
          : `${v.rackWon.text[0]!.toUpperCase()}${v.rackWon.text.slice(1)}`
      }
      avatar={players.find((p) => p.id === ids[0])?.avatar}
      ms={3400}
      onDone={dismiss}
    />
  );
}

/** Seconds left on the shot clock, or null when it isn't running. */
export function useShotClock(v: BilliardsView, now: () => number): number | null {
  const [t, setT] = useState(now);
  const on = v.phase === 'play' && v.clockMs !== null && v.until !== null;
  useEffect(() => {
    if (!on) return;
    const id = window.setInterval(() => setT(now()), 250);
    return () => window.clearInterval(id);
  }, [on, now]);
  if (!on) return null;
  return Math.min(v.clockMs! / 1000, Math.max(0, Math.ceil((v.until! - t) / 1000)));
}
