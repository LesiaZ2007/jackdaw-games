'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { face, label, type Code } from '@jackdaw/cards';
import { FrenchCard } from '@jackdaw/cards/ui';
import { cx, Token, useMoment, VerdictMoment, type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import type { SpoonsAction, SpoonsPlayerView, SpoonsReveal, SpoonsTableView } from '../rules';
import { Letters, nameOf, Table } from './table';
import './spoons.css';

function useCountdown(deadline: number | null, nowFn: () => number): number | null {
  const [tickNow, setTickNow] = useState<number>(() => nowFn());
  useEffect(() => {
    if (deadline === null) return;
    const tick = () => setTickNow(nowFn());
    const first = window.setTimeout(tick, 0);
    const id = window.setInterval(tick, 300);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, [deadline, nowFn]);
  if (deadline === null) return null;
  return Math.max(0, Math.ceil((deadline - tickNow) / 1000));
}

/** Your cards in the order you see them: one passed to you takes the place of the one you passed. */
function useHand(v: SpoonsPlayerView) {
  const [was, setWas] = useState<{
    round: number;
    cards: Code[];
    gone: Code | null;
    fresh: Code | null;
  }>({ round: v.round, cards: v.hand, gone: null, fresh: null });
  const came = v.hand.filter((c) => !was.cards.includes(c));
  const went = was.cards.filter((c) => !v.hand.includes(c));
  if (!came.length && !went.length) return was;
  const next =
    was.round === v.round && came.length === 1 && went.length === 1
      ? {
          round: v.round,
          cards: was.cards.map((c) => (c === went[0] ? came[0]! : c)),
          gone: went[0]!,
          fresh: came[0]!,
        }
      : { round: v.round, cards: v.hand, gone: null, fresh: null };
  setWas(next);
  return next;
}

/** Below the table: how long is left, what to do, and (on a phone in play) your own hand. */
function Foot({
  status,
  loud,
  countdown,
  corner,
  children,
}: {
  status: string;
  loud?: boolean;
  countdown: number | null;
  corner: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="spn-foot">
      {countdown !== null && (
        <span className={cx('spn-clock', countdown < 4 && 'is-short')} role="timer">
          {countdown}
          <small>s</small>
        </span>
      )}
      <span className="spn-corner">{corner}</span>
      <p className={cx('spn-status', loud && 'is-loud')} role="status" aria-live="polite">
        {status}
      </p>
      {children}
    </div>
  );
}

function GrabMoment({
  v,
  players,
  me,
  tv,
}: {
  v: SpoonsTableView;
  players: ScreenPlayer[];
  me?: string;
  tv?: boolean;
}) {
  const [fresh, dismiss] = useMoment(v.eventCount);
  if (!fresh) return null;
  if (v.phase === 'grab' && v.grabStarter) {
    // On a phone this would cover the very spoons you're racing for; they rattle instead.
    if (!tv) return null;
    return (
      <VerdictMoment
        key={`g-${fresh}`}
        size="tv"
        outcome="reveal"
        title="Grab a spoon!"
        detail={`${nameOf(players, v.grabStarter)} matched four of a kind`}
        avatar={players.find((p) => p.id === v.grabStarter)?.avatar}
        ms={1800}
        onDone={dismiss}
      />
    );
  }
  // Also in the next beat: someone else may deal on before a slow phone hears how the round ended.
  if (v.lastOutcome) {
    const lo = v.lastOutcome;
    const lost = me ? lo.losers.includes(me) : false;
    const played = me ? lo.order.some((e) => e.playerId === me) : false;
    return (
      <VerdictMoment
        key={`e-${fresh}`}
        size={tv ? 'tv' : undefined}
        outcome={!played ? 'reveal' : lost ? 'loss' : 'win'}
        title={
          lost
            ? 'You missed a spoon'
            : `${lo.losers.map((id) => nameOf(players, id, me)).join(' & ')} missed`
        }
        detail={`${nameOf(players, lo.starterId, me)} grabbed first`}
        ms={2400}
        onDone={dismiss}
      />
    );
  }
  return null;
}

export const PlayerScreen: GameUi['PlayerScreen'] = ({
  view,
  me,
  sendAction,
  now: clockNow,
  reactions,
  ...props
}) => {
  const v = view as SpoonsPlayerView;
  const players = props.players as ScreenPlayer[];
  const countdown = useCountdown(v.deadline, clockNow);
  // What this phone is sending, per beat: a pass still on its way must never block a grab.
  const [sending, setSending] = useState<string | null>(null);
  const busy = sending !== null;

  // Measure real reaction time from when this phone first shows the grab phase.
  const grabKey = v.phase === 'grab' ? `${v.round}:${v.beat}:${v.grabStarter}` : '';
  const grabSeenAtRef = useRef<number | null>(null);
  const grabKeyRef = useRef<string>('');
  useEffect(() => {
    if (grabKey && grabKeyRef.current !== grabKey) {
      grabKeyRef.current = grabKey;
      grabSeenAtRef.current = performance.now();
    } else if (!grabKey) {
      grabKeyRef.current = '';
      grabSeenAtRef.current = null;
    }
  }, [grabKey]);

  const hand = useHand(v);
  const alive = v.aliveIds.includes(me);
  const iGrabbed = v.grabs.some((g) => g.playerId === me);
  const canGrab = alive && ((v.phase === 'grab' && !iGrabbed) || v.phase === 'beat');

  const grabbing = sending === 'grab';

  const send = async (action: SpoonsAction) => {
    if (sending === action.type || (busy && action.type !== 'grab')) return;
    setSending(action.type);
    try {
      await sendAction(action);
    } finally {
      setSending((now) => (now === action.type ? null : now));
    }
  };

  const handleGrab = (spoonIndex: number) => {
    if (!canGrab || grabbing) return;
    const reactionMs =
      v.phase === 'grab' && grabSeenAtRef.current !== null
        ? Math.max(0, Math.round(performance.now() - grabSeenAtRef.current))
        : undefined;
    void send({
      type: 'grab',
      round: v.round,
      beat: v.beat,
      spoonIndex,
      ...(reactionMs !== undefined ? { reactionMs } : {}),
    });
  };

  const canNext = v.phase === 'roundEnd' && v.ids.includes(me);
  const waitingCount = v.aliveIds.filter((id) => !v.passedIds.includes(id)).length;

  const statusText =
    v.phase === 'over'
      ? 'Game over.'
      : v.phase === 'roundEnd' && v.lastOutcome
        ? `${v.lastOutcome.losers.map((id) => nameOf(players, id, me)).join(' & ')} took a letter.`
        : !alive
          ? 'You are out. Watching.'
          : v.phase === 'grab'
            ? iGrabbed
              ? 'Got one!'
              : 'Grab a spoon, quick!'
            : v.canStartGrab
              ? `Four ${face(v.hand[0]!)}s! Grab a spoon!`
              : v.myPass
                ? `Passing the ${face(v.myPass)}. Waiting for ${waitingCount} more.`
                : 'Tap a card to pass it';

  const racing = v.phase === 'grab' && !iGrabbed;
  const loud = alive && (racing || v.canStartGrab);
  const mine = v.lastOutcome?.order.find((e) => e.playerId === me);

  return (
    <>
      <Table
        v={v}
        players={players}
        me={me}
        passed={hand.gone}
        // Until you've grabbed, every spoon stays open to you: what counts is how fast this phone
        // saw you tap, so news of quicker connections must not take the choice away.
        hideGrabs={racing && alive}
        live={v.phase === 'grab' || v.canStartGrab}
        canGrab={canGrab && !grabbing}
        onGrab={handleGrab}
        reactions={reactions}
      >
        <Foot
          status={statusText}
          loud={loud}
          countdown={v.phase === 'roundEnd' ? null : countdown}
          corner={
            v.ids.includes(me) && (
              <>
                <b>You</b>
                <Letters count={v.letters[me] ?? 0} max={v.maxLetters} />
              </>
            )
          }
        >
          {alive && (v.phase === 'beat' || v.phase === 'grab') && (
            <div
              className={cx('spn-hand', v.myPass && 'has-passed')}
              role="group"
              aria-label="Your four cards"
              key={v.round}
            >
              {hand.cards.map((code) => {
                const picked = v.myPass === code;
                return (
                  <button
                    key={code}
                    type="button"
                    className={cx(
                      'spn-card',
                      picked && 'is-picked',
                      code === hand.fresh && 'is-fresh',
                    )}
                    disabled={busy || v.phase !== 'beat' || v.myPass !== null}
                    onClick={() =>
                      void send({ type: 'pass', round: v.round, beat: v.beat, card: code })
                    }
                    aria-label={`${picked ? 'Passing' : 'Pass'} the ${label(code)}`}
                  >
                    <FrenchCard card={code} small />
                  </button>
                );
              })}
            </div>
          )}
          {v.phase === 'roundEnd' && (
            <div className="spn-between">
              {mine?.wonSpoon && (
                <p>
                  {me === v.lastOutcome?.starterId
                    ? 'You grabbed first'
                    : `You took ${mine.reactionMs} ms`}
                </p>
              )}
              {canNext && (
                <button
                  type="button"
                  className="spn-btn"
                  disabled={busy}
                  onClick={() => void send({ type: 'next', round: v.round })}
                >
                  Next round
                </button>
              )}
            </div>
          )}
        </Foot>
      </Table>
      <GrabMoment v={v} players={players} me={me} />
    </>
  );
};

/** The table for everyone, with nobody's hand. */
function Open({
  v,
  players,
  now,
  reactions,
  tv,
}: {
  v: SpoonsTableView;
  players: ScreenPlayer[];
  now: () => number;
  reactions: Parameters<typeof Table>[0]['reactions'];
  tv?: boolean;
}) {
  const countdown = useCountdown(v.deadline, now);
  const picking = v.aliveIds.length - v.passedIds.length;
  return (
    <>
      <Table v={v} players={players} live={v.phase === 'grab'} reactions={reactions} tv={tv}>
        <Foot
          status={
            v.phase === 'over'
              ? 'Game over.'
              : v.phase === 'roundEnd' && v.lastOutcome
                ? `${v.lastOutcome.losers.map((id) => nameOf(players, id)).join(' & ')} took a letter.`
                : v.phase === 'grab'
                  ? 'Grab a spoon!'
                  : `Everyone passes a card left. ${picking} still picking.`
          }
          loud={v.phase === 'grab'}
          countdown={v.phase === 'roundEnd' ? null : countdown}
          corner={<b>Round {v.round}</b>}
        />
      </Table>
      {tv && <GrabMoment v={v} players={players} tv />}
    </>
  );
}

export const TvScreen: GameUi['TvScreen'] = ({ tableView, players, now, reactions }) => (
  <Open
    v={tableView as SpoonsTableView}
    players={players as ScreenPlayer[]}
    now={now}
    reactions={reactions}
    tv
  />
);

export const WatchScreen: NonNullable<GameUi['WatchScreen']> = ({
  tableView,
  players,
  now,
  reactions,
}) => (
  <Open
    v={tableView as SpoonsTableView}
    players={players as ScreenPlayer[]}
    now={now}
    reactions={reactions}
  />
);

function SpoonReveal({
  rv,
  players,
  tv,
}: {
  rv: SpoonsReveal;
  players: ScreenPlayer[];
  tv?: boolean;
}) {
  const ranked = [...rv.ids].sort(
    (a, b) =>
      (rv.letters[a] ?? 0) - (rv.letters[b] ?? 0) ||
      (rv.spoonsGrabbed[b] ?? 0) - (rv.spoonsGrabbed[a] ?? 0),
  );
  return (
    <div className={`spn spn-reveal${tv ? ' spn-reveal--tv' : ''}`}>
      <ul className="spn-reveal__list">
        {ranked.map((id) => {
          const p = players.find((x) => x.id === id);
          return (
            <li key={id}>
              {p && <Token avatar={p.avatar} size={tv ? 72 : 44} />}
              <span>{p?.name ?? 'Someone'}</span>
              <Letters count={rv.letters[id] ?? 0} max={rv.maxLetters} />
              <strong>{rv.spoonsGrabbed[id] ?? 0} spoons</strong>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export const Reveal: NonNullable<GameUi['Reveal']> = ({ result, players }) => (
  <SpoonReveal rv={result.reveal as SpoonsReveal} players={players} />
);

export const TvReveal: NonNullable<GameUi['TvReveal']> = ({ result, players }) => (
  <SpoonReveal rv={result.reveal as SpoonsReveal} players={players} tv />
);
