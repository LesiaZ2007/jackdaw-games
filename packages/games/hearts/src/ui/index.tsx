'use client';
import { helper } from './helper';
import { useRef, useState } from 'react';
import type { GameUi, ScreenPlayer } from '@jackdaw/ui';
import type { View, Table as Board, Action } from '../rules';
import './hearts.css';
import { leaders, short, type Code, type Scores } from '@jackdaw/cards';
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
function SunMark() {
  return (
    <g fill="none" stroke="currentColor" strokeWidth="1.4">
      <circle r="36" />
      <circle r="32" strokeDasharray="2 3" />
      <circle r="24" />
      <path d="M-24 0H24M-21 -11Q0 -7 21 -11M-21 11Q0 7 21 11" strokeWidth="1" />
      <path d="M0 -42V-30M0 30V42M-42 0H-30M30 0H42" strokeWidth="1.6" />
      <circle cx="-7" cy="-5" r="1.6" fill="currentColor" stroke="none" />
      <circle cx="9" cy="6" r="1.4" fill="currentColor" stroke="none" />
    </g>
  );
}
const back = (
  <g transform="translate(50 70)">
    <g className="hmoon-back-sun" color="var(--hmoon-back-ink)">
      <SunMark />
    </g>
    <g className="hmoon-back-moon" color="var(--jdck-stars)">
      <Moon />
      <path d="M0 -59V-38M-8 -50H8M0 38V59M-8 50H8" stroke="currentColor" strokeWidth="2" />
    </g>
  </g>
);
/** Solar orbits in daylight; engraved stars and moon map at night. */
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
/** A player's points this hand as a phase disc: none is clear, all 26 is full. */
function Phase({ points }: { points: number }) {
  const lit = Math.min(1, points / 26);
  const bulge = Math.abs(1 - 2 * lit);
  const angle = lit * Math.PI * 2;
  const x = Math.sin(angle).toFixed(4);
  const y = (-Math.cos(angle)).toFixed(4);
  const large = lit > 0.5 ? 1 : 0;
  return (
    <i className="hmoon-phase" data-full={points >= 26}>
      <svg viewBox="-1 -1 2 2">
        <g className="hmoon-phase-light">
          {lit >= 1 ? (
            <circle r="1" />
          ) : (
            lit > 0 && <path d={`M0 0V-1A1 1 0 ${large} 1 ${x} ${y}Z`} />
          )}
        </g>
        <g className="hmoon-phase-dark">
          {lit < 1 && <path d={`M0-1A1 1 0 0 0 0 1A${bulge} 1 0 0 ${lit < 0.5 ? 0 : 1} 0-1`} />}
        </g>
      </svg>
    </i>
  );
}

/** Find the shooter id when a hand ended in a moon shot. */
function moonShooter(hand: Scores): string | null {
  const ids = Object.keys(hand);
  const sub = ids.find((id) => hand[id] === -26);
  if (sub) return sub;
  const zeros = ids.filter((id) => hand[id] === 0);
  if (zeros.length === 1 && ids.every((id) => id === zeros[0] || hand[id] === 26)) {
    return zeros[0]!;
  }
  return null;
}

function Ledger({
  scores,
  history,
  players,
  me,
  tv,
}: {
  scores: Scores;
  history: Scores[];
  players: ScreenPlayer[];
  me?: string | null;
  tv?: boolean;
}) {
  const ids = Object.keys(scores).sort((a, b) => scores[a]! - scores[b]!);
  const low = scores[ids[0]!]!;
  const shots = history.map(moonShooter);
  return (
    <div className={`hmoon hmoon-reveal${tv ? ' hmoon-reveal--tv' : ''}`}>
      <table className="hmoon-ledger" aria-label="Penalty ledger">
        <thead>
          <tr>
            <th>Player</th>
            {history.map((_, i) => (
              <th key={i}>H{i + 1}</th>
            ))}
            <th>Total</th>
          </tr>
        </thead>
        <tbody>
          {ids.map((id) => {
            const name = playerName(players, id, me ?? undefined);
            const isLow = scores[id] === low;
            const shotCount = shots.filter((s) => s === id).length;
            return (
              <tr key={id} className={isLow ? 'is-low' : undefined}>
                <td>
                  {name}
                  {shotCount > 0 && (
                    <span className="hmoon-moon-mark" aria-label="Shot the moon">
                      ● {shotCount > 1 ? `Moon ×${shotCount}` : 'Moon'}
                    </span>
                  )}
                </td>
                {history.map((h, i) => (
                  <td key={i}>
                    {shots[i] === id ? `${h[id]!} ●` : h[id]! > 0 ? `+${h[id]}` : h[id]}
                  </td>
                ))}
                <td className="hmoon-ledger-total">{scores[id]}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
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
  // One move at a time, so a second tap on a slow phone isn't sent and refused.
  const busy = useRef(false);
  const move = async (a: Action) => {
    if (busy.current) return;
    busy.current = true;
    await send?.(a);
    busy.current = false;
  };
  const play = (c: Code) => (pass ? toggle(c) : move({ type: 'play', card: c }));
  const name = (id: string) => playerName(players, id, me);
  const winners = t.last ? leaders(t.last, true) : [];
  const shooter = t.last ? moonShooter(t.last) : null;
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
      fresh={t.trick.length || t.seen.length || t.done ? undefined : `${t.completed}`}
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
        title: shooter ? name(shooter) + ' shot the moon' : 'Hand ' + t.completed,
        detail: me
          ? 'Your score changed by ' + (t.last?.[me] ?? 0)
          : winners.map(name).join(', ') + ' led the hand',
      }}
      actions={
        pass && mine ? (
          <button
            disabled={chosen.length !== 3}
            onClick={() => void move({ type: 'pass', cards: chosen })}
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
              <button onClick={() => void play(chosen[0]!)}>Play {short(chosen[0])}</button>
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
  upright: true,
  edge: true,
  PlayerScreen: ({ view, tableView, me, players, sendAction }) => (
    <Screen t={tableView} me={me} players={players} v={view} send={sendAction} />
  ),
  TvScreen: ({ tableView, players }) => <Screen t={tableView} players={players} />,
  Reveal: ({ result, players, me }) => {
    const rv = result.reveal as { scores: Scores; history: Scores[] };
    return <Ledger scores={rv.scores} history={rv.history} players={players} me={me} />;
  },
  TvReveal: ({ result, players }) => {
    const rv = result.reveal as { scores: Scores; history: Scores[] };
    return <Ledger scores={rv.scores} history={rv.history} players={players} tv />;
  },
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
  helper,
  optionHelp: {
    moon: 'Shooting the moon adds 26 to every rival or subtracts 26 from your score.',
    target: 'Stop when anyone reaches this score.',
  },
};
