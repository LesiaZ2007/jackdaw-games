'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import type { Reaction } from '@jackdaw/engine';
import { PlayerReaction, Token, type ScreenPlayer } from '@jackdaw/ui';
import { ranking, since, type FandangoTableView } from '../rules';
import { clock } from '../time';
import { MoonMark, SunMark } from './board';

/** Re-render every half second, for running clocks. */
export function useTick(ms = 500) {
  const [, set] = useState(0);
  useEffect(() => {
    const t = setInterval(() => set((n) => n + 1), ms);
    return () => clearInterval(t);
  }, [ms]);
}

const PLACE = ['1st', '2nd', '3rd'];
export const place = (i: number) => PLACE[i] ?? `${i + 1}th`;

/** One racer: how far along (puzzles solved plus the share of this one filled). */
export interface Racer {
  id: string;
  name: string;
  avatar: ScreenPlayer['avatar'];
  online: boolean;
  /** 0 to 1 of the whole race. */
  progress: number;
  done: boolean;
  solved: number;
  me: boolean;
}

/** Everyone in the race, best first, with how far each has got. */
export function racersOf(t: FandangoTableView, players: ScreenPlayer[], me?: string): Racer[] {
  const byId = new Map(players.map((p) => [p.id, p]));
  return ranking(t).flatMap((id) => {
    const p = byId.get(id);
    if (!p) return [];
    const solved = t.times[id]?.length ?? 0;
    const done = solved >= t.count;
    const puzzle = t.puzzles[Math.min(solved, t.count - 1)];
    const open = puzzle ? puzzle.given.filter((g) => !g).length : 0;
    const share = done || open === 0 ? 0 : Math.min(open, t.drawn?.[id] ?? 0) / open;
    return [
      {
        id,
        name: id === me ? 'You' : p.name,
        avatar: p.avatar,
        online: p.online,
        progress: Math.min(1, (solved + share) / t.count),
        done,
        solved,
        me: id === me,
      },
    ];
  });
}

/**
 * How far through the race someone is: a small sun on a straight track, one notch per puzzle,
 * traveling to the moon at the end.
 */
export function Path({
  progress,
  count,
  done,
  label,
}: {
  progress: number;
  count: number;
  done: boolean;
  label: string;
}) {
  return (
    <span
      className={`fd-path${done ? ' is-done' : ''}`}
      role="img"
      aria-label={label}
      style={{ '--p': done ? 1 : progress } as CSSProperties}
    >
      <span className="fd-path__track">
        <span className="fd-path__fill" />
        {Array.from({ length: count - 1 }, (_, i) => (
          <i key={i} style={{ left: `${((i + 1) / count) * 100}%` }} />
        ))}
        {!done && <SunMark className="fd-path__sun" />}
      </span>
      <MoonMark className="fd-path__moon" />
    </span>
  );
}

/**
 * Everyone's lane in the race, best first: their token, and either the clock on the puzzle
 * they're on or their finishing time and place, over the track that shows how far along they are.
 */
export function Race({
  t,
  players,
  me,
  now,
  reactions,
  size = 'phone',
}: {
  t: FandangoTableView;
  players: ScreenPlayer[];
  me?: string;
  now: () => number;
  reactions: Reaction[];
  size?: 'phone' | 'tv';
}) {
  useTick();
  const byId = new Map(players.map((p) => [p.id, p]));
  const order = ranking(t);
  const far = new Map(racersOf(t, players).map((r) => [r.id, r.progress]));
  return (
    <ol
      className={`fd-race fd-race--${size}${order.length >= 3 ? ' is-multi' : ''}${order.length > 6 ? ' is-many' : ''}`}
      data-n={order.length}
      aria-label="The race"
    >
      {order.map((id, i) => {
        const p = byId.get(id);
        const times = t.times[id] ?? [];
        const done = times.length === t.count;
        const running = !done && !t.over;
        return (
          <li key={id} className={`fd-lane${id === me ? ' is-me' : ''}${done ? ' is-done' : ''}`}>
            <span className="fd-lane__tok">
              {p && (
                <Token
                  avatar={p.avatar}
                  size={size === 'tv' ? 60 : order.length >= 3 ? 22 : 26}
                  away={p.online === false}
                />
              )}
              <PlayerReaction reactions={reactions} playerId={id} />
            </span>
            <span className="fd-lane__name">{id === me ? 'You' : (p?.name ?? 'Someone')}</span>
            <span className="fd-lane__time">
              {done
                ? `${place(i)} · ${clock(times.at(-1)! - t.startedAt)}`
                : running
                  ? `${times.length + 1}/${t.count} · ${clock(now() - since(t, id))}`
                  : `${times.length}/${t.count}`}
            </span>
            <Path
              progress={far.get(id) ?? 0}
              count={t.count}
              done={done}
              label={`${times.length} of ${t.count} solved`}
            />
          </li>
        );
      })}
    </ol>
  );
}
