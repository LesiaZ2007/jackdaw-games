'use client';

import { useState } from 'react';
import { Token, useMoment, VerdictMoment, type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import type { WarAction, WarPlayerView, WarReveal, WarTableView } from '../rules';
import { ArmyMon, ByobuScreen } from './byobu';
import './war.css';

const nameOf = (players: ScreenPlayer[], id: string, me?: string): string =>
  id === me ? 'You' : (players.find((p) => p.id === id)?.name ?? 'Army');

function nameMap(players: ScreenPlayer[], ids: string[], me?: string): Record<string, string> {
  return Object.fromEntries(ids.map((id) => [id, nameOf(players, id, me)]));
}

function WarMoment({
  v,
  players,
  me,
  tv,
}: {
  v: WarTableView;
  players: ScreenPlayer[];
  me?: string;
  tv?: boolean;
}) {
  // Celebrate whenever a War resolves (not on ordinary clashes so play stays fast).
  const warKey = v.lastClash && v.lastClash.warDepth > 0 ? v.lastClash.clash : 0;
  const [fresh, dismiss] = useMoment(warKey);
  if (!fresh || !v.lastClash || !v.lastClash.winnerId) return null;
  const winner = v.lastClash.winnerId;
  return (
    <VerdictMoment
      key={fresh}
      size={tv ? 'tv' : undefined}
      outcome={!me || !(me in v.lastClash.finalCards) ? 'reveal' : winner === me ? 'win' : 'loss'}
      title={`War! ${nameOf(players, winner, me)} ${winner === me ? 'take' : 'takes'} ${v.lastClash.potSize}`}
      detail={`Decided after ${v.lastClash.warDepth} ${v.lastClash.warDepth === 1 ? 'tie' : 'ties'}`}
      avatar={players.find((p) => p.id === winner)?.avatar}
      ms={2200}
      onDone={dismiss}
    />
  );
}

export const PlayerScreen: GameUi['PlayerScreen'] = ({ view, me, sendAction, ...props }) => {
  const v = view as WarPlayerView;
  const players = props.players as ScreenPlayer[];
  const [busy, setBusy] = useState(false);

  const alive = v.aliveIds.includes(me);
  const canMarch = v.phase === 'march' && alive && v.myQueued === 0 && !busy;
  const names = nameMap(players, v.ids, me);

  const march = async (count: 1 | 5) => {
    if (!canMarch) return;
    setBusy(true);
    try {
      const action: WarAction = { type: 'march', clash: v.clash, count };
      await sendAction(action);
    } finally {
      setBusy(false);
    }
  };

  const waitingCount = v.aliveIds.filter((id) => !v.readyIds.includes(id)).length;
  const statusText =
    v.phase === 'over'
      ? 'Campaign finished.'
      : !alive
        ? 'Your army is spent. Watching.'
        : v.myQueued > 0
          ? `Marched. Waiting for ${waitingCount} more (${v.myQueued} queued).`
          : v.lastClash?.warDepth
            ? `War! ${nameOf(players, v.lastClash.winnerId ?? '', me)} took ${v.lastClash.potSize} cards.`
            : v.lastClash?.winnerId
              ? `${nameOf(players, v.lastClash.winnerId, me)} took ${v.lastClash.potSize} cards.`
              : 'Tap March to begin the first clash.';

  return (
    <div className="wrr wrr--play">
      <header className="wrr-head">
        <div className="wrr-head__left">
          <strong>
            Clash {v.clash} of {v.maxClashes}
          </strong>
          <span className="wrr-head__tag">{v.length === 'full' ? 'Full' : 'Quick'}</span>
        </div>
        <div className="wrr-head__right">
          <span>{v.counts[me] ?? 0} cards</span>
        </div>
      </header>

      <section className="wrr-stage" aria-label="Six-panel folding screen">
        <ByobuScreen ids={v.ids} counts={v.counts} names={names} lastClash={v.lastClash} />
      </section>

      <aside className="wrr-panel" aria-label="Army controls and counts">
        <p className="wrr-status" role="status" aria-live="polite">
          {statusText}
        </p>

        <div className="wrr-actions">
          <button
            type="button"
            className="wrr-btn is-main"
            disabled={!canMarch}
            onClick={() => void march(1)}
          >
            {v.myQueued > 0 ? 'Waiting…' : 'March'}
          </button>
          <button
            type="button"
            className="wrr-btn"
            disabled={!canMarch}
            onClick={() => void march(5)}
          >
            March 5
          </button>
        </div>

        <ul className="wrr-armies" aria-label="Card counts">
          {v.ids.map((id, idx) => {
            const p = players.find((x) => x.id === id);
            const count = v.counts[id] ?? 0;
            const ready = v.phase === 'march' && v.readyIds.includes(id);
            return (
              <li key={id} className={`wrr-army${count === 0 ? ' is-out' : ''}`}>
                <ArmyMon idx={idx} size={20} />
                {p && <Token avatar={p.avatar} size={20} away={p.online === false} />}
                <span className="wrr-army__name">{nameOf(players, id, me)}</span>
                {ready && <span className="wrr-tag">Ready</span>}
                <strong className="wrr-army__count">{count}</strong>
              </li>
            );
          })}
        </ul>
      </aside>

      <WarMoment v={v} players={players} me={me} />
    </div>
  );
};

export const TvScreen: GameUi['TvScreen'] = ({ tableView, ...props }) => {
  const v = tableView as WarTableView;
  const players = props.players as ScreenPlayer[];
  const names = nameMap(players, v.ids);
  const ranked = [...v.ids].sort((a, b) => (v.counts[b] ?? 0) - (v.counts[a] ?? 0));

  return (
    <div className="wrr wrr-tv">
      <div className="wrr-tv__stage">
        <ByobuScreen ids={v.ids} counts={v.counts} names={names} lastClash={v.lastClash} />
      </div>
      <aside className="wrr-tv__side">
        <h2>War</h2>
        <p className="wrr-tv__meta">
          Clash {v.clash} of {v.maxClashes} · {v.warsCount} {v.warsCount === 1 ? 'war' : 'wars'}
        </p>
        <ul className="wrr-tv__scores">
          {ranked.map((id) => {
            const p = players.find((x) => x.id === id);
            const idx = v.ids.indexOf(id);
            const count = v.counts[id] ?? 0;
            return (
              <li key={id} className={count === 0 ? 'is-out' : ''}>
                <ArmyMon idx={idx} size={32} />
                {p && <Token avatar={p.avatar} size={38} />}
                <span className="wrr-tv__name">{nameOf(players, id)}</span>
                <strong className="wrr-tv__count">{count}</strong>
              </li>
            );
          })}
        </ul>
      </aside>
      <WarMoment v={v} players={players} tv />
    </div>
  );
};

export const WatchScreen: NonNullable<GameUi['WatchScreen']> = ({ tableView, players }) => {
  const v = tableView as WarTableView;
  const ps = players as ScreenPlayer[];
  const names = nameMap(ps, v.ids);
  return (
    <div className="wrr wrr-watch">
      <header className="wrr-head">
        <div className="wrr-head__left">
          <strong>
            Clash {v.clash} of {v.maxClashes}
          </strong>
          <span className="wrr-head__tag">Watching</span>
        </div>
      </header>
      <div className="wrr-watch__stage">
        <ByobuScreen ids={v.ids} counts={v.counts} names={names} lastClash={v.lastClash} />
      </div>
      <ul className="wrr-watch__list">
        {v.ids.map((id, idx) => {
          const p = ps.find((x) => x.id === id);
          return (
            <li key={id} className="wrr-army">
              <ArmyMon idx={idx} size={18} />
              {p && <Token avatar={p.avatar} size={18} />}
              <span className="wrr-army__name">{nameOf(ps, id)}</span>
              <strong className="wrr-army__count">{v.counts[id] ?? 0}</strong>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

function WarResults({ rv, players, tv }: { rv: WarReveal; players: ScreenPlayer[]; tv?: boolean }) {
  const ranked = [...rv.ids].sort((a, b) => (rv.counts[b] ?? 0) - (rv.counts[a] ?? 0));
  return (
    <div className={`wrr wrr-reveal${tv ? ' wrr-reveal--tv' : ''}`}>
      <p className="wrr-reveal__meta">
        {rv.clashes} clashes · {rv.warsCount} {rv.warsCount === 1 ? 'war' : 'wars'} · largest spoils{' '}
        {rv.biggestPotSize} cards
      </p>
      <ul className="wrr-reveal__list">
        {ranked.map((id) => {
          const p = players.find((x) => x.id === id);
          const idx = rv.ids.indexOf(id);
          return (
            <li key={id}>
              <ArmyMon idx={idx} size={tv ? 32 : 20} />
              {p && <Token avatar={p.avatar} size={tv ? 38 : 24} />}
              <span>{p?.name ?? 'Army'}</span>
              <strong>{rv.counts[id] ?? 0} cards</strong>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export const Reveal: NonNullable<GameUi['Reveal']> = ({ result, players }) => (
  <WarResults rv={result.reveal as WarReveal} players={players} />
);

export const TvReveal: NonNullable<GameUi['TvReveal']> = ({ result, players }) => (
  <WarResults rv={result.reveal as WarReveal} players={players} tv />
);
