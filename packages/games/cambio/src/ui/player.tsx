'use client';

import { useRef, useState } from 'react';
import {
  Plaque,
  useCountdown,
  useMoment,
  VerdictMoment,
  type GameUi,
  type ScreenPlayer,
} from '@jackdaw/ui';
import { housePower } from '../cards';
import { GONE, lastRoundPlayed, type CambioAction, type CambioPlayerView } from '../rules';
import { Grid, CardKey, Dock, Middle, Others } from './beach';
import { useAfter, useShowScores, useGlimpses, useFlights } from './hooks';
import {
  canMatch,
  discardLabel,
  moveLine,
  rankRound,
  roundLine,
  roundMoment,
  dropLine,
  ruleLine,
  statusLine,
  num,
  type Sel,
} from './logic';
import { HouseContext, numbered } from './pieces';
import {
  CambioBand,
  HouseRules,
  HandsList,
  EMPTY,
  HIDDEN,
  Scores,
  TurnClock,
  type Ctl,
  type SlotFn,
} from './table';
import './cambio.css';

/** What to draw for every slot you can see: faces only as glimpses, notes, or the opening peek. */
function slotsFor(v: CambioPlayerView, glimpse: ReturnType<typeof useGlimpses>): SlotFn {
  return (owner, slot) => {
    if (v.hands) {
      const c = v.hands[owner]?.[slot] ?? GONE;
      return c === GONE ? EMPTY : { id: c, up: true, note: null };
    }
    if (!v.filled[owner]?.[slot]) return EMPTY;
    const known = v.grid[owner]?.[slot] ?? null;
    if (
      v.phase === 'peek' &&
      owner === v.me &&
      v.house.peekSlots.includes(slot) &&
      !v.ready.includes(v.me)
    ) {
      return { id: known, up: known !== null, note: null };
    }
    if (v.notes) return { id: null, up: false, note: known };
    const g = glimpse(owner, slot);
    return g ? { id: g.card, up: g.up, note: null } : HIDDEN;
  };
}

const NONE: Sel = { mine: null, player: null, slot: null };

/** Whether this player may be looked at or swapped with. */
const open = (v: CambioPlayerView, id: string) => id !== v.me && id !== v.caller;

/**
 * Cambio on a phone or laptop: everyone else's cards across the top, the piles in the middle, and
 * your own cards large at the bottom with one sentence and your buttons beside them. Everything
 * that happens to a card is a tap on the card itself; a card thrown as a match is lifted first
 * and thrown with a button, so a stray tap never costs anything.
 */
