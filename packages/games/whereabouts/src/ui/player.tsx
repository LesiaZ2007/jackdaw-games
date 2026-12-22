'use client';

import { useEffect, useRef, useState } from 'react';
import { type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import type { Spot } from '../geo';
import { kmText, miText, type WhereaboutsAction, type WhereaboutsPlayerView } from '../rules';
import { WorldMap } from './map';
import { Clock, Cross, Name, Routes, spotsOf } from './parts';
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
  const spot = v.mine ?? (held?.round === v.round ? held.spot : null);
  const locked = v.mine !== null;

  const send = async () => {
    if (!spot || locked || sending) return;
    setSending(true);
    await sendAction({
      type: 'pin',
      round: v.round,
      lat: Math.round(spot.lat * 1000) / 1000,
      lon: Math.round(spot.lon * 1000) / 1000,
    } satisfies WhereaboutsAction);
    setSending(false);
  };
  // A pin that's on the map when the time runs out goes in as it is.
  const last = useRef(send);
  useEffect(() => {
    last.current = send;
  });
  useEffect(() => {
    if (!asking) return;
    const t = setTimeout(() => void last.current(), Math.max(0, v.until - now() - 400));
    return () => clearTimeout(t);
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
    <div className={`wha wha--phone is-${v.phase}`}>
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
          spots: v.answer ? spotsOf(v.answer, mine ? v.me : undefined) : null,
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
        {asking && <Clock key={v.until} until={v.until} seconds={v.seconds} now={now} />}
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
