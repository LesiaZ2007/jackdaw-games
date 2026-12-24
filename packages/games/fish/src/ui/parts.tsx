'use client';

import { marks, suit } from '@jackdaw/cards';
import type { Reaction } from '@jackdaw/engine';
import { Moment, PlayerReaction, Token, useMoment, Verdict, type ScreenPlayer } from '@jackdaw/ui';
import type { CSSProperties, ReactNode } from 'react';
import { isJoker, isRed, SETS, spoken, type FishCard } from '../cards';
import { SET_MS, won, type Ask, type FishTableView } from '../rules';
import { TEAM_NAME, TEAMS, type Team } from '../teams';

export const nameOf = (players: ScreenPlayer[], id: string, me?: string) =>
  id === me ? 'You' : (players.find((p) => p.id === id)?.name ?? 'Someone');

/** "4♥", or a joker drawn as its size and a star. */
export function CardName({ card }: { card: FishCard }) {
  if (isJoker(card))
    return (
      <span className="fsh-joker">
        {card === 'jb' ? 'Big' : 'Small'}
        <small>joker</small>
      </span>
    );
  return (
    <span>
      {card[0] === 'T' ? '10' : card[0]}
      <i>{marks[suit(card)]}</i>
    </span>
  );
}

/** One of the nine creatures cut from the floor, one for each set. */
export const Creature = ({ set }: { set: number }) => (
  <span
    className="fsh-creature"
    style={{ backgroundPositionX: `${(set / 8) * 100}%` }}
    aria-hidden="true"
  />
);

/** A set in short: "2–7♥". */
export function SetName({ set }: { set: number }) {
  const { suit: s, cards } = SETS[set]!;
  if (!s) return <span>8s</span>;
  return (
    <span className={isRed(cards[0]!) ? 'is-red' : ''}>
      {cards[0]![0] === '2' ? '2–7' : '9–A'}
      <i>{marks[s]}</i>
    </span>
  );
}

/** The nine sets: a plain slab until a team wins it, then its creature, framed for that team. */
export function Sets({ sets }: { sets: FishTableView['sets'] }) {
  return (
    <ul className="fsh-sets" aria-label="The nine sets">
      {sets.map((t, i) => (
        <li
          key={i}
          className={t ? `is-won is-${t}` : ''}
          aria-label={`${SETS[i]!.name}: ${t ? TEAM_NAME[t] : 'still in play'}`}
        >
          {t && <Creature set={i} />}
          <SetName set={i} />
        </li>
      ))}
    </ul>
  );
}

/** The octopus and the lobster, and how many sets each has. */
export function Floor({
  sets,
  mine,
  children,
}: {
  sets: FishTableView['sets'];
  mine?: Team;
  children?: ReactNode;
}) {
  return (
    <div className="fsh-floor">
      {children}
      {TEAMS.map((t) => (
        <p key={t} className={`fsh-score is-${t}`}>
          <span>
            {TEAM_NAME[t]}
            {mine === t && <small>Your team</small>}
          </span>
          <strong>{won(sets, t)}</strong>
        </p>
      ))}
    </div>
  );
}

/**
 * Your hand, fanned out over the mosaic. The rows beside it already list the same cards, so a
 * screen reader gets only the count. A card you've been asked for stands up to be handed over.
 */
export function Hand({
  cards,
  gained,
  asked,
  onGive,
}: {
  cards: readonly FishCard[];
  gained: FishCard | null;
  asked: FishCard | null;
  onGive: () => void;
}) {
  const half = (cards.length - 1) / 2;
  const turn = half ? Math.min(5, 22 / half) : 0;
  return (
    <div
      className="fsh-hand"
      role="group"
      aria-label={`Your hand, ${cardsLeft(cards.length)}`}
      style={{ '--n': Math.max(2, cards.length) } as CSSProperties}
    >
      {cards.map((c, i) => {
        const at = i - half;
        const style = {
          '--i': i,
          '--at': at,
          '--turn': `${at * turn}deg`,
          '--drop': (at * at * turn) / 220,
        } as CSSProperties;
        const cls = `fsh-held${isRed(c) ? ' is-red' : ''}${gained === c ? ' is-new' : ''}`;
        const face = (
          <span className="fsh-held__face">
            {isJoker(c) ? (
              <>
                <b>
                  <i>★</i>
                </b>
                <CardName card={c} />
              </>
            ) : (
              <>
                <b>
                  {c[0] === 'T' ? '10' : c[0]}
                  <i>{marks[suit(c)]}</i>
                </b>
                <em>{marks[suit(c)]}</em>
              </>
            )}
          </span>
        );
        return asked === c ? (
          <button
            key={c}
            type="button"
            className={`${cls} is-asked`}
            style={style}
            aria-label={`Give ${spoken(c)}`}
            onClick={onGive}
          >
            {face}
          </button>
        ) : (
          <span key={c} className={cls} style={style} aria-hidden="true">
            {face}
          </span>
        );
      })}
    </div>
  );
}

const cardsLeft = (n: number) => (n ? `${n} ${n === 1 ? 'card' : 'cards'}` : 'Out');

