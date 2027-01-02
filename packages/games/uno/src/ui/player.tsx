'use client';

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import {
  Plaque,
  prefersReducedMotion,
  useCountdown,
  useMoment,
  VerdictMoment,
  type GameUi,
  type Outcome,
  type ScreenPlayer,
} from '@jackdaw/ui';
import { COLOURS, COLOUR_NAME, cardName, isWild, points, type Colour } from '../cards';
import {
  lastRoundPlayed,
  playable,
  type Move,
  type UnoAction,
  type UnoPlayerView,
  type UnoTableView,
} from '../rules';
import { buzz, flipFrom } from './fly';
import { handSlots, perRowFor } from './hand-layout';
import { GameCard, Swatch } from './pieces';
import { Ground, UnoTable } from './table';
import './uno.css';

/** "Round 2 · first to 200". */
export function roundLine(t: UnoTableView): string {
  return t.target > 0 ? `Round ${t.round} · first to ${t.target}` : 'One round';
}

/** This player's result for the round just finished, for the moment over the screen. */
export function roundMoment(t: UnoTableView, me: string | null, name: (id: string) => string) {
  const last = t.last;
  if (!last) return null;
  if (!me || !t.players.includes(me)) {
    return {
      outcome: 'reveal' as Outcome,
      title: `${name(last.winner)} went out`,
      detail: `${last.points} points`,
    };
  }
  if (last.winner === me) {
    return { outcome: 'win' as Outcome, title: 'You went out!', detail: `+${last.points} points` };
  }
  const left = last.left[me] ?? [];
  const worth = left.reduce((a, c) => a + points(c), 0);
  return {
    outcome: 'loss' as Outcome,
    title: `${name(last.winner)} went out`,
    detail: `You were left with ${left.length} ${left.length === 1 ? 'card' : 'cards'}, worth ${worth}.`,
  };
}

/** Who the game is waiting on, and for what, in one line. */
export function statusLine(t: UnoTableView, me: string | null, name: (id: string) => string) {
  if (t.phase !== 'play' || !t.toAct) return '';
  const who = t.toAct === me ? 'You' : name(t.toAct);
  if (t.pending) {
    const from = t.pending.from === me ? 'you' : name(t.pending.from);
    return `${who} ${t.toAct === me ? 'have' : 'has'} to take ${t.pending.count} from ${from}`;
  }
  if (t.deciding) return `${who} drew a card that goes`;
  return t.toAct === me ? 'Your turn' : `${name(t.toAct)}’s turn`;
}

/**
 * UNO on a phone: the table from your seat with both piles, your hand fanned along the bottom
 * (the cards that go lifted on your turn, tap one to play it), and the dock under it: draw or
 * take, keep a drawn card, challenge a Wild Draw Four, call UNO, or catch someone who didn't.
 */
