'use client';

import { useState, type CSSProperties } from 'react';
import { label, type Code } from '@jackdaw/cards';
import { FrenchCard } from '@jackdaw/cards/ui';
import { cx, type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import { rankPlural } from '../fish';
import type { GoFishAction, GoFishPlayerView, GoFishReveal, GoFishTableView } from '../rules';
import type { Rank } from '../types';
import { askSummary, nameOf, Sea, useLiveTable } from './parts';
import './gofish.css';

/** Cards of one rank lie together, so each rank after the first takes less than half a card. */
const wide = (groups: number, cards: number) => 1 + (groups - 1) * 0.46 + (cards - groups) * 0.28;

/** The hand by rank, in one row or, on a phone with a lot of cards, two. */
function Hand({
  hand,
  picked,
  live,
  onPick,
}: {
  hand: readonly Code[];
  picked: Rank | null;
  live: boolean;
  onPick: (r: Rank) => void;
}) {
  const groups = [...new Set(hand.map((c) => c[0] as Rank))].map((r) => ({
    r,
    cards: hand.filter((c) => c[0] === r),
  }));
  const count = (g: typeof groups) => g.reduce((n, x) => n + x.cards.length, 0);
  const two = wide(groups.length, hand.length) > 6.2;
  const half = Math.ceil(groups.length / 2);
  const rows = two ? [groups.slice(0, half), groups.slice(half)] : [groups];
  const size = (g: typeof groups) => ({ G: Math.max(1, g.length - 1), S: count(g) - g.length });
  const all = size(groups);
  return (
    <div
      className="gfsh-hand"
      role="group"
      aria-label="Your cards"
      style={
        {
          '--g': all.G,
          '--s': all.S,
          '--units': wide(groups.length, hand.length),
          '--row-units': Math.max(...rows.map((g) => wide(g.length, count(g)))),
          '--rows': rows.length,
        } as CSSProperties
      }
    >
      {rows.map((row, n) => (
        <div
          key={n}
          className="gfsh-row"
          style={{ '--rg': size(row).G, '--rs': size(row).S } as CSSProperties}
        >
          {row.flatMap(({ r, cards }) =>
            cards.map((c, i) => (
              <button
                key={c}
                type="button"
                className={cx('gfsh-card', i > 0 && 'is-tucked', picked === r && 'is-picked')}
                disabled={!live}
                aria-pressed={picked === r}
                aria-label={label(c)}
                onClick={() => onPick(r)}
              >
                <FrenchCard card={c} small />
              </button>
            )),
          )}
        </div>
      ))}
    </div>
  );
}

export const PlayerScreen: GameUi['PlayerScreen'] = ({
  view,
  me,
  sendAction,
  reactions,
  ...props
}) => {
  const v = view as GoFishPlayerView;
  const live = useLiveTable(v);
  const players = props.players as ScreenPlayer[];
  const others = v.ids.filter((id) => id !== me);
  const myTurn = !v.over && v.turn === me;
  const activeTargets = others.filter((id) => (v.counts[id] ?? 0) > 0);

  const [pickedRank, setPickedRank] = useState<Rank | null>(null);
  const [pickedTarget, setPickedTarget] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Clear stale selections if rank is no longer in hand or target is no longer valid.
  const validRank =
    pickedRank && v.hand.some((c) => (c[0] as Rank) === pickedRank) ? pickedRank : null;
  const validTarget =
    pickedTarget && activeTargets.includes(pickedTarget)
      ? pickedTarget
      : activeTargets.length === 1
        ? activeTargets[0]!
        : null;

  const ask = async () => {
    if (!myTurn || !validRank || !validTarget || busy) return;
    setBusy(true);
    const action: GoFishAction = {
      type: 'ask',
      turnSeq: v.turnSeq,
      target: validTarget,
      rank: validRank,
    };
    const ok = await sendAction(action);
    if (ok) {
      setPickedRank(null);
      setPickedTarget(null);
    }
    setBusy(false);
  };

  const statusLine = v.over
    ? 'Every fish is caught.'
    : v.lastEvent
      ? askSummary(v.lastEvent, players, me)
      : myTurn
        ? 'You start.'
        : `Waiting for ${nameOf(players, v.turn, me)}.`;

  const actionLabel = !myTurn
    ? `Waiting for ${nameOf(players, v.turn, me)}`
    : validRank && validTarget
      ? `Ask ${nameOf(players, validTarget)} for ${rankPlural(validRank)}`
      : validRank
        ? 'Pick a player to ask'
        : validTarget
          ? 'Pick a card in your hand'
          : 'Pick a card and a player';

  return (
    <div className="gfsh gfsh--play">
      <Sea
        v={live}
        players={players}
        me={me}
        asking={myTurn ? validRank : null}
        target={myTurn ? validTarget : null}
        onTarget={myTurn && !busy ? setPickedTarget : undefined}
        reactions={reactions}
      />
      <Say line={statusLine} pond={v.over ? undefined : v.pondCount} />

      <section className="gfsh-dock" aria-label="Your hand">
        <button
          type="button"
          className={cx('gfsh-ask', myTurn && validRank && validTarget && 'is-ready')}
          disabled={!myTurn || !validRank || !validTarget || busy}
          onClick={() => void ask()}
        >
          {actionLabel}
        </button>
        {v.hand.length > 0 ? (
          <Hand
            hand={v.hand}
            picked={myTurn ? validRank : null}
            live={myTurn && !busy}
            onPick={(r) => setPickedRank((prev) => (prev === r ? null : r))}
          />
        ) : (
          <p className="gfsh-empty">{v.pondCount === 0 ? 'Out of cards' : 'No cards'}</p>
        )}
      </section>
    </div>
  );
};

/** What just happened, and how many cards are left to fish for. */
function Say({ line, pond }: { line: string; pond?: number }) {
  return (
    <div className="gfsh-say">
      <p role="status">{line}</p>
      {pond !== undefined && (
        <p className="gfsh-pond">
          {pond ? (
            <>
              {pond} <span>{pond === 1 ? 'card ' : 'cards '}</span>in the sea
            </>
          ) : (
            'No cards left in the sea'
          )}
        </p>
      )}
    </div>
  );
}

/** The table for everyone: the same sea, with nobody's hand. */
function Table({
  v,
  players,
  reactions,
  tv,
}: {
  v: GoFishTableView;
  players: ScreenPlayer[];
  reactions: Parameters<typeof Sea>[0]['reactions'];
  tv?: boolean;
}) {
  const live = useLiveTable(v);
  return (
    <div className={cx('gfsh', 'gfsh--table', tv && 'gfsh-tv')}>
      <Sea v={live} players={players} reactions={reactions} tv={tv} />
      <Say
        line={
          v.over
            ? 'Every fish is caught.'
            : v.lastEvent
              ? askSummary(v.lastEvent, players)
              : `${nameOf(players, v.turn)} starts`
        }
        pond={v.over ? undefined : v.pondCount}
      />
    </div>
  );
}

export const TvScreen: GameUi['TvScreen'] = ({ tableView, players, reactions }) => (
  <Table
    v={tableView as GoFishTableView}
    players={players as ScreenPlayer[]}
    reactions={reactions}
    tv
  />
);

export const WatchScreen: NonNullable<GameUi['WatchScreen']> = ({
  tableView,
  players,
  reactions,
}) => (
  <Table
    v={tableView as GoFishTableView}
    players={players as ScreenPlayer[]}
    reactions={reactions}
  />
);

/** Everyone's line at the end, with all they caught. */
export const Reveal: NonNullable<GameUi['Reveal']> = ({ result, players }) => (
  <div className="gfsh gfsh-reveal">
    <Sea v={result.reveal as GoFishReveal} players={players} />
  </div>
);

export const TvReveal: NonNullable<GameUi['TvReveal']> = ({ result, players }) => (
  <div className="gfsh gfsh-reveal gfsh-reveal--tv">
    <Sea v={result.reveal as GoFishReveal} players={players} tv />
  </div>
);
