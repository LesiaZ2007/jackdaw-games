'use client';

import { useState, type CSSProperties, type ReactNode } from 'react';
import { ranks } from '@jackdaw/cards';
import type { Reaction } from '@jackdaw/engine';
import { cx, PlayerReaction, Token, type ScreenPlayer } from '@jackdaw/ui';
import { FISH_BY_RANK, fishImage, rankFace, rankPlural } from '../fish';
import type { AskEvent, GoFishTableView } from '../rules';
import type { Rank } from '../types';

export const nameOf = (players: ScreenPlayer[], id: string, me?: string): string =>
  id === me ? 'You' : (players.find((p) => p.id === id)?.name ?? 'Someone');

const few = ['no', 'one', 'two', 'three'];
const an = (r: Rank) => (r === '8' || r === 'A' ? 'an' : 'a');

/** Human-readable summary line for a public ask event. */
export function askSummary(e: AskEvent, players: ScreenPlayer[], me?: string): string {
  const asker = nameOf(players, e.asker, me);
  const target = e.target === me ? 'you' : nameOf(players, e.target);
  const want = rankPlural(e.rank);
  // What was asked matters to everyone, so a catch is added to it rather than replacing it.
  const caught = e.booksMade.length
    ? ` ${asker} caught the ${e.booksMade.map((r) => FISH_BY_RANK[r].name.toLowerCase()).join(' and the ')}!`
    : '';
  if (e.got > 0)
    return `${asker} took ${few[e.got]} ${e.got === 1 ? rankFace(e.rank) : want} from ${target}${caught && `.${caught}`}`;
  if (e.fishedMatch) return `${asker} fished up ${an(e.rank)} ${rankFace(e.rank)}!${caught}`;
  if (e.fished) return `${asker} asked ${target} for ${want}. Go fish!${caught}`;
  return `${asker} asked ${target} for ${want}. No cards left in the sea.${caught}`;
}

/** The table without its latest ask if that had already happened when this screen opened. */
export function useLiveTable<V extends GoFishTableView>(v: V): V {
  const [opened] = useState(v.lastEvent?.seq);
  return opened !== undefined && v.lastEvent?.seq === opened ? { ...v, lastEvent: null } : v;
}

/** How long each fish is next to the others. */
const LONG: Partial<Record<Rank, number>> = {
  A: 0.86,
  '2': 1.08,
  '3': 0.9,
  '5': 0.88,
  '6': 0.92,
  '9': 0.84,
  T: 0.98,
  K: 1.3,
};

/** Rows of fish: threes and twos on a tall sea, up to five across on a wide one. */
function rowsOf(n: number, wide: boolean): number[] {
  if (wide) {
    const rows = Math.ceil(n / 5);
    return Array.from({ length: rows }, (_, i) => Math.floor((n + rows - 1 - i) / rows));
  }
  const rows: number[] = [];
  for (let left = n; left > 0; left -= rows.at(-1)!)
    rows.push(Math.min(left, rows.length % 2 ? 2 : 3));
  return rows;
}

/** Where fish `i` of `n` swims: its place across, its row, and how many share the row and the sea. */
function place(i: number, n: number, wide: boolean) {
  const rows = rowsOf(n, wide);
  let row = 0;
  while (i >= rows[row]!) i -= rows[row++]!;
  const across = rows[row]!;
  return { x: ((i + 0.5) / across) * 100, row, across, rows: rows.length, up: i % 2 ? 1 : -1 };
}

const swim = (r: Rank, free: Rank[]) => {
  const i = free.indexOf(r);
  const tall = place(i, free.length, false);
  const wide = place(i, free.length, true);
  return {
    '--long': LONG[r] ?? 1,
    '--x': tall.x,
    '--row': tall.row,
    '--rows': tall.rows,
    '--across': tall.across,
    '--up': tall.up,
    '--wx': wide.x,
    '--wrow': wide.row,
    '--wrows': wide.rows,
    '--wacross': wide.across,
    '--wup': wide.up,
  };
};

/**
 * The sea with everyone sitting along the horizon, each with a line in the water. A fish swims for
 * every rank; whoever collects all four of a rank hauls it up onto their own line.
 */
