'use client';

import { useState, type CSSProperties } from 'react';
import { Token, type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import { DEFAULT_HOUSE, cardName, houseValue } from '../cards';
import type { CambioReveal } from '../rules';
import { GameCard, HouseContext } from './pieces';
import { num, delta } from './logic';
import { HandsList, HouseRules } from './table';
import './cambio.css';

/**
 * The final ranking as a score pad: a row for each player, lowest first, a column for each round,
 * and the total. The caller of a round has their score boxed. `cards` adds each player's last
 * hand, face up, to the row (the TV).
 */
function ScorePad({
  rv,
  players,
  me,
  cards,
}: {
  rv: CambioReveal;
  players: ScreenPlayer[];
  me?: string | null;
  cards?: boolean;
}) {
  const byId = new Map(players.map((p) => [p.id, p]));
  const low = Math.min(...rv.players.map((id) => rv.scores[id] ?? 0));
  return (
    <table className={`cmb-pad${cards ? ' cmb-pad--cards' : ''}`}>
      <caption className="jd-label">Score pad · lowest wins</caption>
      <thead>
        <tr>
          <th scope="col">Player</th>
          {cards && <th scope="col">Last hand</th>}
          {rv.history.map((r) => (
            <th key={r.round} scope="col" aria-label={`Round ${r.round}`}>
              {r.round}
            </th>
          ))}
          <th scope="col">Total</th>
        </tr>
      </thead>
      <tbody>
        {rv.players.map((id) => {
          const p = byId.get(id);
          const total = rv.scores[id] ?? 0;
          const gap = total - low;
          const rank = rv.players.findIndex((pid) => (rv.scores[pid] ?? 0) === total) + 1;
          const nm = id === me ? 'You' : (p?.name ?? 'Someone');
          return (
            <tr key={id} className={id === me ? 'is-me' : undefined}>
              <th scope="row">
                <span className="cmb-pad__who">
                  <span className="cmb-pad__rank">{rank}</span>
                  {p && <Token avatar={p.avatar} away={!p.online} />}
                  <span className="cmb-pad__name" title={p?.name}>
                    {nm}
                  </span>
                </span>
              </th>
              {cards && (
                <td className="cmb-pad__hand">
                  {(rv.lastHands[id] ?? []).map((c, s) => (
                    <GameCard
                      key={s}
                      id={c}
                      up
                      label={`${nm}: ${cardName(c)}, worth ${num(houseValue(c, rv.house ?? DEFAULT_HOUSE))}`}
                    />
                  ))}
                </td>
              )}
              {rv.history.map((r) => (
                <td
                  key={r.round}
                  className={r.caller === id ? 'is-call' : undefined}
                  title={
                    r.out === id
                      ? 'Ran out of cards'
                      : r.caller === id
                        ? 'Called Cambio'
                        : undefined
                  }
                >
                  {num(r.scored[id] ?? 0)}
                </td>
              ))}
              <td className={gap ? 'cmb-pad__total' : 'cmb-pad__total is-low'}>
                {num(total)} <small>{gap ? delta(gap) : 'Lowest'}</small>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** The results on a phone: the score pad, then everyone's last hand face up. */
export const Reveal: NonNullable<GameUi['Reveal']> = ({ result, players, me }) => {
  const rv = result.reveal as CambioReveal;
  const [hands, setHands] = useState(false);
  const last = rv.history[rv.history.length - 1];
  return (
    <HouseContext.Provider value={rv.house ?? DEFAULT_HOUSE}>
      <div className="cmb cmb-reveal">
        {last && (
          <nav className="cmb-pages" aria-label="Final results">
            <button type="button" aria-pressed={!hands} onClick={() => setHands(false)}>
              Score pad
            </button>
            <button type="button" aria-pressed={hands} onClick={() => setHands(true)}>
              Last hands
            </button>
          </nav>
        )}
        <section aria-label="Score pad" hidden={hands}>
          <ScorePad rv={rv} players={players} me={me} />
          <p className="cmb-reveal__note">
            A boxed score is a Cambio call, or a player who ran out of cards. The gap is measured
            from the lowest total.
          </p>
        </section>
        {last && (
          <section aria-label="Last hands" hidden={!hands}>
            <h3 className="jd-label">
              Last hands, round <span className="cmb-number">{last.round}</span>
            </h3>
            <HandsList
              order={rv.players}
              hands={rv.lastHands}
              players={players}
              me={me}
              caller={last.caller}
              out={last.out}
              size="reveal"
            />
          </section>
        )}
        <HouseRules house={rv.house ?? DEFAULT_HOUSE} mode="list" />
      </div>
    </HouseContext.Provider>
  );
};

/** The TV's ending: the score pad with every last hand face up in its row. */
export const TvReveal: NonNullable<GameUi['TvReveal']> = ({ result, players }) => {
  const rv = result.reveal as CambioReveal;
  return (
    <HouseContext.Provider value={rv.house ?? DEFAULT_HOUSE}>
      <div
        className="cmb cmb-reveal cmb-reveal--tv"
        data-count={rv.players.length}
        style={{ '--n': rv.players.length } as CSSProperties}
      >
        <ScorePad rv={rv} players={players} cards />
      </div>
    </HouseContext.Provider>
  );
};