export function Seat({
  v,
  id,
  players,
  reactions,
  size,
  picked,
  onPick,
}: {
  v: FishTableView;
  id: string;
  players: ScreenPlayer[];
  reactions: Reaction[];
  size: number;
  picked?: boolean;
  onPick?: () => void;
}) {
  const p = players.find((x) => x.id === id);
  const n = v.counts[id]!;
  const turn = !v.over && v.turn === id;
  const cls = `fsh-seat is-${v.team[id]}${turn ? ' is-turn' : ''}${picked ? ' is-picked' : ''}${n ? '' : ' is-out'}`;
  const inner = (
    <>
      <span className="fsh-seat__tok">
        {p && <Token avatar={p.avatar} size={size} away={!p.online} />}
        <PlayerReaction reactions={reactions} playerId={id} name={p?.name} />
      </span>
      <span className="fsh-seat__who">
        <b>{p?.name ?? 'Someone'}</b>
        <small>{cardsLeft(n)}</small>
      </span>
    </>
  );
  const label = `${p?.name}, ${cardsLeft(n)}${turn ? ', their turn' : ''}`;
  return onPick ? (
    <button
      type="button"
      className={cls}
      disabled={!n}
      aria-pressed={picked}
      aria-label={`Ask ${label}`}
      onClick={onPick}
    >
      {inner}
    </button>
  ) : (
    <div className={cls} role="img" aria-label={label}>
      {inner}
    </div>
  );
}

/** The one ask everyone can see. The next one replaces it, and nothing keeps the old ones. */
export function Said({
  v,
  players,
  me,
}: {
  v: FishTableView;
  players: ScreenPlayer[];
  me?: string;
}) {
  const a = v.ask;
  if (v.declared) {
    const { by, set, right, team } = v.declared;
    return (
      <p className="fsh-said" role="status">
        <span>
          {nameOf(players, by, me)} {right ? 'declared' : 'got'}{' '}
          <b>{SETS[set]!.name.toLowerCase()}</b>
          {right ? '.' : ` wrong. ${TEAM_NAME[team]} takes it.`}
        </span>
      </p>
    );
  }
  if (!a)
    return (
      <p className="fsh-said" role="status">
        <span>
          {v.turn === me ? 'You go first.' : `${nameOf(players, v.turn, me)} goes first.`}
        </span>
      </p>
    );
  return (
    <p
      key={a.seq}
      className={`fsh-said is-ask ${a.owed ? 'is-owed' : a.hit ? 'is-hit' : 'is-miss'}`}
      role="status"
      aria-label={sentence(a, players, me)}
    >
      <span>
        <b>{nameOf(players, a.by, me)}</b> asked{' '}
        <b>{a.to === me ? 'you' : nameOf(players, a.to)}</b>
      </span>
      <span className={`fsh-card${isRed(a.card) ? ' is-red' : ''}`}>
        <CardName card={a.card} />
      </span>
      {!a.owed && <strong>{a.hit ? 'Yes' : 'No'}</strong>}
    </p>
  );
}
const sentence = (a: Ask, players: ScreenPlayer[], me?: string) =>
  `${nameOf(players, a.by, me)} asked ${a.to === me ? 'you' : nameOf(players, a.to)} for ${spoken(a.card)}.${a.owed ? '' : a.hit ? ' Yes.' : ' No.'}`;

/** A set just laid down: whose it is, and who really had each card. */
export function SetMoment({
  v,
  players,
  me,
  tv,
}: {
  v: FishTableView;
  players: ScreenPlayer[];
  me?: string;
  tv?: boolean;
}) {
  const [fresh, dismiss] = useMoment(v.sets.filter(Boolean).length);
  const d = v.declared;
  if (!fresh || !d) return null;
  const mine = me ? v.team[me] : undefined;
  const who = nameOf(players, d.by, me);
  const name = SETS[d.set]!.name;
  return (
    <Moment onDone={dismiss} ms={SET_MS} size={tv ? 'tv' : undefined} about={`${d.seq}`}>
      <Verdict
        size={tv ? 'tv' : undefined}
        outcome={!mine ? 'reveal' : mine === d.team ? 'win' : 'loss'}
        title={mine === d.team ? `${name} won!` : `${TEAM_NAME[d.team]} takes it`}
        detail={d.right ? `${who} named every card.` : `${who} got ${name.toLowerCase()} wrong.`}
        avatar={players.find((p) => p.id === d.by)?.avatar}
      />
      <ul className={`fsh fsh-shown${tv ? ' fsh-shown--tv' : ''}`} aria-label="Who had each card">
        {SETS[d.set]!.cards.map((c) => (
          <li key={c} className={d.said[c] === d.held[c] ? '' : 'is-wrong'}>
            <span className={`fsh-card${isRed(c) ? ' is-red' : ''}`}>
              <CardName card={c} />
            </span>
            <b>{nameOf(players, d.held[c]!, me)}</b>
          </li>
        ))}
      </ul>
    </Moment>
  );
}

/** Both teams' seats, facing each other (watching, and on the TV). */
export function Sides({
  v,
  players,
  reactions,
  size,
}: {
  v: FishTableView;
  players: ScreenPlayer[];
  reactions: Reaction[];
  size: number;
}) {
  return (
    <div className="fsh-sides">
      {TEAMS.map((t) => (
        <section key={t} aria-label={`${TEAM_NAME[t]} team`}>
          {v.ids
            .filter((id) => v.team[id] === t)
            .map((id) => (
              <Seat key={id} v={v} id={id} players={players} reactions={reactions} size={size} />
            ))}
        </section>
      ))}
    </div>
  );
}

export const cols = (n: number) => ({ '--n': n }) as CSSProperties;
/** The screen's frame. `rows` is how many sets the hand spans, which sizes the cards. */
export const Shell = ({
  kind,
  rows,
  children,
}: {
  kind: string;
  rows?: number;
  children: ReactNode;
}) => (
  <div className={`fsh fsh--${kind}`} style={{ '--rows': Math.max(4, rows ?? 4) } as CSSProperties}>
    {children}
  </div>
);
