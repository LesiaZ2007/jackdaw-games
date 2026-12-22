'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import { PlayerReaction, Token, type ScreenPlayer } from '@jackdaw/ui';
import type { Reaction } from '@jackdaw/engine';
import { route, type Spot } from '../geo';
import type { Answer } from '../rules';
import type { Projection } from './map';

const line = (pts: { x: number; y: number }[]) =>
  `M${pts.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L')}`;

/** Lines of latitude and longitude through the pin, right across the window. */
export function Cross({ p, spot }: { p: Projection; spot: Spot }) {
  const { x, y } = p.at(spot);
  const deg = (n: number, a: string, b: string) => `${Math.round(Math.abs(n))}°${n < 0 ? b : a}`;
  return (
    <div className="wha-cross" style={{ '--x': `${x}px`, '--y': `${y}px` } as CSSProperties}>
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
  const all = players
    .flatMap((x) => (answer.guesses[x.id] ? [{ ...x, g: answer.guesses[x.id]! }] : []))
    .sort((a, b) => b.g.km - a.g.km);
  return (
    <>
      <svg className="wha-routes" width={p.size.w} height={p.size.h} aria-hidden="true">
        {all.map(({ id, g }) =>
          route(g, answer).map((part, i) => (
            <path
              key={`${id}${i}`}
              className={id === me || !me ? 'is-me' : ''}
              d={line(part.map(p.px))}
              pathLength={1}
              style={{ '--i': i } as CSSProperties}
            />
          )),
        )}
      </svg>
      {all.map(({ id, g, avatar, name }) => {
        const { x, y } = p.at(g);
        return (
          <span
            key={id}
            className="wha-who"
            style={{ transform: `translate(${x}px, ${y}px) translate(-50%, -50%)` }}
            title={name}
          >
            <Token avatar={avatar} size={size} />
            <PlayerReaction reactions={reactions} playerId={id} />
          </span>
        );
      })}
      <span className="wha-place" style={{ transform: `translate(${to.x}px, ${to.y}px)` }}>
        <i />
      </span>
    </>
  );
}

/** Every pin and the place, for the camera to take in; without anyone too far off to help. */
export const spotsOf = (answer: Answer, me?: string): Spot[] => [
  answer,
  ...Object.entries(answer.guesses).flatMap(([id, g]) => (g && (!me || id === me) ? [g] : [])),
];

/** The time left, running out along a bar. */
export function Clock({
  until,
  seconds,
  now,
}: {
  until: number;
  seconds: number;
  now: () => number;
}) {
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
      style={{ '--left': Math.max(0, Math.min(1, left / (seconds * 1000))) } as CSSProperties}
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
      {lines.map((l) => (
        <span key={l}>{l} </span>
      ))}
    </strong>
  );
}
