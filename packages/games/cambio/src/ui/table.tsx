'use client';

import { useContext, useEffect, useState, type CSSProperties } from 'react';
import type { Reaction } from '@jackdaw/engine';
import {
  Plaque,
  PlayerReaction,
  Sheet,
  Shuffle,
  Tally,
  Token,
  useCountdown,
  useMoment,
  type ScreenPlayer,
} from '@jackdaw/ui';
import { cardName, houseValue, type House } from '../cards';
import type { CambioTableView, Move } from '../rules';
import { GameCard, HouseContext } from './pieces';
import { Grid } from './beach';
import { bucketOf, ovalPlan } from './layout';
import { SLOT_NAME, STAMP, around, delta, houseRules, moveLine, num } from './logic';

/** What to draw for one slot of one grid. */
export interface SlotShow {
  id: number | null;
  up: boolean;
  note: number | null;
  /** An empty place: its card was thrown as a match. */
  gone?: boolean;
}
export type SlotFn = (owner: string, slot: number) => SlotShow;
export const HIDDEN: SlotShow = { id: null, up: false, note: null };
export const EMPTY: SlotShow = { id: null, up: false, note: null, gone: true };

/** Everything the table needs to be played from (a phone) as well as looked at. */
export interface Ctl {
  legal: (owner: string, slot: number) => boolean;
  picked: (owner: string, slot: number) => boolean;
  pick: (owner: string, slot: number) => void;
  /** The opponent whose four cards are open to choose from. */
  zoom: string | null;
  setZoom: (id: string | null) => void;
  onDraw?: () => void;
  onTake?: () => void;
  /** The card you hold, face up to you. */
  held?: number | null;
  /** What you looked at: their card, and yours too with a King. */
  look?: { both: boolean; mine: number | null; theirs: number | null; who: string } | null;
  /** Taps only lift a card, so nothing needs to be ringed as a target. */
  quiet?: boolean;
}

export function TurnClock({ t, now }: { t: CambioTableView; now: () => number }) {
  const left = useCountdown(t.actBy, now);
  if (left === null || t.phase !== 'play') return null;
  return (
    <span
      className={left <= 5 ? 'cmb-clock is-low' : 'cmb-clock'}
      aria-label={`${left} seconds left`}
    >
      {left}s
    </span>
  );
}

/** The last few public moves, newest first. */
export function PlayByPlay({
  moves,
  name,
  me,
  limit,
  className,
}: {
  moves: Move[];
  name: (id: string) => string;
  me?: string | null;
  limit: number;
  className?: string;
}) {
  const shown = moves.slice(-limit).reverse();
  return (
    <ol className={`cmb-pbp ${className ?? ''}`} aria-label="What just happened" aria-live="polite">
      {shown.length === 0 && <li className="is-quiet">Nothing played yet.</li>}
      {shown.map((m, i) => (
        <li key={m.seq} className={i === 0 ? 'is-new' : undefined}>
          {moveLine(m, name, me)}
        </li>
      ))}
    </ol>
  );
}

/** A printed band that sweeps across when Cambio is called. */
export function CambioBand({ t, name }: { t: CambioTableView; name: (id: string) => string }) {
  const [fresh, dismiss] = useMoment(`${t.round}:${t.caller ?? ''}`);
  const on = fresh !== null && !!t.caller && t.phase === 'play';
  useEffect(() => {
    if (!on) return;
    const id = window.setTimeout(dismiss, 2600);
    return () => window.clearTimeout(id);
  }, [on, dismiss]);
  if (!on || !t.caller) return null;
  return (
    <div className="cmb-band" role="status" key={fresh}>
      <span className="cmb-band__word">Cambio!</span>
      <span className="cmb-band__who">{name(t.caller)}</span>
    </div>
  );
}

/**
 * The house rules that differ from the traditional game, so nobody is surprised mid-game. On a
 * phone it is a small plaque that opens a sheet; on a laptop and the TV it is a short list. Nothing
 * is drawn when the game is played the standard way.
 */
