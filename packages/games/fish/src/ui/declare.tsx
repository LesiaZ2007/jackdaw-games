'use client';

import { Token, type ScreenPlayer } from '@jackdaw/ui';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { isRed, SETS, setOf, shortName, type FishCard } from '../cards';
import type { FishPlayerView } from '../rules';
import { other, TEAM_NAME } from '../teams';
import { CardName, cols, Creature, SetName } from './parts';

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Slides each card from where it was to where it is now, lifting off the table on the way. */
function useSlides(key: string) {
  const box = useRef<HTMLDivElement>(null);
  const was = useRef(new Map<string, DOMRect>());
  useLayoutEffect(() => {
    const now = new Map<string, DOMRect>();
    for (const el of box.current!.querySelectorAll<HTMLElement>('[data-card]')) {
      const id = el.dataset.card!;
      const to = el.getBoundingClientRect();
      now.set(id, to);
      const from = was.current.get(id);
      if (!from || still()) continue;
      const [x, y] = [from.left - to.left, from.top - to.top];
      if (Math.abs(x) + Math.abs(y) < 2) continue;
      el.animate(
        [
          { transform: `perspective(700px) translate3d(${x}px, ${y}px, 0)`, zIndex: 2 },
          {
            transform: `perspective(700px) translate3d(${x / 2}px, ${y / 2}px, 130px) rotateX(-24deg) rotateZ(${x > 0 ? -7 : 7}deg)`,
            zIndex: 2,
          },
          { transform: 'perspective(700px) translate3d(0, 0, 0)', zIndex: 2 },
        ],
        { duration: 380, easing: 'cubic-bezier(0.3, 0.7, 0.3, 1)' },
      );
    }
    was.current = now;
  }, [key]);
  return box;
}

/**
 * Laying a set down: pick it, then deal its cards out to whoever on your team holds them. The
 * next card without a holder is always up, so naming them takes one tap each.
 */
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
  const [lifted, setLifted] = useState<FishCard | null>(null);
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
  const loose = cards.filter((c) => !holder(c));
  const left = loose.length;
  const up = lifted && loose.includes(lifted) ? lifted : loose[0];
  const team = [v.me, ...mates];
  const slides = useSlides(`${set}:${cards.map((c) => holder(c) ?? '').join()}`);
  const place = (id: string) => {
    if (up) setSaid((x) => ({ ...x, [up]: id }));
    setLifted(null);
  };
  const takeBack = (c: FishCard) => {
    setSaid((x) => Object.fromEntries(Object.entries(x).filter(([k]) => k !== c)));
    setLifted(c);
  };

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
        <h2>{up ? `Who has the ${shortName(up)}?` : name}</h2>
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
            onClick={() => {
              setPicked(i);
              setLifted(null);
            }}
          >
            <Creature set={i} />
            <SetName set={i} />
          </button>
        ))}
      </div>
      <div className="fsh-deal" ref={slides} key={set}>
        <div className="fsh-deal__loose" role="group" aria-label="Cards to place">
          {left ? (
            loose.map((c) => (
              <button
                key={c}
                type="button"
                data-card={c}
                className={`fsh-card${isRed(c) ? ' is-red' : ''}`}
                aria-pressed={c === up}
                aria-label={shortName(c)}
                onClick={() => setLifted(c)}
              >
                <CardName card={c} />
              </button>
            ))
          ) : (
            <p>Every card has a place.</p>
          )}
        </div>
        {team.map((id) => {
          const p = players.find((x) => x.id === id);
          const own = id === v.me;
          const who = own ? 'You' : (p?.name ?? 'Someone');
          return (
            <div key={id} className={`fsh-deal__hand${own ? ' is-me' : ''}`}>
              {/* The whole row takes the card; the cards in it sit on top and can be taken back. */}
              {!own && (
                <button
                  type="button"
                  className="fsh-deal__take"
                  disabled={!up || mates.length === 1}
                  aria-label={up ? `${who} has the ${shortName(up)}` : who}
                  onClick={() => place(id)}
                />
              )}
              <span className="fsh-deal__who">
                {p && <Token avatar={p.avatar} size={34} />}
                <b>{who}</b>
              </span>
              <span className="fsh-deal__cards">
                {cards
                  .filter((c) => holder(c) === id)
                  .map((c) =>
                    own || mates.length === 1 ? (
                      <span
                        key={c}
                        data-card={c}
                        className={`fsh-card${isRed(c) ? ' is-red' : ''}`}
                        role="img"
                        aria-label={shortName(c)}
                      >
                        <CardName card={c} />
                      </span>
                    ) : (
                      <button
                        key={c}
                        type="button"
                        data-card={c}
                        className={`fsh-card${isRed(c) ? ' is-red' : ''}`}
                        aria-label={`Take back the ${shortName(c)}`}
                        onClick={() => takeBack(c)}
                      >
                        <CardName card={c} />
                      </button>
                    ),
                  )}
              </span>
            </div>
          );
        })}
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
