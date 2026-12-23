'use client';

import { useEffect, useRef, useState } from 'react';
import { type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import type { Spot } from '../geo';
import { kmText, miText, type WhereaboutsAction, type WhereaboutsPlayerView } from '../rules';
import { WorldMap } from './map';
import { Clock, Cross, Name, Routes, trailOf, viewOf } from './parts';
import './whereabouts.css';

const CHEERS: [number, string][] = [
  [25, 'Right on it'],
  [250, 'So close'],
  [1000, 'Not far off'],
  [3000, 'Right part of the world'],
  [7000, 'A long way off'],
  [Infinity, 'Wrong side of the world'],
];

export const PlayerScreen: GameUi['PlayerScreen'] = ({
  view,
  sendAction,
  now,
  reactions,
  ...props
}) => {
  const v = view as WhereaboutsPlayerView;
  const players = props.players as ScreenPlayer[];
  const solo = v.players.length === 1;
  const asking = v.phase === 'ask';
  const [held, setHeld] = useState<{ round: number; spot: Spot } | null>(null);
  const [sending, setSending] = useState(false);
  const busy = useRef(false);
  const spot = v.mine ?? (held?.round === v.round ? held.spot : null);
  const locked = v.mine !== null;

  const send = async () => {
    if (!spot || locked || busy.current) return;
    busy.current = true;
    setSending(true);
    await sendAction({
      type: 'pin',
      round: v.round,
      lat: Math.round(spot.lat * 1000) / 1000,
      lon: Math.round(spot.lon * 1000) / 1000,
    } satisfies WhereaboutsAction);
    busy.current = false;
    setSending(false);
  };
  // A pin that's on the map when the time runs out goes in as it is.
  const last = useRef(send);
  useEffect(() => {
    last.current = send;
  });
  useEffect(() => {
    if (!asking) return;
    // It tries again while the server still takes late pins, in case the first one didn't get there.
    const late = () => {
      const left = v.until - now();
      if (left < 450 && left > -1200) void last.current();
    };
    const t = setInterval(late, 400);
    // A phone that goes dark near the end can't send later, so the pin goes in now.
    const dark = () => {
      if (document.visibilityState === 'hidden' && v.until - now() < 10_000) void last.current();
    };
    document.addEventListener('visibilitychange', dark);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', dark);
    };
  }, [asking, v.until, now]);

  const mine = v.answer?.guesses[v.me] ?? null;
  const ranked = v.answer
    ? v.players
        .filter((id) => v.answer!.guesses[id])
        .sort((a, b) => v.answer!.guesses[a]!.km - v.answer!.guesses[b]!.km)
    : [];
  const place = 1 + v.players.filter((id) => v.totals[id]! > v.totals[v.me]!).length;
  const isReady = v.ready.includes(v.me);
  const waiting = v.players.length - (asking ? v.pinned.length : v.ready.length);

  return (
    <div className={`wha wha--phone is-${v.phase}${mine ? ' is-sailing' : ''}`}>
      <WorldMap
        label={
          asking
            ? `Map of the world. Tap to put your pin where you think ${v.question.name} is, or move it with the arrow keys.`
            : `${v.question.name} on the map`
        }
        onPoint={asking && !locked ? (s) => setHeld({ round: v.round, spot: s }) : undefined}
        pin={spot}
        inset={({ w, h }) =>
          // On a wide screen the words stand on the left of the map.
          w > h && w >= 760
            ? { l: Math.min(420, w * 0.46) + 50, r: 60, t: 60, b: 60 }
            : { l: 50, r: 50, t: 50, b: 50 }
        }
        focus={{
          key: `${v.round}${asking ? 'ask' : 'show'}`,
          points: v.answer ? viewOf(v.answer, mine ? v.me : undefined) : null,
          trail: v.answer ? trailOf(v.answer, v.me) : undefined,
        }}
      >
        {(p) =>
          v.answer ? (
            <Routes
              p={p}
              answer={v.answer}
              players={players}
              me={v.me}
              size={30}
              reactions={reactions}
            />
          ) : (
            spot && <Cross p={p} spot={spot} />
          )
        }
      </WorldMap>
      <header className="wha-ask">
        <p>
          <span>
            {v.round + 1} of {v.count}
          </span>
          {!solo && (
            <span>
              {v.totals[v.me]!.toLocaleString('en-US')} points, {place}
              {
                ['th', 'st', 'nd', 'rd'][
                  place % 10 > 3 || Math.floor(place / 10) === 1 ? 0 : place % 10
                ]
              }
            </span>
          )}
          {solo && <span>{v.totals[v.me]!.toLocaleString('en-US')} points</span>}
        </p>
        <Name>{v.question.name}</Name>
        <em>{v.answer?.where ?? v.question.where ?? ''}</em>
        {asking && <Clock key={v.until} until={v.until} now={now} />}
      </header>
      <footer className="wha-foot">
        {asking ? (
          <button
            type="button"
            className="wha-go"
            disabled={!spot || locked || sending}
            onClick={() => void send()}
          >
            {locked
              ? waiting === 0
                ? 'Everyone’s in'
                : `Pinned. Waiting for ${waiting}`
              : spot
                ? 'Pin it here'
                : 'Tap the map'}
          </button>
        ) : (
          <>
            <p className="wha-off" role="status">
              {mine ? (
                <>
                  <b>{miText(mine.km)}</b>
                  <span>
                    {kmText(mine.km)}. {CHEERS.find(([km]) => mine.km <= km)![1]}
                  </span>
                  <strong>+{mine.points}</strong>
                </>
              ) : (
                <>
                  <b>No pin</b>
                  <span>The time ran out.</span>
                  <strong>+0</strong>
                </>
              )}
            </p>
            {!solo && ranked[0] && ranked[0] !== v.me && (
              <p className="wha-best">
                {players.find((p) => p.id === ranked[0])?.name ?? 'Someone'} was closest,{' '}
                {miText(v.answer!.guesses[ranked[0]]!.km)} away.
              </p>
            )}
            <button
              type="button"
              className="wha-go"
              disabled={isReady || v.phase === 'over'}
              onClick={() =>
                void sendAction({ type: 'next', round: v.round } satisfies WhereaboutsAction)
              }
            >
              {isReady
                ? `Waiting for ${waiting}`
                : v.round + 1 === v.count
                  ? 'Finish'
                  : 'Next place'}
            </button>
          </>
        )}
      </footer>
    </div>
  );
};
