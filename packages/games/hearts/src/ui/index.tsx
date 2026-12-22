'use client';
import { useState } from 'react';
import type { GameUi, ScreenPlayer } from '@jackdaw/ui';
import type { View, Table as Board, Action } from '../rules';
import './hearts.css';
import { leaders, short, type Code } from '@jackdaw/cards';
import { Card, Hand, Table, Trick, Scoresheet, playerName } from '@jackdaw/cards/ui';

function Moon() {
  return (
    <g fill="none" stroke="currentColor" strokeWidth="1.4">
      <circle r="36" />
      <circle r="32" strokeDasharray="1 3" />
      <path d="M8 -30A31 31 0 1 0 29 10Q11 22 -4 9T8 -30Z" fill="currentColor" stroke="none" />
      <g stroke="var(--jdck-sky)" strokeWidth="1.1">
        {Array.from({ length: 10 }, (_, i) => (
          <path key={i} d={`M${-26 + i * 2} ${-8 - i * 1.8}q-11 33 25 38`} />
        ))}
      </g>
      <path d="M15 -17L17 -10L24 -8L17 -6L15 1L13 -6L6 -8L13 -10Z" fill="currentColor" />
    </g>
  );
}
const back = (
  <g color="var(--jdck-stars)" transform="translate(50 70)">
    <Moon />
    <path d="M0 -59V-38M-8 -50H8M0 38V59M-8 50H8" stroke="currentColor" strokeWidth="2" />
  </g>
);
/** Engraved stars and orbits behind the moon. */
function Heavens() {
  return (
    <>
      <svg className="hmoon-stars" viewBox="0 0 600 600" preserveAspectRatio="xMidYMid slice">
        {Array.from({ length: 90 }, (_, i) => {
          const size = i % 11 === 0 ? 1.7 : i % 4 === 0 ? 0.9 : 0.45;
          return (
            <path
              key={i}
              transform={`translate(${(i * 233.7) % 600} ${(i * i * 17.3 + i * 71) % 600}) scale(${size})`}
              d="M0-6Q.6-.6 6 0Q.6.6 0 6Q-.6.6-6 0Q-.6-.6 0-6"
              fill="currentColor"
            />
          );
        })}
      </svg>
      <div className="hmoon-orbit" />
      <div className="hmoon-moon" />
    </>
  );
}
/** A player's points this hand as a phase of the moon: none is new, all 26 is full. */
function Phase({ points }: { points: number }) {
  const lit = Math.min(1, points / 26);
  const bulge = Math.abs(1 - 2 * lit);
  return (
    <i className="hmoon-phase" data-full={points >= 26}>
      <svg viewBox="-1 -1 2 2">
        {lit < 1 && <path d={`M0-1A1 1 0 0 0 0 1A${bulge} 1 0 0 ${lit < 0.5 ? 0 : 1} 0-1`} />}
      </svg>
    </i>
  );
}
function Screen({
  t,
  players,
  me,
  v,
  send,
}: {
  t: Board;
  me?: string;
  players: ScreenPlayer[];
  v?: View;
  send?: (a: Action) => Promise<boolean>;
}) {
  const [selected, set] = useState<Code[]>([]);
  const [handNumber, dealt] = useState(t.completed);
  if (handNumber !== t.completed) {
    dealt(t.completed);
    set([]);
  }
  const pass = !t.turn;
  const chosen = selected.filter((c) => v?.legal.includes(c));
  const toggle = (c: Code) =>
    set(chosen.includes(c) ? chosen.filter((x) => x !== c) : pass ? [...chosen.slice(-2), c] : [c]);
  const play = (c: Code) => (pass ? toggle(c) : send?.({ type: 'play', card: c }));
  const name = (id: string) => playerName(players, id, me);
  const winners = t.last ? leaders(t.last, true) : [];
  const mine = !!v?.legal.length;
  const distance =
    t.direction === 'left' ? 1 : t.direction === 'right' ? -1 : Math.floor(t.ids.length / 2);
  const event = pass && v?.sent.length ? 'Waiting for passes' : t.event;
  return (
    <Table
      theme="hmoon"
      skin={{ back }}
      scene={<Heavens />}
      tv={!me}
      me={me}
      players={players}
      revision={JSON.stringify([t.completed, t.trick, t.turn, t.seen.length])}
      collect={!t.trick.length ? t.turn || t.taker : undefined}
      header={
        <>
          <strong>Hearts</strong>
          <span>
            Hand {t.completed + Number(!t.done)} · to {t.target}
          </span>
          <span>{t.broken ? '♥ open' : '♥ closed'}</span>
        </>
      }
      seats={
        <Scoresheet
          ids={t.ids}
          players={players}
          me={me}
          waiting={t.waiting}
          values={t.scores}
          mark={(id) => <Phase points={t.done ? 0 : t.taken[id]!} />}
          detail={(id) => (!t.done && t.taken[id] ? <small> +{t.taken[id]}</small> : null)}
        />
      }
      event={event}
      moment={{
        count: t.completed,
        winners,
        title: 'Hand ' + t.completed,
        detail: me
          ? 'Your score changed by ' + t.last?.[me]
          : winners.map(name).join(', ') + ' led the hand',
      }}
      actions={
        pass && mine ? (
          <button
            disabled={chosen.length !== 3}
            onClick={() => send?.({ type: 'pass', cards: chosen })}
          >
            {chosen.length < 3 ? chosen.length + ' of 3 chosen' : 'Pass them ' + t.direction}
          </button>
        ) : (
          <span>
            {t.done ? (
              'Final score'
            ) : t.collecting ? (
              'Trick complete'
            ) : chosen[0] ? (
              <button onClick={() => play(chosen[0]!)}>Play {short(chosen[0])}</button>
            ) : mine ? (
              t.trick.length ? (
                'Your play'
              ) : (
                'Your lead'
              )
            ) : (
              name(t.turn) + ' to play'
            )}
          </span>
        )
      }
      hand={
        v && (
          <Hand
            cards={v.hand}
            legal={v.legal}
            selected={v.sent.length ? v.sent : chosen}
            onSelect={toggle}
            onPlay={play}
            from={t.ids[(t.ids.indexOf(me!) + t.ids.length - distance) % t.ids.length]}
          />
        )
      }
    >
      {pass ? (
        <div className="hmoon-envelope">
          {[0, 1, 2].map((i) => (
            <Card key={i} card={v?.sent[i] ?? chosen[i]} travel={false} />
          ))}
        </div>
      ) : (
        <Trick plays={t.trick} name={name} />
      )}
    </Table>
  );
}
export const heartsUi: GameUi = {
  art: { field: 'semee', glyph: 'hearts', band: 'azure' },
  fit: true,
  edge: true,
  PlayerScreen: ({ view, tableView, me, players, sendAction }) => (
    <Screen t={tableView} me={me} players={players} v={view} send={sendAction} />
  ),
  TvScreen: ({ tableView, players }) => <Screen t={tableView} players={players} />,
  about: {
    description:
      'Keep your score low. Each heart costs one point and the queen of spades costs 13.',
    pictures: [
      {
        src: '/games/hearts/phone.webp',
        alt: 'Hearts on a phone: the trick lying on an old map of the moon, the players around it, and your hand below.',
      },
      {
        src: '/games/hearts/desktop.webp',
        alt: 'Hearts on a laptop: the trick lying on an old map of the moon, the players around it, and your hand below.',
        desktop: true,
      },
    ],
    steps: [
      'Pass three cards left, right, across, then keep your hand on every fourth deal.',
      'Lead with the two of clubs. Follow suit if you can. Avoid points on the first trick if possible.',
      'The highest card in the led suit takes the trick and leads next. Wait for a discarded heart before leading hearts unless you have only hearts.',
      'Take all 26 to shoot the moon. Lowest score wins when someone reaches the target.',
    ],
  },
  optionHelp: {
    moon: 'Shooting the moon adds 26 to every rival or subtracts 26 from your score.',
    target: 'Stop when anyone reaches this score.',
  },
};
