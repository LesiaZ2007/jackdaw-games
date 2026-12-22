'use client';

import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { PlayerReaction, Token, type ScreenPlayer } from '@jackdaw/ui';
import type { Reaction } from '@jackdaw/engine';
import { route, toMap, type Spot } from '../geo';
import type { Answer } from '../rules';
import type { Point, Projection } from './map';

const line = (pts: Point[]) =>
  `M${pts.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L')}`;

/** Lines of latitude and longitude through the pin, right across the window. */
export function Cross({ p, spot }: { p: Projection; spot: Spot }) {
  const { x, y } = p.at(spot);
  const deg = (n: number, a: string, b: string) => `${Math.round(Math.abs(n))}°${n < 0 ? b : a}`;
  return (
    <div
      className="wha-cross"
      role="status"
      style={{ '--x': `${x}px`, '--y': `${y}px` } as CSSProperties}
    >
      <i />
      <i />
      <b />
      <span>{deg(spot.lat, 'N', 'S')}</span>
      <span>{deg(spot.lon, 'E', 'W')}</span>
    </div>
  );
}

/**
 * The answer: a line flown from every pin to the place itself, the way an airline draws its routes.
 * Furthest pins are drawn first, so the closest is on top.
 */
export function Routes({
  p,
  answer,
  players,
  me,
  size,
  reactions = [],
}: {
  p: Projection;
  answer: Answer;
  players: ScreenPlayer[];
  me?: string;
  size: number;
  reactions?: Reaction[];
}) {
  const to = p.at(answer);
  // Flown out from the place, so every line hangs together with it wherever the map repeats.
  const all = useMemo(
    () =>
      Object.entries(answer.guesses)
        .flatMap(([id, g]) => (g ? [{ id, km: g.km, way: route(answer, g) }] : []))
        .sort((a, b) => b.km - a.km),
    [answer],
  );
  const home = toMap(answer).x;
  return (
    <>
      <svg className="wha-routes" width={p.size.w} height={p.size.h} aria-hidden="true">
        {all.map(({ id, way }, i) => (
          <path
            key={id}
            className={id === me || !me ? 'is-me' : ''}
            d={line(way.map((q) => p.px(q, home)).reverse())}
            pathLength={1}
            style={{ '--i': i } as CSSProperties}
          />
        ))}
      </svg>
      {all.map(({ id, way }) => {
        const who = players.find((x) => x.id === id);
        const { x, y } = p.px(way.at(-1)!, home);
        return (
          who && (
            <span
              key={id}
              className="wha-who"
              style={{ transform: `translate(${x}px, ${y}px) translate(-50%, -50%)` }}
              title={who.name}
            >
              <Token avatar={who.avatar} size={size} />
              <PlayerReaction reactions={reactions} playerId={id} />
            </span>
          )
        );
      })}
      <span className="wha-place" style={{ transform: `translate(${to.x}px, ${to.y}px)` }}>
        <i />
      </span>
    </>
  );
}

/** What the camera should take in: the place, then the ways to everyone's pin, or only to yours. */
export const viewOf = (answer: Answer, me?: string): Point[] => [
  toMap(answer),
  ...Object.entries(answer.guesses).flatMap(([id, g]) =>
    g && (!me || id === me) ? route(answer, g) : [],
  ),
];

/** The time left, in seconds. */
export function Clock({ until, now }: { until: number; now: () => number }) {
  const [left, setLeft] = useState(() => until - now());
  useEffect(() => {
    const t = setInterval(() => setLeft(until - now()), 250);
    return () => clearInterval(t);
  }, [until, now]);
  const s = Math.max(0, Math.ceil(left / 1000));
  return (
    <span
      className={`wha-clock${s <= 5 ? ' is-short' : ''}`}
      role="timer"
      aria-label={`${s} seconds left`}
    >
      {s}
    </span>
  );
}

/** A name set as big as its box allows: long ones on two lines rather than small. */
export function Name({ children }: { children: string }) {
  const words = children.split(' ');
  // Break where the two lines come out closest in length.
  let lines = [children];
  if (children.length > 11 && words.length > 1) {
    let best = Infinity;
    for (let i = 1; i < words.length; i++) {
      const pair = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
      const long = Math.max(...pair.map((l) => l.length));
      if (long < best) [best, lines] = [long, pair];
    }
  }
  return (
    <strong
      className="wha-name"
      style={
        {
          '--len': Math.max(5, ...lines.map((l) => l.length)),
          '--lines': lines.length,
        } as CSSProperties
      }
    >
      {lines.map((l, i) => (
        <span key={i}>{l} </span>
      ))}
    </strong>
  );
}
