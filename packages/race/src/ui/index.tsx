'use client';

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { Reaction } from '@jackdaw/engine';
import {
  clockMs,
  PlayerReaction,
  Token,
  useCountdown,
  VerdictMoment,
  type ScreenPlayer,
} from '@jackdaw/ui';
import type { ComponentProps } from 'react';
import { boardOf, finished, pointsOf, ranking, sinceOf, tookOf, type Run } from '../index';
import './race.css';

/** Re-render every half second, for running clocks. */
export function useTick(ms = 500) {
  const [, set] = useState(0);
  useEffect(() => {
    const t = setInterval(() => set((n) => n + 1), ms);
    return () => clearInterval(t);
  }, [ms]);
}

const PLACES = ['1st', '2nd', '3rd'];
export const place = (i: number): string => PLACES[i] ?? `${i + 1}th`;

/**
 * True for a moment after `key` changes, and never on first render: for a shake, a stamp, or
 * anything else that must not replay after a refresh.
 */
export function usePulse(key: string | number, ms = 500): boolean {
  const seen = useRef(key);
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (seen.current === key) return;
    seen.current = key;
    setOn(true);
    const t = setTimeout(() => setOn(false), ms);
    return () => clearTimeout(t);
  }, [key, ms]);
  return on;
}

/** Everyone's lane, best first. Each lane slides to its new place when the order changes. */
export function Lanes({
  run,
  players,
  me,
  now,
  reactions,
  size = 'phone',
  max,
  extra,
}: {
  run: Run;
  players: ScreenPlayer[];
  me?: string;
  now: () => number;
  reactions: Reaction[];
  size?: 'phone' | 'tv';
  /** Show only this many lanes (the leaders, and always you). */
  max?: number;
  /** Something small of the game's own beside the name. */
  extra?: (id: string) => ReactNode;
}) {
  useTick();
  const order = ranking(run);
  const byId = new Map(players.map((p) => [p.id, p]));
  let shown = order;
  if (max && order.length > max) {
    shown = order.slice(0, max);
    if (me && order.includes(me) && !shown.includes(me)) shown = [...order.slice(0, max - 1), me];
  }
  return (
    <ol
      className={`jr-lanes jr-lanes--${size}`}
      style={{ '--lanes': shown.length } as CSSProperties}
      aria-label="The race"
    >
      {players
        .filter((p) => shown.includes(p.id))
        .map((p) => {
          const id = p.id;
          const row = shown.indexOf(id);
          const done = finished(run, id);
          return (
            <li
              key={id}
              className={`jr-lane${id === me ? ' is-me' : ''}${done ? ' is-done' : ''}`}
              style={{ '--row': row } as CSSProperties}
            >
              <span className="jr-lane__place">{order.indexOf(id) + 1}</span>
              <span className="jr-lane__token">
                <Token
                  avatar={byId.get(id)!.avatar}
                  size={size === 'tv' ? 56 : 28}
                  away={p.online === false}
                />
                <PlayerReaction reactions={reactions} playerId={id} />
              </span>
              <span className="jr-lane__name">{id === me ? 'You' : p.name}</span>
              {extra?.(id)}
              <span className="jr-lane__at">
                {done
                  ? clockMs(tookOf(run, id))
                  : run.count > 1
                    ? `${boardOf(run, id) + 1} of ${run.count}`
                    : clockMs(now() - sinceOf(run, id))}
              </span>
              <b className="jr-lane__points">{pointsOf(run, id)}</b>
            </li>
          );
        })}
    </ol>
  );
}

/** The countdown once somebody has finished, or null. */
export function LastCall({ run, me, now }: { run: Run; me?: string; now: () => number }) {
  const left = useCountdown(run.closesAt, now);
  if (left === null || run.over) return null;
  return (
    <p className="jr-call" role="status">
      {me && finished(run, me) ? 'Ends in' : 'Last call'} <b>{clockMs(left * 1000)}</b>
    </p>
  );
}

/** How many columns of cards suit this many players on a wide screen. */
export function columnsFor(n: number): number {
  return n <= 1 ? 1 : n <= 2 ? 2 : n <= 3 ? 3 : n <= 4 ? 4 : n <= 6 ? 3 : n <= 8 ? 4 : 5;
}

/** A verdict that waits for the board to finish moving before it covers it. */
export function LaterVerdict({
  after,
  ...verdict
}: { after: number } & ComponentProps<typeof VerdictMoment>) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const t = setTimeout(() => setReady(true), still ? 500 : after);
    return () => clearTimeout(t);
  }, [after]);
  return ready ? <VerdictMoment {...verdict} /> : null;
}