export function HouseRules({
  house,
  mode,
}: {
  house: House;
  /** `plaque`: the small button and its sheet (phones). `list`: the rules written out. */
  mode: 'plaque' | 'list' | 'tv';
}) {
  const [open, setOpen] = useState(false);
  const rules = houseRules(house);
  if (rules.length === 0) return null;
  const list = (
    <ul className="cmb-house__list">
      {rules.map((r) => (
        <li key={r}>{r}</li>
      ))}
    </ul>
  );
  if (mode === 'plaque') {
    return (
      <span className="cmb-house cmb-house--plaque">
        <Plaque small className="cmb-house__btn" onClick={() => setOpen(true)}>
          House rules
        </Plaque>
        <Sheet open={open} onClose={() => setOpen(false)} title="House rules">
          {list}
        </Sheet>
      </span>
    );
  }
  return (
    <section className={`cmb-house cmb-house--${mode}`} aria-label="House rules">
      <h3 className="jd-label">House rules</h3>
      {list}
    </section>
  );
}

/** The ranked running scores, lowest first (lowest wins). */
export function Scores({
  t,
  players,
  me,
  tv,
}: {
  t: CambioTableView;
  players: ScreenPlayer[];
  me?: string | null;
  tv?: boolean;
}) {
  const byId = new Map(players.map((p) => [p.id, p]));
  const ranked = [...t.players].sort((a, b) => (t.scores[a] ?? 0) - (t.scores[b] ?? 0));
  const low = t.scores[ranked[0]!] ?? 0;
  const gained = t.phase === 'scoring' ? t.last?.scored : undefined;
  return (
    <section
      className={`cmb-scores${tv ? ' cmb-scores--tv' : ''}`}
      aria-label="Scores, lowest wins"
    >
      <h3 className="jd-label">Scores · lowest wins</h3>
      <ol>
        {ranked.map((id) => {
          const p = byId.get(id);
          return (
            <li key={id} className={id === me ? 'is-me' : undefined}>
              <span className="cmb-scores__rank">
                {ranked.findIndex((p) => t.scores[p] === t.scores[id]) + 1}
              </span>
              {p && <Token avatar={p.avatar} away={!p.online} />}
              <span className="cmb-scores__name" title={p?.name}>
                {id === me ? 'You' : (p?.name ?? 'Someone')}
              </span>
              {gained && (
                <span
                  className={
                    t.last?.caller === id ? 'cmb-scores__gain is-call' : 'cmb-scores__gain'
                  }
                >
                  {t.last?.dropped?.includes(id) ? 'to 50' : delta(gained[id] ?? 0)}
                </span>
              )}
              <span className={t.scores[id] === low ? 'cmb-scores__n is-low' : 'cmb-scores__n'}>
                <Tally value={t.scores[id] ?? 0} />
              </span>
            </li>
          );
        })}
      </ol>
      {t.target > 0 && <p className="cmb-scores__goal">The game ends at {t.target}.</p>}
    </section>
  );
}

/**
 * Every hand, face up, with its total on a card-shaped chit. The cards turn up on the table before this summary.
 */
