'use client';

import { Token, type ScreenPlayer } from '@jackdaw/ui';
import { useEffect, useRef, useState } from 'react';
import { isRed, SETS, setOf, shortName, type FishCard } from '../cards';
import type { FishPlayerView } from '../rules';
import { other, TEAM_NAME } from '../teams';
import { CardName, cols, Creature, SetName } from './parts';

/** Laying a set down: pick it, then say who on your team holds each of its six cards. */
export function DeclareSheet({
  v,
  players,
  busy,
  onLay,
  onClose,
}: {
  v: FishPlayerView;
  players: ScreenPlayer[];
  busy: boolean;
  onLay: (set: number, held: Record<string, string>) => void;
  onClose: () => void;
}) {
  const open = v.sets.flatMap((t, i) => (t ? [] : [i]));
  const mine = (set: number) => v.hand.filter((c) => setOf(c) === set).length;
  const [picked, setPicked] = useState(() =>
    open.reduce((a, b) => (mine(b) > mine(a) ? b : a), open[0]!),
  );
  const [said, setSaid] = useState<Record<string, string>>({});
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => box.current?.focus(), []);

  // Someone else may lay it down first.
  const set = open.includes(picked) ? picked : open[0]!;
  const mates = v.ids.filter((id) => id !== v.me && v.team[id] === v.team[v.me] && v.counts[id]);
  const holder = (c: FishCard) =>
    v.hand.includes(c)
      ? v.me
      : mates.length === 1
        ? mates[0]
        : mates.includes(said[c]!)
          ? said[c]
          : undefined;
  const { cards, name } = SETS[set]!;
  const left = cards.filter((c) => !holder(c)).length;
  const team = [v.me, ...mates];

  return (
    <div
      ref={box}
      className="fsh-sheet"
      role="dialog"
      aria-label="Declare a set"
      tabIndex={-1}
      onKeyDown={(e) => e.key === 'Escape' && onClose()}
    >
      <header>
        <h2>Who has each card?</h2>
        <button type="button" className="fsh-close" onClick={onClose} aria-label="Close">
          ×
        </button>
      </header>
      <div
        className="fsh-tabs"
        role="group"
        aria-label="Which set"
        style={cols(open.length > 6 ? Math.ceil(open.length / 2) : open.length)}
      >
        {open.map((i) => (
          <button
            key={i}
            type="button"
            aria-pressed={i === set}
            aria-label={SETS[i]!.name}
            onClick={() => setPicked(i)}
          >
            <Creature set={i} />
            <SetName set={i} />
          </button>
        ))}
      </div>
      <div className="fsh-who" style={cols(team.length)}>
        <div className="fsh-who__row fsh-who__head" aria-hidden="true">
          <span />
          {team.map((id) => {
            const p = players.find((x) => x.id === id);
            return (
              <span key={id}>
                {p && <Token avatar={p.avatar} size={26} />}
                <b>{id === v.me ? 'You' : p?.name}</b>
              </span>
            );
          })}
        </div>
        {cards.map((c) => (
          <div key={c} className="fsh-who__row" role="radiogroup" aria-label={shortName(c)}>
            <span className={`fsh-card${isRed(c) ? ' is-red' : ''}`}>
              <CardName card={c} />
            </span>
            {team.map((id) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={holder(c) === id}
                aria-label={id === v.me ? 'You' : players.find((x) => x.id === id)?.name}
                disabled={(id === v.me) !== v.hand.includes(c)}
                onClick={() => setSaid((s) => ({ ...s, [c]: id }))}
              />
            ))}
          </div>
        ))}
      </div>
      <p className="fsh-warn">Get one wrong and {TEAM_NAME[other(v.team[v.me]!)]} wins the set.</p>
      <button
        type="button"
        className="fsh-btn"
        disabled={left > 0 || busy}
        onClick={() => onLay(set, Object.fromEntries(cards.map((c) => [c, holder(c)!] as const)))}
      >
        {left ? `${left} more to place` : `Declare ${name.toLowerCase()}`}
      </button>
    </div>
  );
}
