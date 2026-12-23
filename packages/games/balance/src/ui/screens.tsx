'use client';

import { useEffect, useState } from 'react';
import { Token, useMoment, VerdictMoment, type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import { THING_BY_ID } from '../cards';
import type { BalanceAction, BalancePlayerView, BalanceReveal, BalanceTableView } from '../rules';
import { BalanceScale } from './scale';
import './balance.css';

const nameOf = (players: ScreenPlayer[], id: string, me?: string): string =>
  id === me ? 'You' : (players.find((p) => p.id === id)?.name ?? 'Someone');

function useIsLandscape(): boolean {
  const [land, setLand] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 900px) and (min-aspect-ratio: 6 / 5)');
    const sync = () => setLand(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);
  return land;
}

function useCountdown(deadline: number | null, nowFn: () => number): number | null {
  const [tickNow, setTickNow] = useState<number>(() => nowFn());
  useEffect(() => {
    if (deadline === null) return;
    const tick = () => setTickNow(nowFn());
    const first = window.setTimeout(tick, 0);
    const id = window.setInterval(tick, 500);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, [deadline, nowFn]);
  if (deadline === null) return null;
  return Math.max(0, Math.ceil((deadline - tickNow) / 1000));
}

function RoundMoment({
  v,
  players,
  me,
  tv,
}: {
  v: BalanceTableView;
  players: ScreenPlayer[];
  me?: string;
  tv?: boolean;
}) {
  const [fresh, dismiss] = useMoment(v.resolvedCount);
  if (!fresh || !v.lastOutcome) return null;
  const lo = v.lastOutcome;
  const mine = me ? lo.winners.includes(me) : false;
  // The judge had no card in the round, so theirs is news, not a loss.
  const watching = !me || (v.mode === 'judge' && v.judge === me);
  const title =
    lo.winners.length > 1
      ? `${lo.winners.map((w) => nameOf(players, w, me)).join(' & ')} tie!`
      : `${nameOf(players, lo.winners[0]!, me)} ${lo.winners[0] === me ? 'win' : 'wins'} the round`;
  const cards = lo.entries.filter((e) => e.won).map((e) => `“${e.cardText}”`);
  const detail = `“${lo.desc.word}” → ${cards.join(' and ')}`;
  return (
    <VerdictMoment
      key={fresh}
      size={tv ? 'tv' : undefined}
      outcome={watching ? 'reveal' : mine ? (lo.winners.length > 1 ? 'draw' : 'win') : 'loss'}
      title={title}
      detail={detail}
      avatar={players.find((p) => p.id === lo.winners[0])?.avatar}
      ms={2800}
      onDone={dismiss}
    />
  );
}

/** Beam tilt angle driven by game state & considered card. */
function beamTilt(
  v: BalanceTableView,
  localSlot: number | null,
): { deg: number; settled: boolean } {
  if (v.phase === 'reveal' || v.phase === 'over') {
    return { deg: 9.5, settled: true };
  }
  if (v.phase === 'pick') {
    const slot = localSlot ?? v.consideringSlot;
    if (slot !== null && slot >= 0) {
      return { deg: 6.5 + (slot % 3) * 1.1, settled: false };
    }
    return { deg: 0, settled: false };
  }
  const frac = v.expectedCount > 0 ? v.submittedCount / v.expectedCount : 0;
  return { deg: -7 + frac * 5.5, settled: false };
}

export const PlayerScreen: GameUi['PlayerScreen'] = ({
  view,
  me,
  sendAction,
  now: clockNow,
  ...props
}) => {
  const v = view as BalancePlayerView;
  const players = props.players as ScreenPlayer[];
  const landscape = useIsLandscape();
  const countdown = useCountdown(v.deadline, clockNow);

  const [selectedCard, setSelectedCard] = useState<number | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  // Clear local selections when round or phase transitions (render-time reset).
  const phaseKey = `${v.round}:${v.phase}`;
  const [seenKey, setSeenKey] = useState(phaseKey);
  if (seenKey !== phaseKey) {
    setSeenKey(phaseKey);
    setSelectedCard(null);
    setSelectedSlot(null);
  }

  const isJudge = v.mode === 'judge' && v.judge === me;
  const isWaitingForCards = v.phase === 'play' && (isJudge || v.played);
  const tilt = beamTilt(v, selectedSlot);

  const activeSlot = selectedSlot ?? v.consideringSlot;
  const rightLabel =
    v.phase === 'reveal' || v.phase === 'over'
      ? (v.lastOutcome?.winningCardText ?? null)
      : v.phase === 'pick' && activeSlot !== null
        ? (v.revealed[activeSlot]?.text ?? null)
        : null;

  const rightSub =
    v.phase === 'reveal' || v.phase === 'over'
      ? v.lastOutcome
        ? v.lastOutcome.winners.map((w) => nameOf(players, w, me)).join(' & ')
        : null
      : v.phase === 'pick' && activeSlot !== null
        ? 'On the pan'
        : null;

  const send = async (action: BalanceAction) => {
    if (busy) return;
    setBusy(true);
    try {
      await sendAction(action);
    } finally {
      setBusy(false);
    }
  };

  const considerSlot = (slot: number) => {
    setSelectedSlot(slot);
    if (isJudge && v.phase === 'pick') {
      void sendAction({ type: 'hover', round: v.round, slot });
    }
  };

  const leftToLay = Math.max(0, v.expectedCount - v.submittedCount);
  const statusText =
    v.phase === 'over'
      ? 'Final balance reached.'
      : v.phase === 'reveal'
        ? v.lastOutcome
          ? `${v.lastOutcome.winners.map((w) => nameOf(players, w, me)).join(' & ')} won with “${v.lastOutcome.winningCardText}”.`
          : 'Round complete.'
        : v.phase === 'play'
          ? isJudge
            ? leftToLay === 1
              ? 'Waiting for 1 more card to be laid.'
              : `Waiting for ${leftToLay} more cards to be laid.`
            : v.played
              ? leftToLay === 1
                ? 'Your card is laid. Waiting for 1 more.'
                : `Your card is laid. Waiting for ${leftToLay} more.`
              : 'Pick a card from your hand.'
          : v.mode === 'judge'
            ? isJudge
              ? 'Tap a card to weigh it, then tip the scale.'
              : `${nameOf(players, v.judge, me)} is weighing the cards.`
            : v.myVote !== null
              ? `Vote cast. Waiting for ${v.ids.length - v.actedIds.length} more.`
              : 'Vote for the best card (not your own).';

  const canAdvance = v.phase === 'reveal' && v.ids.includes(me);

  return (
    <div className={`onbal onbal--play${isWaitingForCards ? ' is-waiting' : ''}`}>
      <header className="onbal-head">
        <div className="onbal-head__left">
          <strong>Round {v.round}</strong>
          <span className="onbal-head__role">
            {v.mode === 'judge'
              ? isJudge
                ? 'You judge'
                : `${nameOf(players, v.judge, me)} judges`
              : 'Everyone votes'}
          </span>
        </div>
        <div className="onbal-head__right">
          <span>
            {v.scores[me] ?? 0} of {v.target} pts
          </span>
          {countdown !== null && <span className="onbal-timer">{countdown}s</span>}
        </div>
      </header>

      <section className="onbal-stage" aria-label="Balance scale">
        <BalanceScale
          desc={v.currentDesc}
          submittedCount={v.phase === 'play' ? v.submittedCount : v.revealed.length}
          rightLabel={rightLabel}
          rightSub={rightSub}
          tiltDeg={tilt.deg}
          settled={tilt.settled}
          cropped={!landscape}
          plinthLabel={
            v.phase === 'play'
              ? 'Weighing'
              : v.phase === 'pick'
                ? v.mode === 'judge'
                  ? 'Judgment'
                  : 'Vote'
                : 'Settled'
          }
        />
      </section>

      <aside className="onbal-panel" aria-label="Cards and scores">
        <p className="onbal-status" role="status" aria-live="polite">
          {statusText}
        </p>

        {/* Play phase: 7-card hand as two-column list of tall buttons */}
        {v.phase === 'play' && !isJudge && !v.played && (
          <>
            <div className="onbal-hand" role="group" aria-label="Your hand of seven cards">
              {v.hand.map((cardId) => {
                const card = THING_BY_ID[cardId];
                if (!card) return null;
                const picked = selectedCard === cardId;
                return (
                  <button
                    key={cardId}
                    type="button"
                    className={`onbal-card${picked ? ' is-picked' : ''}`}
                    aria-pressed={picked}
                    disabled={busy}
                    onClick={() => setSelectedCard(picked ? null : cardId)}
                  >
                    {card.text}
                  </button>
                );
              })}
            </div>
            <div className="onbal-action-row">
              <button
                type="button"
                className="onbal-cta"
                disabled={selectedCard === null || busy}
                onClick={() => {
                  if (selectedCard !== null) {
                    void send({ type: 'play', round: v.round, cardId: selectedCard });
                  }
                }}
              >
                Lay card
              </button>
            </div>
          </>
        )}

        {/* Pick / Vote phase: shuffled anonymous cards */}
        {v.phase === 'pick' && (
          <>
            <div className="onbal-pile" role="group" aria-label="Played cards">
              {v.revealed.map((r) => {
                const isMine = v.mode === 'vote' && v.mySlot === r.slot;
                const picked = selectedSlot === r.slot;
                const canPick = v.mode === 'judge' ? isJudge : v.myVote === null && !isMine;
                return (
                  <button
                    key={r.slot}
                    type="button"
                    className={`onbal-card${picked ? ' is-picked' : ''}`}
                    disabled={!canPick || busy}
                    aria-pressed={picked}
                    onClick={() => considerSlot(r.slot)}
                  >
                    {r.text}
                    {isMine && <span className="onbal-card__meta">Your card</span>}
                    {v.mode === 'vote' && v.myVote === r.slot && (
                      <span className="onbal-card__meta">Your vote</span>
                    )}
                  </button>
                );
              })}
            </div>
            {(v.mode === 'judge' ? isJudge : v.myVote === null) && (
              <div className="onbal-action-row">
                <button
                  type="button"
                  className="onbal-cta"
                  disabled={selectedSlot === null || busy}
                  onClick={() => {
                    if (selectedSlot !== null) {
                      void send({ type: 'pick', round: v.round, slot: selectedSlot });
                    }
                  }}
                >
                  {v.mode === 'judge' ? 'Tip the scale' : 'Cast vote'}
                </button>
              </div>
            )}
          </>
        )}

        {/* Reveal phase: show owners & vote counts */}
        {(v.phase === 'reveal' || v.phase === 'over') && (
          <>
            <div className="onbal-pile onbal-pile--reveal" role="group" aria-label="Round results">
              {v.revealed.map((r) => (
                <div key={r.slot} className={`onbal-card${r.won ? ' is-win' : ''}`}>
                  {r.text}
                  <span className="onbal-card__meta">
                    {r.by ? nameOf(players, r.by, me) : ''}
                    {r.votes !== undefined
                      ? ` · ${r.votes} ${r.votes === 1 ? 'vote' : 'votes'}`
                      : ''}
                    {r.won ? ' · Won' : ''}
                  </span>
                </div>
              ))}
            </div>
            {canAdvance && (
              <div className="onbal-action-row">
                <button
                  type="button"
                  className="onbal-cta"
                  disabled={busy}
                  onClick={() => void send({ type: 'next', round: v.round })}
                >
                  Next round
                </button>
              </div>
            )}
          </>
        )}

        {/* Player scores sit below the cards on laptops */}
        <ul className="onbal-players" aria-label="Scores">
          {v.ids.map((id) => {
            const p = players.find((x) => x.id === id);
            const judgeHere = v.mode === 'judge' && v.judge === id;
            const acted = v.actedIds.includes(id);
            return (
              <li key={id} className={`onbal-player${judgeHere ? ' is-judge' : ''}`}>
                {p && <Token avatar={p.avatar} size={22} away={p.online === false} />}
                <span className="onbal-player__name">{nameOf(players, id, me)}</span>
                {judgeHere ? (
                  <span className="onbal-player__tag">Judge</span>
                ) : acted ? (
                  <span className="onbal-player__tag">Ready</span>
                ) : null}
                <strong className="onbal-player__score">{v.scores[id] ?? 0}</strong>
              </li>
            );
          })}
        </ul>
      </aside>

      <RoundMoment v={v} players={players} me={me} />
    </div>
  );
};

export const TvScreen: GameUi['TvScreen'] = ({ tableView, now: clockNow, ...props }) => {
  const v = tableView as BalanceTableView;
  const players = props.players as ScreenPlayer[];
  const countdown = useCountdown(v.deadline, clockNow);
  const tilt = beamTilt(v, null);
  const ranked = [...v.ids].sort((a, b) => (v.scores[b] ?? 0) - (v.scores[a] ?? 0));

  const rightLabel =
    v.phase === 'reveal' || v.phase === 'over'
      ? (v.lastOutcome?.winningCardText ?? null)
      : v.phase === 'pick' && v.consideringSlot !== null
        ? (v.revealed[v.consideringSlot]?.text ?? null)
        : null;

  return (
    <div className="onbal onbal-tv">
      <div className="onbal-tv__main">
        <BalanceScale
          desc={v.currentDesc}
          submittedCount={v.phase === 'play' ? v.submittedCount : v.revealed.length}
          rightLabel={rightLabel}
          rightSub={
            v.phase === 'reveal' && v.lastOutcome
              ? v.lastOutcome.winners.map((w) => nameOf(players, w)).join(' & ')
              : null
          }
          tiltDeg={tilt.deg}
          settled={tilt.settled}
          plinthLabel={`Round ${v.round}`}
        />
        {v.phase !== 'play' && v.revealed.length > 0 && (
          <div className="onbal-tv__cards">
            {v.revealed.map((r) => (
              <div
                key={r.slot}
                className={`onbal-tv__card${r.won ? ' is-win' : v.consideringSlot === r.slot && v.phase === 'pick' ? ' is-picked' : ''}`}
              >
                {r.text}
                {r.by && (
                  <small>
                    {nameOf(players, r.by)}
                    {r.votes !== undefined ? ` · ${r.votes}` : ''}
                  </small>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <aside className="onbal-tv__side">
        <h2>On Balance</h2>
        <p className="onbal-tv__meta">
          Round {v.round} · First to {v.target}
        </p>
        {countdown !== null && <div className="onbal-tv__timer">{countdown}s left</div>}
        <ul className="onbal-tv__scores">
          {ranked.map((id) => {
            const p = players.find((x) => x.id === id);
            const judgeHere = v.mode === 'judge' && v.judge === id;
            return (
              <li key={id} className={judgeHere ? 'is-judge' : ''}>
                {p && <Token avatar={p.avatar} size={42} />}
                <span className="onbal-tv__name">{nameOf(players, id)}</span>
                <strong className="onbal-tv__score">{v.scores[id] ?? 0}</strong>
              </li>
            );
          })}
        </ul>
      </aside>

      <RoundMoment v={v} players={players} tv />
    </div>
  );
};

export const WatchScreen: NonNullable<GameUi['WatchScreen']> = ({ tableView, players }) => {
  const v = tableView as BalanceTableView;
  const ps = players as ScreenPlayer[];
  const tilt = beamTilt(v, null);

  return (
    <div className="onbal onbal-watch">
      <header className="onbal-head">
        <div className="onbal-head__left">
          <strong>Round {v.round}</strong>
          <span className="onbal-head__role">Watching</span>
        </div>
        <div className="onbal-head__right">
          <span>First to {v.target}</span>
        </div>
      </header>
      <div className="onbal-watch__stage">
        <BalanceScale
          desc={v.currentDesc}
          submittedCount={v.phase === 'play' ? v.submittedCount : v.revealed.length}
          rightLabel={v.lastOutcome?.winningCardText ?? null}
          tiltDeg={tilt.deg}
          settled={tilt.settled}
          cropped
        />
      </div>
      <ul className="onbal-watch__list">
        {v.ids.map((id) => {
          const p = ps.find((x) => x.id === id);
          return (
            <li key={id} className="onbal-player">
              {p && <Token avatar={p.avatar} size={22} />}
              <span className="onbal-player__name">{nameOf(ps, id)}</span>
              <strong className="onbal-player__score">{v.scores[id] ?? 0}</strong>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

function ScoreReveal({
  rv,
  players,
  tv,
}: {
  rv: BalanceReveal;
  players: ScreenPlayer[];
  tv?: boolean;
}) {
  const ranked = [...rv.ids].sort((a, b) => (rv.scores[b] ?? 0) - (rv.scores[a] ?? 0));
  return (
    <div className={`onbal onbal-reveal${tv ? ' onbal-reveal--tv' : ''}`}>
      <ul className="onbal-reveal__scores">
        {ranked.map((id) => {
          const p = players.find((x) => x.id === id);
          return (
            <li key={id}>
              {p && <Token avatar={p.avatar} size={tv ? 42 : 26} />}
              <span>{p?.name ?? 'Someone'}</span>
              <strong>
                {rv.scores[id] ?? 0} {rv.scores[id] === 1 ? 'pt' : 'pts'}
              </strong>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export const Reveal: NonNullable<GameUi['Reveal']> = ({ result, players }) => (
  <ScoreReveal rv={result.reveal as BalanceReveal} players={players} />
);

export const TvReveal: NonNullable<GameUi['TvReveal']> = ({ result, players }) => (
  <ScoreReveal rv={result.reveal as BalanceReveal} players={players} tv />
);