export function HandsList({
  order,
  hands,
  players,
  me,
  caller,
  out,
  size,
}: {
  order: string[];
  hands: Record<string, number[]>;
  players: ScreenPlayer[];
  me?: string | null;
  caller?: string | null;
  /** The player who threw their last card. */
  out?: string;
  size: 'phone' | 'tv' | 'reveal';
}) {
  const byId = new Map(players.map((p) => [p.id, p]));
  const house = useContext(HouseContext);
  return (
    <ol
      className={`cmb-hands cmb-hands--${size}`}
      data-count={order.length}
      style={{ '--rows': order.length } as CSSProperties}
    >
      {order.map((id) => {
        const p = byId.get(id);
        const hand = hands[id] ?? [];
        const sum = hand.reduce((a, c) => a + houseValue(c, house), 0);
        const nm = id === me ? 'You' : (p?.name ?? 'Someone');
        return (
          <li
            key={id}
            className={['cmb-hand', id === me && 'is-me', id === caller && 'is-caller']
              .filter(Boolean)
              .join(' ')}
          >
            {p && <Token avatar={p.avatar} away={!p.online} />}
            <span className="cmb-hand__name" title={p?.name}>
              {nm}
              {id === out ? <small>No cards left</small> : id === caller && <small>Called</small>}
            </span>
            <span className="cmb-hand__cards">
              {hand.map((c, slot) => (
                <GameCard
                  key={slot}
                  id={c}
                  up
                  label={`${nm}, ${SLOT_NAME[slot]}: ${cardName(c)}, worth ${num(houseValue(c, house))}`}
                />
              ))}
            </span>
            <span className="cmb-chit" aria-label={`${nm} total ${sum}`}>
              {sum}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

interface TableProps {
  t: CambioTableView;
  players: ScreenPlayer[];
  slots: SlotFn;
  reactions?: Reaction[];
  tv?: boolean;
}

/**
 * The whole table, for the TV and for someone watching: everyone round the sand with their cards
 * in front of them, and the stock, the discard pile and any card held in the middle.
 */
export function CambioTable({ t, players, slots, reactions, tv }: TableProps) {
  const byId = new Map(players.map((p) => [p.id, p]));
  const name = (id: string) => byId.get(id)?.name ?? 'Someone';
  const seats = around(t.players);
  const k = seats.length;
  const holder = t.holding ? t.toAct : null;
  const heldFace = t.holding?.card ?? null;
  const kind = t.phase === 'play' ? t.power?.kind : undefined;
  const plan = ovalPlan(k, !!tv);
  return (
    <div
      className={`cmb-felt cmb-felt--oval${tv ? ' cmb-felt--tv' : ''}`}
      data-count={bucketOf(k)}
      data-seats={k}
    >
      <div className="cmb-ring">
        {seats.map((id, i) => {
          const pos = { '--px': plan.at[i]![0], '--py': plan.at[i]![1] } as CSSProperties;
          const p = byId.get(id);
          const called = t.caller === id;
          const turn = t.phase === 'play' && t.toAct === id;
          const lastTurn = !!t.caller && !called && t.turnsLeft.includes(id);
          const nm = name(id);
          return (
            <div
              key={id}
              role="group"
              aria-label={`${nm}${called ? ', called Cambio' : ''}${lastTurn ? ', last turn' : ''}${turn ? ', to play' : ''}`}
              className={['cmb-seat', turn && 'is-turn', called && 'is-called']
                .filter(Boolean)
                .join(' ')}
              style={pos}
            >
              <span className="cmb-seat__tag">
                {lastTurn && <span className="cmb-chip cmb-chip--last">Last turn</span>}
                {t.phase === 'peek' && (
                  <span className={`cmb-chip${t.ready.includes(id) ? ' cmb-chip--ok' : ''}`}>
                    {t.ready.includes(id) ? 'Ready' : 'Looking'}
                  </span>
                )}
              </span>
              <Grid t={t} id={id} nm={`${nm}’s`} slots={slots} className="cmb-seat__grid" />
              <span className="cmb-seat__plate">
                {p && <Token avatar={p.avatar} away={!p.online} />}
                <span className="cmb-seat__name" title={nm}>
                  {nm}
                </span>
              </span>
              <PlayerReaction reactions={reactions} playerId={id} name={nm} />
            </div>
          );
        })}

        <div className="cmb-mid">
          <div className="cmb-piles">
            <div className="cmb-pile cmb-pile--stock" data-cmb-pile="stock">
              <span
                className="cmb-pile__btn"
                role="img"
                aria-label={`The stock, ${t.stockCount} cards`}
              >
                <GameCard className="cmb-pile__under cmb-pile__under--2" />
                <GameCard className="cmb-pile__under cmb-pile__under--1" />
                <GameCard />
              </span>
              <Shuffle
                key={t.round}
                on={t.moves.length === 0 || t.phase === 'peek'}
                card={<GameCard />}
              />
              <span className="cmb-pile__cap">{t.stockCount} left</span>
            </div>
            <div className="cmb-pile cmb-pile--discard" data-cmb-pile="discard">
              {t.top === null ? (
                <span
                  className="cmb-pile__btn cmb-pile__empty"
                  aria-label="Discard pile, empty"
                  role="img"
                />
              ) : (
                <span
                  className="cmb-pile__btn"
                  role="img"
                  aria-label={`On the discard pile: the ${cardName(t.top)}`}
                >
                  <GameCard id={t.top} up className="cmb-pile__top" />
                </span>
              )}
              <span className="cmb-pile__cap">Discard</span>
            </div>
            {holder && (
              <div className="cmb-pile cmb-pile--held" data-cmb-pile="held">
                <span className="cmb-pile__btn">
                  <GameCard
                    id={heldFace}
                    up={heldFace !== null}
                    label={
                      heldFace !== null
                        ? `${name(holder)} holds the ${cardName(heldFace)}`
                        : `${name(holder)} holds a face-down card`
                    }
                  />
                </span>
                <span className="cmb-pile__cap">In hand</span>
              </div>
            )}
          </div>
          {kind && (
            <span className="cmb-stamp" key={`${t.turns}-${kind}`} aria-hidden="true">
              {STAMP[kind]}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