export function Sea({
  v,
  players,
  me,
  asking,
  target,
  onTarget,
  reactions,
  tv,
  children,
}: {
  /** The table, or the finished game (which has no cards left to count). */
  v: Pick<GoFishTableView, 'ids' | 'books'> & Partial<GoFishTableView>;
  players: ScreenPlayer[];
  me?: string;
  /** The rank picked in this player's hand: its fish is lit up. */
  asking?: Rank | null;
  target?: string | null;
  /** Set while this player may pick someone to ask. */
  onTarget?: (id: string) => void;
  reactions?: Reaction[];
  tv?: boolean;
  children?: ReactNode;
}) {
  const ownerOf = (r: Rank) => v.ids.findIndex((id) => v.books[id]?.includes(r));
  // Fish caught before this screen opened are simply there; the others are seen being hauled up.
  const [before] = useState(() => new Set(ranks.filter((r) => ownerOf(r) >= 0)));
  const free = ranks.filter((r) => ownerOf(r) < 0);
  const most = Math.max(0, ...v.ids.map((id) => v.books[id]?.length ?? 0));
  const e = v.lastEvent;
  const at = (id: string) => `${((v.ids.indexOf(id) + 0.5) / v.ids.length) * 100}%`;
  return (
    <div
      className={cx(
        'gfsh-sea',
        asking && 'is-asking',
        most > 3 && 'is-paired',
        v.ids.length < 4 && 'is-roomy',
        tv && 'gfsh-sea--tv',
      )}
      style={
        {
          '--n': v.ids.length,
          '--most': most,
          '--pairs': Math.ceil(most / 2),
          '--caught': most ? 1 : 0,
        } as CSSProperties
      }
    >
      <div className="gfsh-water" aria-hidden="true" />

      <ul className="gfsh-shoal" aria-label="Fish">
        {ranks.map((r) => {
          const seat = ownerOf(r);
          const caught = seat >= 0;
          const id = v.ids[seat];
          const fish = FISH_BY_RANK[r];
          return (
            <li
              key={r}
              className={cx(
                'gfsh-fish',
                caught && 'is-caught',
                caught && !before.has(r) && 'is-fresh',
                asking === r && 'is-asked',
              )}
              style={
                {
                  // A caught fish keeps the place it was hauled up from.
                  ...swim(
                    r,
                    ranks.filter((q) => q === r || free.includes(q)),
                  ),
                  '--seat': seat,
                  '--k': id ? v.books[id]!.indexOf(r) : 0,
                  '--side': id && v.books[id]!.indexOf(r) % 2 ? 1 : -1,
                  '--pair': id ? Math.floor(v.books[id]!.indexOf(r) / 2) : 0,
                } as CSSProperties
              }
              aria-label={`${fish.name}, ${rankPlural(r)}: ${id ? `caught by ${nameOf(players, id)}` : 'still in the sea'}`}
            >
              <img src={fishImage(r)} alt="" draggable={false} />
              <b aria-hidden="true">{caught ? rankFace(r) : rankPlural(r)}</b>
            </li>
          );
        })}
      </ul>

      <div className="gfsh-seats" role="group" aria-label="Players">
        {v.ids.map((id) => {
          const p = players.find((x) => x.id === id);
          const count = v.counts?.[id] ?? 0;
          const books = v.books[id]?.length ?? 0;
          const turn = v.over === false && v.turn === id;
          const pick = onTarget && id !== me;
          const seat = cx(
            'gfsh-seat',
            turn && 'is-turn',
            target === id && 'is-picked',
            v.counts && !count && 'is-out',
          );
          const inner = (
            <>
              <span className="gfsh-seat__who">
                {p && <Token avatar={p.avatar} size={tv ? 104 : 84} away={p.online === false} />}
                <PlayerReaction reactions={reactions} playerId={id} name={p?.name} />
              </span>
              <span className="gfsh-seat__sign">
                <b>{id === me ? 'You' : (p?.name ?? 'Someone')}</b>
                <span>
                  {v.counts ? `${count} ${count === 1 ? 'card' : 'cards'}` : `${books} fish`}
                </span>
              </span>
              <i
                key={e?.fished && e.asker === id ? e.seq : 0}
                className={cx('gfsh-line', e?.fished && e.asker === id && 'is-dipping')}
                aria-hidden="true"
              />
            </>
          );
          const label = `${nameOf(players, id, me)}, ${count} ${count === 1 ? 'card' : 'cards'}, ${books} caught${turn ? ', their turn' : ''}`;
          return pick ? (
            <button
              key={id}
              type="button"
              className={seat}
              disabled={!count}
              aria-pressed={target === id}
              aria-label={label}
              onClick={() => onTarget(id)}
            >
              {inner}
            </button>
          ) : (
            <span key={id} className={seat} role="img" aria-label={label}>
              {inner}
            </span>
          );
        })}
      </div>

      {/* Cards on their way: from the one asked, or up out of the sea. */}
      {e && (e.got > 0 || e.fished) && (
        <span
          key={e.seq}
          className={cx(
            'gfsh-pass',
            !e.got && 'is-fished',
            e.asker === me && 'is-mine',
            e.target === me && e.got > 0 && 'is-from-me',
          )}
          style={{ '--from': e.got ? at(e.target) : '50%', '--to': at(e.asker) } as CSSProperties}
          aria-hidden="true"
        >
          {Array.from({ length: Math.max(1, e.got) }, (_, i) => (
            <i key={i}>{e.got > 0 || e.fishedMatch ? rankFace(e.rank) : ''}</i>
          ))}
        </span>
      )}
      {children}
    </div>
  );
}