export const PlayerScreen: GameUi['PlayerScreen'] = ({
  view,
  sendAction,
  reactions,
  now,
  ...props
}) => {
  const v = view as CambioPlayerView;
  const players = props.players as ScreenPlayer[];
  const byId = new Map(players.map((p) => [p.id, p]));
  const name = (id: string) => byId.get(id)?.name ?? 'Someone';
  const meP = byId.get(v.me);
  const root = useRef<HTMLDivElement>(null);
  useFlights(root, v.moves);
  const glimpse = useGlimpses(v);
  const slots = slotsFor(v, glimpse);
  const [fresh, dismiss] = useMoment(v.last?.round ?? 0);
  const settled = useAfter(fresh !== null, 1500);
  const moment = fresh !== null && settled ? roundMoment(v, v.me, name) : null;
  const [sel, setSel] = useState<Sel>(NONE);
  const [zoom, setZoom] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [raised, setLift] = useState<number | null>(null);

  const mine = v.phase === 'play' && v.toAct === v.me;
  const kind = v.power?.kind;
  const two = v.step === 'power' && (kind === 'swap' || kind === 'king');
  // The turn moved on under you (the timer, say): put any half-made choice away.
  if (!mine && (sel !== NONE || zoom)) {
    setSel(NONE);
    setZoom(null);
  }

  const send = async (a: CambioAction) => {
    setBusy(true);
    try {
      return await sendAction(a);
    } finally {
      setBusy(false);
    }
  };

  const choosing = mine && v.step !== 'start';
  const lift = raised !== null && !choosing && canMatch(v, raised) ? raised : null;
  const lookFirst = kind === 'swap' && !!v.house.lookFirst;
  const legal = (owner: string, slot: number) => {
    if (busy || !v.filled[owner]?.[slot]) return false;
    if (owner === v.me && !choosing) return canMatch(v, slot);
    if (!mine) return false;
    if (v.step === 'held') return owner === v.me;
    if (v.step === 'king') return owner === v.me && v.look?.mySlot === null;
    if (v.step !== 'power') return false;
    if (kind === 'peek') return owner === v.me;
    if (kind === 'spy' || lookFirst) return open(v, owner);
    if (kind === 'swap' || kind === 'king') return owner === v.me || open(v, owner);
    return false;
  };
  const pick = (owner: string, slot: number) => {
    if (!legal(owner, slot)) return;
    if (owner === v.me && !choosing) return setLift(lift === slot ? null : slot);
    if (v.step === 'king') return void send({ type: 'kingSwap', mySlot: slot });
    if (v.step === 'held') return void send({ type: 'keep', slot });
    if (kind === 'peek') return void send({ type: 'peekOwn', slot });
    if (kind === 'spy') return void send({ type: 'spy', player: owner, slot });
    if (lookFirst) return void send({ type: 'swapLook', player: owner, slot });
    if (!two) return;
    const next: Sel = owner === v.me ? { ...sel, mine: slot } : { ...sel, player: owner, slot };
    if (next.mine !== null && next.player !== null && next.slot !== null) {
      setSel(NONE);
      void send(
        kind === 'swap'
          ? { type: 'swap', mySlot: next.mine, player: next.player, slot: next.slot }
          : { type: 'kingLook', mySlot: next.mine, player: next.player, slot: next.slot },
      );
    } else setSel(next);
  };
  const picked = (owner: string, slot: number) =>
    owner === v.me ? sel.mine === slot || lift === slot : sel.player === owner && sel.slot === slot;

  const canDraw = mine && v.step === 'start' && !busy && (v.stockCount > 0 || v.discardCount > 1);
  const canTake = mine && v.step === 'start' && !busy && v.top !== null;
  const look =
    mine && v.step === 'king' && v.look
      ? {
          both: v.look.mySlot !== null,
          mine: v.look.mySlot !== null ? (v.grid[v.me]?.[v.look.mySlot] ?? null) : null,
          theirs: v.grid[v.look.player]?.[v.look.slot] ?? null,
          who: name(v.look.player),
        }
      : null;
  const ctl: Ctl = {
    legal,
    picked,
    pick,
    zoom,
    setZoom,
    onDraw: canDraw ? () => void send({ type: 'draw' }) : undefined,
    onTake: canTake ? () => void send({ type: 'take' }) : undefined,
    held: v.held,
    quiet: !choosing,
    look,
  };
  const throwIt =
    mine && v.step === 'held' && v.holding?.from === 'stock' && v.held !== null && !busy
      ? {
          label: discardLabel(housePower(v.held, v.house)),
          onClick: () => void send({ type: 'discard' }),
        }
      : null;
  const newest = v.moves[v.moves.length - 1];
  const scoring = useShowScores(v.phase, fresh !== null);

  return (
    <HouseContext.Provider value={v.house}>
      <div
        className={`cmb ${scoring ? 'cmb--phone is-scoring' : 'cmb--play'}${mine ? ' is-mine' : ''}`}
        ref={root}
        data-count={v.players.length}
      >
        <header className="cmb__head">
          <h2 className="jd-display">{numbered(statusLine(v, v.me, name))}</h2>
          <div className="cmb__sub">
            <span>{scoring ? 'Lowest wins' : roundLine(v)}</span>
            <TurnClock t={v} now={now} />
            {!scoring && <CardKey house={v.house} />}
          </div>
        </header>

        {scoring ? (
          <>
            <div className="cmb-main cmb-main--hands">
              <HandsList
                key={v.round}
                order={rankRound(v.last!)}
                hands={v.last!.hands}
                players={players}
                me={v.me}
                caller={v.last!.caller}
                out={v.last!.out}
                size="phone"
              />
            </div>
            <ScoringPanel v={v} players={players} name={name} now={now} send={send} />
          </>
        ) : (
          <>
            <Others
              t={v}
              me={v.me}
              players={players}
              slots={slots}
              ctl={ctl}
              reactions={reactions}
            />
            <Middle t={v} me={v.me} ctl={ctl} name={name} />
            <p className="cmb-news" aria-live="polite" key={newest?.seq ?? 0}>
              {newest ? moveLine(newest, name, v.me) : ''}
            </p>
            <section className={`cmb-hand-row${mine ? ' is-turn' : ''}`} aria-label="Your cards">
              <div className="cmb-mine">
                <Grid t={v} id={v.me} nm="Your" slots={slots} ctl={ctl} tap />
              </div>
              <div className="cmb-hand-row__side">
                <p className="cmb-hand-row__score">
                  You <b>{num(v.scores[v.me] ?? 0)}</b>
                </p>
                <Dock
                  v={v}
                  name={name}
                  now={now}
                  busy={busy}
                  send={send}
                  sel={sel}
                  lift={lift}
                  onLift={setLift}
                  throwIt={throwIt}
                />
              </div>
            </section>
          </>
        )}

        {scoring && <HouseRules house={v.house} mode="list" />}
        <CambioBand t={v} name={name} />
        {moment && (
          <VerdictMoment
            key={v.last?.round}
            outcome={moment.outcome}
            title={moment.title}
            detail={moment.detail}
            avatar={moment.outcome === 'reveal' ? undefined : meP?.avatar}
            onDone={dismiss}
          />
        )}
      </div>
    </HouseContext.Provider>
  );
};

/** After a round: the rule for the caller, the ranked scores, the countdown and Next round. */
export function ScoringPanel({
  v,
  players,
  name,
  now,
  send,
}: {
  v: CambioPlayerView;
  players: ScreenPlayer[];
  name: (id: string) => string;
  now: () => number;
  send: (a: CambioAction) => Promise<boolean>;
}) {
  const left = useCountdown(v.nextAt, now);
  const final = lastRoundPlayed(v);
  const ready = v.nextReady.includes(v.me);
  return (
    <section className="cmb-side cmb-side--score" aria-label="Round result">
      {v.last && <p className="cmb-rule">{ruleLine(v.last, name, v.me, v.house)}</p>}
      {v.last && dropLine(v.last, name, v.me) && (
        <p className="cmb-rule">{dropLine(v.last, name, v.me)}</p>
      )}
      <Scores t={v} players={players} me={v.me} />
      {left !== null && v.phase === 'scoring' && (
        <p className="cmb-dock__count" role="status">
          {left > 0 ? `${final ? 'The result' : 'Next round'} in ${left}…` : 'Dealing…'}
        </p>
      )}
      <Plaque go disabled={ready} onClick={() => void send({ type: 'next', after: v.round })}>
        {ready ? 'Waiting for the others' : final ? 'See the result' : 'Next round'}
      </Plaque>
    </section>
  );
}
