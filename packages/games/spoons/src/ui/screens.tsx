'use client';

import { useEffect, useRef, useState } from 'react';
import { face, marks, suit, type Code } from '@jackdaw/cards';
import { Token, useMoment, VerdictMoment, type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import {
  letterWord,
  type SpoonsAction,
  type SpoonsPlayerView,
  type SpoonsReveal,
  type SpoonsTableView,
} from '../rules';
import { BanquetTable } from './banquet';
import './spoons.css';

const nameOf = (players: ScreenPlayer[], id: string, me?: string): string =>
  id === me ? 'You' : (players.find((p) => p.id === id)?.name ?? 'Someone');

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

function LetterPips({ count, max }: { count: number; max: number }) {
  const word = letterWord(max);
  return (
    <span className="spn-letters" aria-label={`${count} of ${max} letters`}>
      {word.split('').map((ch, i) => (
        <span key={i} className={`spn-pip${i < count ? ' is-hit' : ''}`}>
          {ch}
        </span>
      ))}
    </span>
  );
}

function CardFace({ code }: { code: Code }) {
  const s = suit(code);
  const red = s === 'h' || s === 'd';
  return (
    <span className={`spn-card-face${red ? ' is-red' : ''}`}>
      <strong>{face(code)}</strong>
      <span className="spn-card-face__suit">{marks[s]}</span>
    </span>
  );
}

/** Who holds which spoon. Two people can reach for the same one, so the later gets the next free. */
function holders(v: SpoonsTableView, players: ScreenPlayer[], me?: string) {
  const missed = new Set(v.phase === 'grab' ? [] : v.lastOutcome?.losers);
  const held: Record<number, { name: string; isMe: boolean }> = {};
  for (const g of v.grabs) {
    if (missed.has(g.playerId)) continue;
    let i = g.spoonIndex;
    for (let n = 0; n < v.spoonsCount && held[i]; n++) i = (i + 1) % v.spoonsCount;
    if (!held[i]) held[i] = { name: nameOf(players, g.playerId, me), isMe: g.playerId === me };
  }
  return held;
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

  // Until you've grabbed, every spoon stays open to you: what counts is how fast this phone saw
  // you tap, so news of quicker connections must not take the choice away.
  const grabbedBy = v.phase === 'grab' && !iGrabbed ? {} : holders(v, players, me);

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
              ? 'You grabbed a spoon. Waiting for others.'
              : 'Grab a spoon, quick!'
            : v.canStartGrab
              ? 'Four of a kind! Tap a spoon to grab.'
              : v.myPass
                ? `Passing ${v.myPass[0] === 'T' ? '10' : v.myPass[0]}. Waiting for ${waitingCount} more.`
                : 'Tap a card to pass it left.';

  return (
    <div className={`spn spn--play${v.phase === 'grab' ? ' is-grab' : ''}`}>
      <header className="spn-head">
        <div className="spn-head__left">
          <strong>Round {v.round}</strong>
          <span className="spn-head__beat">Beat {v.beat}</span>
        </div>
        <div className="spn-head__right">
          <LetterPips count={v.letters[me] ?? 0} max={v.maxLetters} />
          {v.phase !== 'roundEnd' && countdown !== null && (
            <span className="spn-timer">{countdown}s</span>
          )}
        </div>
      </header>

      <section className="spn-stage" aria-label="Oak banquet table">
        <BanquetTable
          spoonsCount={v.spoonsCount}
          grabbedBy={grabbedBy}
          grabLive={v.phase === 'grab' || v.canStartGrab}
          canGrab={canGrab && !grabbing}
          onGrabSpoon={handleGrab}
        />
      </section>

      <aside className="spn-panel" aria-label="Your hand and standings">
        <p className="spn-status" role="status" aria-live="polite">
          {statusText}
        </p>

        {alive && (v.phase === 'beat' || v.phase === 'grab') && (
          <div className="spn-hand" role="group" aria-label="Your four cards">
            {v.hand.map((code) => {
              const picked = v.myPass === code;
              const disabled = busy || v.phase !== 'beat' || v.myPass !== null;
              return (
                <button
                  key={code}
                  type="button"
                  className={`spn-card${picked ? ' is-picked' : ''}${v.canStartGrab ? ' is-quad' : ''}`}
                  disabled={disabled}
                  onClick={() =>
                    void send({ type: 'pass', round: v.round, beat: v.beat, card: code })
                  }
                  aria-label={picked ? `Passing ${code}` : `Pass ${code}`}
                >
                  <CardFace code={code} />
                  {picked && <span className="spn-card__tag">Pass</span>}
                </button>
              );
            })}
          </div>
        )}

        {v.phase === 'roundEnd' && v.lastOutcome && (
          <div className="spn-outcome">
            <ul className="spn-order">
              {v.lastOutcome.order.map((e) => (
                <li key={e.playerId} className={e.wonSpoon ? 'is-win' : 'is-loss'}>
                  <span>{nameOf(players, e.playerId, me)}</span>
                  <strong>{e.wonSpoon ? `${e.reactionMs} ms` : 'Letter'}</strong>
                </li>
              ))}
            </ul>
            {canNext && (
              <button
                type="button"
                className="spn-btn is-main"
                disabled={busy}
                onClick={() => void send({ type: 'next', round: v.round })}
              >
                Next round
              </button>
            )}
          </div>
        )}

        <ul className="spn-players" aria-label="Players">
          {v.ids.map((id) => {
            const p = players.find((x) => x.id === id);
            const out = !v.aliveIds.includes(id);
            const passed = v.phase === 'beat' && v.passedIds.includes(id);
            return (
              <li
                key={id}
                className={`spn-player${out ? ' is-out' : ''}${passed ? ' is-ready' : ''}`}
              >
                {p && <Token avatar={p.avatar} size={22} away={p.online === false} />}
                <span className="spn-player__name">{nameOf(players, id, me)}</span>
                {passed && <span className="spn-tag">Ready</span>}
                <LetterPips count={v.letters[id] ?? 0} max={v.maxLetters} />
              </li>
            );
          })}
        </ul>
      </aside>

      <GrabMoment v={v} players={players} me={me} />
    </div>
  );
};

export const TvScreen: GameUi['TvScreen'] = ({ tableView, now: clockNow, ...props }) => {
  const v = tableView as SpoonsTableView;
  const players = props.players as ScreenPlayer[];
  const countdown = useCountdown(v.deadline, clockNow);

  const grabbedBy = holders(v, players);

  return (
    <div className="spn spn-tv">
      <div className="spn-tv__stage">
        <BanquetTable
          spoonsCount={v.spoonsCount}
          grabbedBy={grabbedBy}
          grabLive={v.phase === 'grab'}
        />
      </div>
      <aside className="spn-tv__side">
        <h2>Spoons</h2>
        <p className="spn-tv__meta">
          Round {v.round} · Beat {v.beat} · {v.spoonsCount} spoons
        </p>
        {v.phase !== 'roundEnd' && countdown !== null && (
          <div className="spn-tv__timer">
            {v.phase === 'grab' ? `Grab! ${countdown}s` : `Beat ${countdown}s`}
          </div>
        )}
        <ul className="spn-tv__scores">
          {v.ids.map((id) => {
            const p = players.find((x) => x.id === id);
            const out = !v.aliveIds.includes(id);
            const ready = v.phase === 'beat' && v.passedIds.includes(id);
            return (
              <li key={id} className={out ? 'is-out' : ''}>
                {p && <Token avatar={p.avatar} size={42} />}
                <span className="spn-tv__name">{nameOf(players, id)}</span>
                {ready && <span className="spn-tv__tag">Ready</span>}
                <LetterPips count={v.letters[id] ?? 0} max={v.maxLetters} />
              </li>
            );
          })}
        </ul>
      </aside>
      <GrabMoment v={v} players={players} tv />
    </div>
  );
};

export const WatchScreen: NonNullable<GameUi['WatchScreen']> = ({ tableView, players }) => {
  const v = tableView as SpoonsTableView;
  const ps = players as ScreenPlayer[];
  const grabbedBy = holders(v, players);
  return (
    <div className="spn spn-watch">
      <header className="spn-head">
        <div className="spn-head__left">
          <strong>Round {v.round}</strong>
          <span className="spn-head__beat">Watching</span>
        </div>
      </header>
      <div className="spn-watch__stage">
        <BanquetTable
          spoonsCount={v.spoonsCount}
          grabbedBy={grabbedBy}
          grabLive={v.phase === 'grab'}
        />
      </div>
      <ul className="spn-watch__list">
        {v.ids.map((id) => {
          const p = ps.find((x) => x.id === id);
          return (
            <li key={id} className="spn-player">
              {p && <Token avatar={p.avatar} size={22} />}
              <span className="spn-player__name">{nameOf(ps, id)}</span>
              <LetterPips count={v.letters[id] ?? 0} max={v.maxLetters} />
            </li>
          );
        })}
      </ul>
    </div>
  );
};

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
              {p && <Token avatar={p.avatar} size={tv ? 42 : 24} />}
              <span>{p?.name ?? 'Someone'}</span>
              <LetterPips count={rv.letters[id] ?? 0} max={rv.maxLetters} />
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