export const PlayerScreen: GameUi['PlayerScreen'] = ({
  view,
  sendAction,
  reactions,
  now,
  ...props
}) => {
  const v = view as UnoPlayerView;
  const players = props.players as ScreenPlayer[];
  const byId = new Map(players.map((p) => [p.id, p]));
  const name = (id: string) => byId.get(id)?.name ?? 'Someone';
  const [fresh, dismiss] = useMoment(v.last?.round ?? 0);
  const moment = fresh !== null ? roundMoment(v, v.me, name) : null;
  const [pick, setPick] = useState<number | null>(null);
  const [armed, setArmed] = useState(false);
  const [busy, setBusy] = useState(false);
  // Where the card you just played was, so it flies from your hand to the pile.
  const launched = useRef<{ card: number; rect: DOMRect } | null>(null);
  const mine = v.phase === 'play' && v.toAct === v.me;
  const hit = takenBy(v.moves, v.me);
  const wasMine = useRef(mine);
  useEffect(() => {
    if (mine && !wasMine.current) buzz(30);
    wasMine.current = mine;
  }, [mine]);
  useEffect(() => {
    if (hit !== null) buzz([50, 40, 50]);
  }, [hit]);
  const can = new Set(playable(v));
  const meP = byId.get(v.me);
  // The turn ended under you (the timer, say): put the color picker and the UNO call away.
  if (!mine && (pick !== null || armed)) {
    setPick(null);
    setArmed(false);
  }

  const send = async (a: UnoAction) => {
    setBusy(true);
    try {
      return await sendAction(a);
    } finally {
      setBusy(false);
    }
  };
  const playCard = (card: number, colour?: Colour) => {
    setPick(null);
    const call = armed && v.hand.length === 2;
    setArmed(false);
    void send({ type: 'play', card, colour, call });
  };
  const tap = (card: number, from: DOMRect | null) => {
    if (busy || !can.has(card)) return;
    launched.current = from ? { card, rect: from } : null;
    if (isWild(card)) setPick(card);
    else playCard(card);
  };
  const canDraw = mine && v.drawn === null && !busy;

  return (
    <div
      className="uno uno--phone"
      style={{ '--uno-now': `var(--uno-${v.colour})` } as CSSProperties}
    >
      <Ground colour={v.colour} />
      <header className="uno__head">
        <h2 className="jd-display">
          {v.phase === 'play'
            ? statusLine(v, v.me, name)
            : v.phase === 'done'
              ? 'Round over'
              : 'Game over'}
        </h2>
        <p>{roundLine(v)}</p>
      </header>

      <div className="uno-stage">
        <UnoTable
          t={v}
          players={players}
          me={v.me}
          reactions={reactions}
          onDraw={canDraw ? () => void send({ type: 'draw' }) : undefined}
          launchedFrom={(card) => (launched.current?.card === card ? launched.current.rect : null)}
        />
      </div>

      <Hand
        key={v.round}
        v={v}
        can={can}
        mine={mine && pick === null}
        onTap={tap}
        picking={pick}
        hit={hit}
      />

      {v.phase !== 'play' ? (
        <NextRound key={`next-${v.round}`} t={v} send={send} now={now} />
      ) : pick !== null ? (
        <ColourPicker card={pick} onPick={(c) => playCard(pick, c)} onBack={() => setPick(null)} />
      ) : (
        <Dock
          v={v}
          name={name}
          now={now}
          busy={busy}
          canPlay={can.size > 0}
          armed={armed}
          setArmed={setArmed}
          send={send}
        />
      )}

      {moment && (
        <VerdictMoment
          key={`moment-${v.last?.round}`}
          outcome={moment.outcome}
          title={moment.title}
          detail={moment.detail}
          avatar={moment.outcome === 'reveal' ? undefined : meP?.avatar}
          onDone={dismiss}
        />
      )}
    </div>
  );
};

/**
 * The newest move, when it made you take cards (a Draw Two or Four, being caught, a lost
 * challenge): its number, so the hand shakes once. Null otherwise.
 */
export function takenBy(moves: Move[], me: string): number | null {
  const m = moves[moves.length - 1];
  if (!m || !m.count) return null;
  const who =
    m.kind === 'take'
      ? m.player
      : m.kind === 'catch'
        ? m.target
        : m.kind === 'challenge'
          ? m.ok
            ? m.target
            : m.player
          : null;
  return who === me ? m.seq : null;
}

/** Past this many rows the hand scrolls rather than pushing the table off the screen. */
const MAX_ROWS = 3;

/**
 * Your cards, fanned across the width. A long hand breaks into overlapping rows (each card
 * always shows at least a thumb's width), the cards slide over when one leaves, and cards you
 * draw fly in from the deck. On your turn the ones that go are lifted and the rest are dimmed.
 */
