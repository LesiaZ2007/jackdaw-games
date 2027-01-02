'use client';

import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import type { Reaction } from '@jackdaw/engine';
import {
  Plaque,
  PlayerReaction,
  Sheet,
  Shuffle,
  Token,
  useCountdown,
  type ScreenPlayer,
} from '@jackdaw/ui';
import { cardName, type House } from '../cards';
import { PEEK_MS, type CambioAction, type CambioPlayerView, type CambioTableView } from '../rules';
import {
  SLOT_NAME,
  around,
  dockLine,
  eyesOf,
  houseRules,
  num,
  places,
  powerKey,
  rankWord,
  type Sel,
} from './logic';
import { GameCard } from './pieces';
import type { Ctl, SlotFn } from './table';

/** Cards lie on the sand a little crooked, each always the same way. */
const lean = (owner: string, slot: number) => {
  let h = slot * 37 + 11;
  for (const c of owner) h = (h * 31 + c.charCodeAt(0)) % 997;
  return `${((h % 7) - 3) * 0.55}deg`;
};

/** One player's cards: two rows of two, and a third column once a wrong throw has cost a card. */
export function Grid({
  t,
  id,
  nm,
  slots,
  ctl,
  tap,
  className,
  children,
}: {
  t: CambioTableView;
  id: string;
  /** Whose they are, as the labels say it: "Your" or "Wren’s". */
  nm: string;
  slots: SlotFn;
  ctl?: Ctl;
  /** Cards answer a tap one by one. */
  tap?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  const eyes = eyesOf(t);
  const n = places(t, id);
  const called = t.caller === id && !t.hands;
  return (
    <span
      className={`cmb-grid ${className ?? ''}`}
      data-cols={n > 4 ? 3 : 2}
      role="group"
      aria-label={`${nm} cards`}
    >
      {Array.from({ length: n }, (_, slot) => {
        const s = slots(id, slot);
        const style = { '--lean': lean(id, slot), '--i': slot } as CSSProperties;
        const spot = `cmb-at cmb-at--${slot}`;
        if (s.gone)
          return (
            <span
              key={slot}
              className={`cmb-gone ${spot}`}
              data-cmb-slot={`${id}:${slot}`}
              aria-hidden="true"
            />
          );
        const ok = !!tap && !!ctl?.legal(id, slot);
        const eye = eyes.get(`${id}:${slot}`);
        const face = s.id !== null && s.up ? cardName(s.id) : 'face down';
        const note = s.note !== null ? `, noted ${cardName(s.note)}` : '';
        return (
          <GameCard
            key={slot}
            id={s.id}
            up={s.up}
            note={s.note}
            can={ok && !ctl?.quiet}
            picked={ctl?.picked(id, slot)}
            lock={called}
            eye={eye ? 'Someone looked at this card' : undefined}
            slotKey={`${id}:${slot}`}
            className={spot}
            style={style}
            onClick={ok ? () => ctl!.pick(id, slot) : undefined}
            label={`${nm} card, ${SLOT_NAME[slot]}: ${face}${note}${eye ? ', someone looked at it' : ''}`}
          />
        );
      })}
      {called && <span className="cmb-ribbon">Cambio</span>}
      {children}
    </span>
  );
}

function Plate({ t, id, p, nm }: { t: CambioTableView; id: string; p?: ScreenPlayer; nm: string }) {
  const last = !!t.caller && t.caller !== id && t.turnsLeft.includes(id);
  const tag =
    t.phase === 'peek' ? (t.ready.includes(id) ? 'Ready' : 'Looking') : last ? 'Last turn' : null;
  return (
    <span className="cmb-plate">
      {p && <Token avatar={p.avatar} away={!p.online} />}
      <span className="cmb-plate__name" title={nm}>
        {nm}
      </span>
      {tag ? (
        <small className="cmb-plate__tag">{tag}</small>
      ) : (
        <b aria-label={`${t.scores[id] ?? 0} points`}>{num(t.scores[id] ?? 0)}</b>
      )}
    </span>
  );
}

/** Everyone else across the top, in turn order from your left. */
export function Others({
  t,
  me,
  players,
  slots,
  ctl,
  reactions,
}: {
  t: CambioPlayerView;
  me: string;
  players: ScreenPlayer[];
  slots: SlotFn;
  ctl: Ctl;
  reactions?: Reaction[];
}) {
  const byId = new Map(players.map((p) => [p.id, p]));
  const name = (id: string) => byId.get(id)?.name ?? 'Someone';
  const ids = around(t.players, me).filter((id) => id !== me);
  // With more than three the cards are too small to tap one by one: tap the hand, then the card.
  const small = ids.length > 3;
  const zoomed = ctl.zoom && ids.includes(ctl.zoom) ? ctl.zoom : null;
  return (
    <div className="cmb-others" data-k={ids.length}>
      {ids.map((id) => {
        const nm = name(id);
        const open = Array.from({ length: places(t, id) }, (_, s) => s).some((s) =>
          ctl.legal(id, s),
        );
        const turn = t.phase === 'play' && t.toAct === id;
        const grid = <Grid t={t} id={id} nm={`${nm}’s`} slots={slots} ctl={ctl} tap={!small} />;
        return (
          <div
            key={id}
            className={['cmb-other', turn && 'is-turn', open && 'is-target']
              .filter(Boolean)
              .join(' ')}
          >
            <Plate t={t} id={id} p={byId.get(id)} nm={nm} />
            {small && open ? (
              <button
                type="button"
                className="cmb-other__open"
                aria-label={`Choose one of ${nm}’s cards`}
                onClick={() => ctl.setZoom(id)}
              >
                {grid}
              </button>
            ) : (
              grid
            )}
            <PlayerReaction reactions={reactions} playerId={id} name={nm} />
          </div>
        );
      })}
      {zoomed && (
        <Sheet open onClose={() => ctl.setZoom(null)} title={`${name(zoomed)}’s cards`}>
          <div className="cmb cmb-zoomed">
            <Grid
              t={t}
              id={zoomed}
              nm={`${name(zoomed)}’s`}
              slots={slots}
              ctl={{
                ...ctl,
                pick: (o, s) => {
                  ctl.pick(o, s);
                  ctl.setZoom(null);
                },
              }}
              tap
            />
          </div>
        </Sheet>
      )}
    </div>
  );
}

/** The stock, the discard pile, and whatever card is being held or looked at. */
export function Middle({
  t,
  me,
  ctl,
  name,
}: {
  t: CambioPlayerView;
  me: string;
  ctl: Ctl;
  name: (id: string) => string;
}) {
  const holder = t.holding ? t.toAct : null;
  const heldFace = holder === me ? (ctl.held ?? null) : (t.holding?.card ?? null);
  const fresh = t.moves.length === 0 || t.phase === 'peek';
  const look = ctl.look;
  const stack = (
    <>
      <GameCard className="cmb-pile__under cmb-pile__under--2" />
      <GameCard className="cmb-pile__under cmb-pile__under--1" />
      <GameCard />
    </>
  );
  const top = t.top;
  const face = top !== null && <GameCard id={top} up className="cmb-pile__top" />;
  return (
    <div className={`cmb-table${look ? ' has-look' : ''}`}>
      <div className="cmb-pile cmb-pile--stock" data-cmb-pile="stock">
        {ctl.onDraw ? (
          <button
            type="button"
            className="cmb-pile__btn is-live"
            onClick={ctl.onDraw}
            aria-label="Draw a card"
          >
            {stack}
          </button>
        ) : (
          <span
            className="cmb-pile__btn"
            role="img"
            aria-label={`The stock, ${t.stockCount} cards`}
          >
            {stack}
          </span>
        )}
        <Shuffle key={t.round} on={fresh} card={<GameCard />} />
        <span className="cmb-pile__cap">{ctl.onDraw ? 'Draw' : `${t.stockCount} left`}</span>
      </div>
      <div className="cmb-pile cmb-pile--discard" data-cmb-pile="discard">
        {!face ? (
          <span
            className="cmb-pile__btn cmb-pile__empty"
            role="img"
            aria-label="Discard pile, empty"
          />
        ) : ctl.onTake ? (
          <button
            type="button"
            className="cmb-pile__btn is-live"
            onClick={ctl.onTake}
            aria-label={`Take the ${cardName(top!)}`}
          >
            {face}
          </button>
        ) : (
          <span
            className="cmb-pile__btn"
            role="img"
            aria-label={`On the discard pile: the ${cardName(top!)}`}
          >
            {face}
          </span>
        )}
        <span className="cmb-pile__cap">{ctl.onTake ? 'Take' : 'Discard'}</span>
      </div>
      {t.holding && (
        <div
          className={`cmb-pile cmb-pile--held${holder === me ? ' is-mine' : ''}`}
          data-cmb-pile="held"
        >
          <span className="cmb-pile__btn">
            <GameCard
              id={heldFace}
              up={heldFace !== null}
              label={`${holder === me ? 'You hold' : `${name(holder!)} holds`} ${heldFace !== null ? `the ${cardName(heldFace)}` : 'a face-down card'}`}
            />
          </span>
          <span className="cmb-pile__cap">{holder === me ? 'Your card' : name(holder!)}</span>
        </div>
      )}
      {look && (
        <div className="cmb-look" role="group" aria-label="What you looked at">
          {look.both && (
            <span>
              <GameCard
                id={look.mine}
                up
                label={`Yours: ${look.mine !== null ? cardName(look.mine) : 'unknown'}`}
              />
              <small>Yours</small>
            </span>
          )}
          <span>
            <GameCard
              id={look.theirs}
              up
              label={`${look.who}’s: ${look.theirs !== null ? cardName(look.theirs) : 'unknown'}`}
            />
            <small>{look.who}</small>
          </span>
        </div>
      )}
    </div>
  );
}

/** The ring that counts the peek down. */
function Ring({ left, total }: { left: number; total: number }) {
  const frac = Math.max(0, Math.min(1, left / total));
  return (
    <span className="cmb-ring-clock" role="timer" aria-label={`${left} seconds left to look`}>
      <svg viewBox="0 0 44 44" aria-hidden="true">
        <circle cx="22" cy="22" r="19" className="cmb-ring-clock__track" />
        <circle
          cx="22"
          cy="22"
          r="19"
          className="cmb-ring-clock__arc"
          pathLength={1}
          strokeDasharray={`${frac} 1`}
        />
      </svg>
      <b>{left}</b>
    </span>
  );
}

/** What you can do now, in one sentence and at most two buttons, in thumb reach. */
export function Dock({
  v,
  name,
  now,
  busy,
  send,
  sel,
  lift,
  onLift,
  throwIt,
}: {
  v: CambioPlayerView;
  name: (id: string) => string;
  now: () => number;
  busy: boolean;
  send: (a: CambioAction) => Promise<boolean>;
  sel: Sel;
  /** The card of yours you've picked up to throw on the pile. */
  lift: number | null;
  onLift: (slot: number | null) => void;
  /** Throw the card you drew, with what that does. */
  throwIt: { label: string; onClick: () => void } | null;
}) {
  const left = useCountdown(v.peekAt, now);
  const mine = v.phase === 'play' && v.toAct === v.me;
  const peeking = v.phase === 'peek' && !v.ready.includes(v.me);
  const say = dockLine(v, name, sel, lift);
  const canCall = mine && v.step === 'start' && !v.caller && v.turns > 0;
  const lifted = lift !== null && v.top !== null;
  return (
    <section className="cmb-dock" aria-label={mine ? 'Your move' : 'What’s happening'}>
      <p className="cmb-dock__say" role="status">
        {say}
      </p>
      {peeking && (
        <div className="cmb-dock__row">
          {left !== null && <Ring left={left} total={PEEK_MS / 1000} />}
          <Plaque go disabled={busy} onClick={() => void send({ type: 'ready' })}>
            Ready
          </Plaque>
        </div>
      )}
      {lifted ? (
        <>
          <Plaque
            go
            disabled={busy}
            onClick={() => {
              onLift(null);
              void send({ type: 'match', slot: lift, top: v.top! });
            }}
          >
            {`Throw it on the ${rankWord(v.top!)}`}
          </Plaque>
          <Plaque onClick={() => onLift(null)}>Put it back</Plaque>
        </>
      ) : (
        <>
          {throwIt && (
            <Plaque go onClick={throwIt.onClick}>
              {throwIt.label}
            </Plaque>
          )}
          {canCall && (
            <Plaque disabled={busy} onClick={() => void send({ type: 'call' })}>
              Call Cambio
            </Plaque>
          )}
          {mine && v.step === 'power' && (
            <Plaque disabled={busy} onClick={() => void send({ type: 'skipPower' })}>
              Skip
            </Plaque>
          )}
          {mine && v.step === 'king' && (
            <>
              {v.look?.mySlot !== null && (
                <Plaque go disabled={busy} onClick={() => void send({ type: 'kingSwap' })}>
                  Swap them
                </Plaque>
              )}
              <Plaque disabled={busy} onClick={() => void send({ type: 'kingKeep' })}>
                Don’t swap
              </Plaque>
            </>
          )}
        </>
      )}
    </section>
  );
}

/** What each card does and is worth at this table, behind one small button. */
export function CardKey({ house }: { house: House }) {
  const [open, setOpen] = useState(false);
  const rules = houseRules(house);
  return (
    <>
      <Plaque small className="cmb-key__btn" onClick={() => setOpen(true)}>
        What cards do
      </Plaque>
      <Sheet open={open} onClose={() => setOpen(false)} title="What cards do">
        <div className="cmb cmb-key">
          <dl>
            {powerKey(house).map(([cards, what]) => (
              <div key={cards}>
                <dt>{cards}</dt>
                <dd>{what}</dd>
              </div>
            ))}
          </dl>
          {rules.length > 0 && (
            <>
              <h3 className="jd-label">House rules</h3>
              <ul className="cmb-house__list">
                {rules.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </>
          )}
        </div>
      </Sheet>
    </>
  );
}

/** A wrong throw is turned up for everyone for a moment, on screens that keep no cards. */
export function useMiss(t: CambioTableView): { key: string; card: number } | null {
  const m = t.moves[t.moves.length - 1];
  const seq = m?.kind === 'miss' ? m.seq : 0;
  const [done, setDone] = useState(0);
  useEffect(() => {
    if (!seq) return;
    const id = window.setTimeout(() => setDone(seq), 3500);
    return () => window.clearTimeout(id);
  }, [seq]);
  return m && seq && done !== seq && m.slot !== undefined && m.card !== undefined
    ? { key: `${m.player}:${m.slot}`, card: m.card }
    : null;
}