function Hand({
  v,
  can,
  mine,
  onTap,
  picking,
  hit,
}: {
  v: UnoPlayerView;
  can: Set<number>;
  mine: boolean;
  onTap: (card: number, from: DOMRect | null) => void;
  picking: number | null;
  /** The move that just made you take cards, to shake the hand once. */
  hit: number | null;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [perRow, setPerRow] = useState(7);
  // A hand nobody has played from was just dealt, so all of it comes from the deck.
  const fresh = v.moves.length === 0;
  const seen = useRef<Set<number> | null>(fresh ? new Set() : null);
  const dealt = useRef(fresh);
  const n = v.hand.length;
  const hasCards = n > 0;

  // How many fit across, from the real width and card size; again whenever they change.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const card = el.firstElementChild as HTMLElement | null;
      setPerRow(perRowFor(el.clientWidth, card?.offsetWidth ?? 0));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [hasCards]);

  // New cards come off the deck one after another and turn face up on the way (the whole hand,
  // after the shuffle, on a deal).
  useLayoutEffect(() => {
    const el = box.current;
    const before = seen.current;
    seen.current = new Set(v.hand);
    if (!el || !before) return;
    const deck = el.closest('.uno')?.querySelector('.uno-deck > .uno-card:not(.uno-deck__under)');
    if (!deck) return;
    const from = deck.getBoundingClientRect();
    const wait = dealt.current ? 1250 : 0;
    dealt.current = false;
    let k = 0;
    v.hand.forEach((id, i) => {
      if (before.has(id)) return;
      const delay = wait + Math.min(k++, 9) * 110;
      flipFrom(el.children[i] as HTMLElement, from, { delay, duration: 680 });
    });
  }, [v.hand]);

  useEffect(() => {
    const el = box.current;
    if (hit === null || !el || prefersReducedMotion() || typeof el.animate !== 'function') return;
    el.animate(
      [
        { translate: '0 0' },
        { translate: '-7px 0' },
        { translate: '6px 0' },
        { translate: '-4px 0' },
        { translate: '2px 0' },
        { translate: '0 0' },
      ],
      { duration: 460, delay: 120, easing: 'ease-out' },
    );
  }, [hit]);

  if (n === 0) {
    return <p className="uno-hand uno-hand--empty">{v.phase === 'play' ? 'No cards.' : ''}</p>;
  }
  const { rows, slots } = handSlots(n, perRow);
  return (
    <section
      className={rows > MAX_ROWS ? 'uno-hand uno-hand--scroll' : 'uno-hand'}
      aria-label={`Your ${n} cards`}
    >
      <div className="uno-hand__cards" ref={box} style={{ '--rows': rows } as CSSProperties}>
        {v.hand.map((id, i) => {
          const s = slots[i]!;
          return (
            <GameCard
              key={id}
              id={id}
              className={[
                'uno-hand__card',
                v.drawn === id && 'uno-hand__card--drawn',
                picking === id && 'uno-hand__card--picked',
              ]
                .filter(Boolean)
                .join(' ')}
              style={{ '--r': s.r, '--c': s.c, '--rn': s.rn } as CSSProperties}
              can={mine && can.has(id)}
              dim={mine && !can.has(id)}
              onClick={() => onTap(id, box.current?.children[i]?.getBoundingClientRect() ?? null)}
              label={`${cardName(id)}${mine && can.has(id) ? ', play it' : ''}`}
            />
          );
        })}
      </div>
    </section>
  );
}

/** "12s" while a turn timer runs. */
export function TurnClock({ t, now }: { t: UnoTableView; now: () => number }) {
  const left = useCountdown(t.actBy, now);
  if (left === null) return null;
  return (
    <span
      className={left <= 5 ? 'uno-clock is-low' : 'uno-clock'}
      aria-label={`${left} seconds left`}
    >
      {left}s
    </span>
  );
}

/** A wild is going down: call its color. */
function ColourPicker({
  card,
  onPick,
  onBack,
}: {
  card: number;
  onPick: (c: Colour) => void;
  onBack: () => void;
}) {
  return (
    <section className="uno-dock" aria-label="Choose a color">
      <p className="uno-dock__say">{cardName(card)}: choose the color.</p>
      <div className="uno-colours">
        {COLOURS.map((c) => (
          <button
            key={c}
            type="button"
            className={`uno-colour uno-colour--${c}`}
            onClick={() => onPick(c)}
          >
            <Swatch colour={c} />
            {COLOUR_NAME[c]}
          </button>
        ))}
      </div>
      <Plaque small onClick={onBack}>
        Back
      </Plaque>
    </section>
  );
}

/** Everything you can do during a round, in thumb reach. */
function Dock({
  v,
  name,
  now,
  busy,
  canPlay,
  armed,
  setArmed,
  send,
}: {
  v: UnoPlayerView;
  name: (id: string) => string;
  now: () => number;
  busy: boolean;
  canPlay: boolean;
  armed: boolean;
  setArmed: (a: boolean) => void;
  send: (a: UnoAction) => Promise<boolean>;
}) {
  const mine = v.toAct === v.me;
  const catchable = v.uncalled && v.uncalled !== v.me ? v.uncalled : null;
  const mustCall = v.uncalled === v.me;
  // Down to two with a card that goes (a stack, or the card you drew): say UNO as you play it.
  const offerCall = mine && v.hand.length === 2 && canPlay;
  const p = v.pending;
  const arm = offerCall && (
    <button type="button" className="uno-arm" aria-pressed={armed} onClick={() => setArmed(!armed)}>
      {armed ? 'UNO! said' : 'Say UNO!'}
    </button>
  );

  let say: string;
  if (!mine) say = v.toAct ? `Waiting for ${name(v.toAct)}.` : '';
  else if (p) {
    say =
      p.wild4 && p.was
        ? `${name(p.from)} played a Wild Draw Four. Take ${p.count}, or challenge if you think they held ${COLOUR_NAME[p.was].toLowerCase()}${v.stacking ? ', or stack one' : ''}.`
        : `Take ${p.count}${v.stacking ? ', or pass it on with a draw card' : ''}.`;
  } else if (v.drawn !== null) say = `You drew ${cardName(v.drawn)}. Play it, or keep it.`;
  else say = canPlay ? 'Play a card, or draw.' : 'Nothing goes. Draw a card.';

  return (
    <section className="uno-dock" aria-label="Your move">
      {(catchable || mustCall) && (
        <div className="uno-dock__row uno-dock__row--one">
          {mustCall ? (
            <Plaque
              go
              className="uno-uno"
              disabled={busy}
              onClick={() => void send({ type: 'call' })}
            >
              UNO!
            </Plaque>
          ) : (
            <Plaque
              className="uno-catch"
              disabled={busy}
              onClick={() => void send({ type: 'catch' })}
            >
              Catch {name(catchable!)}! They didn’t say UNO
            </Plaque>
          )}
        </div>
      )}
      <p className="uno-dock__say" role="status">
        <span>{say}</span>
        <TurnClock t={v} now={now} />
      </p>
      {mine && (
        <div className="uno-dock__row">
          {p ? (
            <>
              <Plaque disabled={busy} onClick={() => void send({ type: 'draw' })}>
                Take {p.count}
              </Plaque>
              {p.wild4 && (
                <Plaque go disabled={busy} onClick={() => void send({ type: 'challenge' })}>
                  Challenge
                </Plaque>
              )}
              {arm}
            </>
          ) : v.drawn !== null ? (
            <>
              <Plaque disabled={busy} onClick={() => void send({ type: 'pass' })}>
                Keep it
              </Plaque>
              {arm}
            </>
          ) : (
            <>
              <Plaque go={!canPlay} disabled={busy} onClick={() => void send({ type: 'draw' })}>
                Draw
              </Plaque>
              {arm}
            </>
          )}
        </div>
      )}
    </section>
  );
}

/** Between rounds: a countdown, then the next deal (or the results after the last round). */
function NextRound({
  t,
  send,
  now,
}: {
  t: UnoTableView;
  send: (a: UnoAction) => Promise<boolean>;
  now: () => number;
}) {
  const final = lastRoundPlayed(t);
  const left = useCountdown(t.dealAt, now);
  return (
    <section className="uno-dock" aria-label="Next round">
      {left !== null && (
        <p className="uno-dock__count" role="status">
          {left > 0
            ? `${final ? 'The winner' : 'Next round'} in ${left}…`
            : final
              ? 'Adding up…'
              : 'Dealing…'}
        </p>
      )}
      <Plaque onClick={() => void send({ type: 'deal', after: t.round })}>
        {final ? 'See who won now' : 'Deal now'}
      </Plaque>
    </section>
  );
}
