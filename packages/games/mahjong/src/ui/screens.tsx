'use client';

import { useState } from 'react';
import { Token, useMoment, VerdictMoment, type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import {
  countVisibleFromPublic,
  evaluateClaim,
  groupHandForDisplay,
  suggestDiscardTile,
  tilesAwayPhrase,
} from '../coach';
import type {
  ClaimOption,
  MahjongAction,
  MahjongPlayerView,
  MahjongReveal,
  MahjongTableView,
} from '../rules';
import { tileKind, tileName, WIND_SHORT } from '../tiles';
import {
  HandSummaryPanel,
  MeldRow,
  MjTile,
  MjTileBack,
  nameOf,
  signed,
  SquareTable,
} from './parts';
import './mahjong.css';

function HandMoment({
  v,
  players,
  me,
  tv,
}: {
  v: MahjongTableView;
  players: readonly ScreenPlayer[];
  me?: string;
  tv?: boolean;
}) {
  const [fresh, dismiss] = useMoment(v.history.length);
  const last = fresh && v.lastHand ? v.lastHand : null;
  if (!last) return null;
  const outcome = last.draw ? 'draw' : me ? (last.winner === me ? 'win' : 'loss') : 'reveal';
  const title = last.draw
    ? 'Wall empty — draw'
    : last.winner === me
      ? 'Mahjong! You win'
      : `${nameOf(players, last.winner!, me)} wins`;
  const detail = last.draw
    ? 'Dealer stays for the next hand.'
    : `${last.points} point${last.points === 1 ? '' : 's'} · ${last.reason}`;
  return (
    <VerdictMoment
      key={fresh}
      size={tv ? 'tv' : undefined}
      outcome={outcome}
      title={title}
      detail={detail}
      avatar={last.winner ? players.find((p) => p.id === last.winner)?.avatar : undefined}
      ms={2600}
      onDone={dismiss}
    />
  );
}

/** Build ordered flat entries for the hand, keeping group boundaries and labels. */
interface FlatHandEntry {
  tile: number;
  groupKind: 'sets' | 'almost' | 'loose';
  showTag: boolean;
  tagLabel: string;
  isSplit: boolean;
}

function flattenGroupedHand(tiles: readonly number[]): FlatHandEntry[] {
  const groups = groupHandForDisplay(tiles);
  const out: FlatHandEntry[] = [];
  groups.forEach((g, gi) => {
    g.tiles.forEach((tile, ti) => {
      out.push({
        tile,
        groupKind: g.kind,
        showTag: ti === 0,
        tagLabel: g.label,
        isSplit: gi > 0 && ti === 0,
      });
    });
  });
  return out;
}

export const PlayerScreen: GameUi['PlayerScreen'] = ({ view, me, sendAction, ...props }) => {
  const v = view as MahjongPlayerView;
  const players = props.players as ScreenPlayer[];
  const mySeat = v.ids.indexOf(me);
  const showCorner = v.options.westernNumbers !== 'off';
  const isMyTurn = v.phase === 'play' && v.turn === me;
  const claimOpen = v.phase === 'claim' && v.claim !== null;

  const [selectedTile, setSelectedTile] = useState<number | null>(null);
  const [suggestOn, setSuggestOn] = useState(false);
  const [busy, setBusy] = useState(false);

  const visible = countVisibleFromPublic(v.discards, v.melds);
  const handKinds = v.hand.map(tileKind);
  const bestDiscard =
    isMyTurn && !v.canSelfWin ? suggestDiscardTile(v.hand, v.myMelds.length, visible) : null;

  // Keep selection valid as hand changes.
  const activeSelected =
    selectedTile !== null && v.hand.includes(selectedTile) ? selectedTile : null;

  const send = async (action: MahjongAction) => {
    if (busy) return;
    setBusy(true);
    const ok = await sendAction(action);
    if (ok) {
      setSelectedTile(null);
    }
    setBusy(false);
  };

  // Single onClick only (never pointerdown + click). First tap raises; second tap discards.
  const handleTileTap = (tile: number) => {
    if (!isMyTurn || busy) return;
    if (activeSelected === tile) {
      void send({ type: 'discard', seq: v.seq, tile });
    } else {
      setSelectedTile(tile);
    }
  };

  const entries = flattenGroupedHand(v.hand);
  // Two rows of 7 on phones (CSS switches .mjong-hand__rows to single row on laptops).
  const splitAt = entries.length <= 7 ? entries.length : Math.ceil(entries.length / 2);
  const row1 = entries.slice(0, splitAt);
  const row2 = entries.slice(splitAt);

  // Opponent seats in counter-clockwise order after me.
  const opponents = [1, 2, 3].map((offset) => (mySeat + offset) % 4);

  // Compute claim button descriptions and coach advice.
  const claimAdviceList =
    claimOpen && v.claim
      ? v.myClaims.map((opt: ClaimOption) => ({
          opt,
          advice: evaluateClaim(
            handKinds,
            v.myMelds.length,
            {
              kind: opt.kind,
              tileKind: tileKind(v.claim!.tile),
              chowKinds: opt.chowKinds,
            },
            visible,
          ),
        }))
      : [];

  const renderHandRow = (row: FlatHandEntry[]) => (
    <div className="mjong-hand__row">
      {row.map((entry, idx) => {
        const k = tileKind(entry.tile);
        const isSuggested = suggestOn && isMyTurn && bestDiscard !== null && k === bestDiscard.kind;
        const isSel = activeSelected === entry.tile;
        return (
          <div
            key={entry.tile}
            className={`mjong-hand__cell${entry.isSplit && idx > 0 ? ' is-split' : ''}`}
          >
            <span className={`mjong-hand__tag is-${entry.groupKind}`}>
              {entry.showTag ? entry.tagLabel : ''}
            </span>
            <MjTile
              kind={k}
              showCorner={showCorner}
              size="hand"
              selected={isSel}
              suggested={isSuggested}
              justDrawn={isMyTurn && v.justDrawn === entry.tile}
              disabled={!isMyTurn || busy}
              ariaLabel={`${tileName(k)}${isSel ? ' (tap again to discard)' : ''}${isSuggested ? ' (suggested discard)' : ''}`}
              onClick={() => handleTileTap(entry.tile)}
            />
          </div>
        );
      })}
    </div>
  );

  // Plain status line in the action bar
  const renderActionBar = () => {
    if (v.phase === 'handEnd' && v.lastHand) {
      return (
        <div className="mjong-actions__row">
          <p className="mjong-actions__line">Hand {v.lastHand.handNumber} finished.</p>
          <button
            type="button"
            className="mjong-btn mjong-btn--jade"
            disabled={busy}
            onClick={() => void send({ type: 'nextHand', seq: v.seq })}
          >
            Next hand
          </button>
        </div>
      );
    }

    if (claimOpen && v.claim) {
      const discardName = tileName(tileKind(v.claim.tile));
      if (v.myClaimAnswered) {
        return (
          <p className="mjong-actions__line is-muted">
            Answer sent. Waiting for the claim window to close.
          </p>
        );
      }
      if (claimAdviceList.length === 0) {
        return <p className="mjong-actions__line is-muted">Someone may claim the {discardName}.</p>;
      }
      const hasWin = claimAdviceList.some((x) => x.opt.kind === 'win');
      return (
        <>
          <p className="mjong-actions__line">
            <strong>{nameOf(players, v.claim.from, me)}</strong>{' '}
            {v.claim.kind === 'rob' ? 'added' : 'discarded'} the <strong>{discardName}</strong>.
          </p>
          <div className="mjong-actions__row">
            {claimAdviceList.map(({ opt, advice }, i) => (
              <button
                key={i}
                type="button"
                className={`mjong-btn ${opt.kind === 'win' ? 'mjong-btn--win' : 'mjong-btn--claim'}${advice.worthIt && opt.kind !== 'win' ? ' mjong-btn--jade' : ''}`}
                disabled={busy}
                onClick={() =>
                  void send(
                    opt.kind === 'chow'
                      ? { type: 'claim', seq: v.seq, claim: 'chow', chowKinds: opt.chowKinds }
                      : { type: 'claim', seq: v.seq, claim: opt.kind },
                  )
                }
              >
                {advice.label}
                <span className="mjong-claim-note">{advice.reason}</span>
              </button>
            ))}
            <button
              type="button"
              className="mjong-btn"
              disabled={busy}
              onClick={() => void send({ type: 'pass', seq: v.seq })}
            >
              {hasWin ? 'Skip win' : 'Pass'}
            </button>
          </div>
        </>
      );
    }

    if (isMyTurn) {
      return (
        <>
          {v.canSelfWin && (
            <div className="mjong-actions__row">
              <button
                type="button"
                className="mjong-btn mjong-btn--win"
                disabled={busy}
                onClick={() => void send({ type: 'selfWin', seq: v.seq })}
              >
                Mahjong! You win
              </button>
            </div>
          )}
          <div className="mjong-actions__row">
            {v.canConcealedKongs.map((k) => (
              <button
                key={`ck-${k}`}
                type="button"
                className="mjong-btn mjong-btn--jade"
                disabled={busy}
                onClick={() => void send({ type: 'concealedKong', seq: v.seq, kind: k })}
              >
                Hidden four: {tileName(k)} (Kong)
              </button>
            ))}
            {v.canAddedKongs.map((k) => (
              <button
                key={`ak-${k}`}
                type="button"
                className="mjong-btn mjong-btn--jade"
                disabled={busy}
                onClick={() => void send({ type: 'addedKong', seq: v.seq, kind: k })}
              >
                Add four: {tileName(k)} (Kong)
              </button>
            ))}
            {activeSelected !== null ? (
              <button
                type="button"
                className="mjong-btn mjong-btn--jade"
                disabled={busy}
                onClick={() => void send({ type: 'discard', seq: v.seq, tile: activeSelected })}
              >
                Throw away {tileName(tileKind(activeSelected))}
              </button>
            ) : (
              <p className="mjong-actions__line">
                {bestDiscard
                  ? `${tilesAwayPhrase(bestDiscard.shantenAfter)} Tap a tile twice to throw it away.`
                  : 'Your turn — tap a tile to pick it.'}
              </p>
            )}
          </div>
          {suggestOn && bestDiscard && activeSelected === null && (
            <p className="mjong-actions__line is-muted">
              Suggested: {tileName(bestDiscard.kind)} ({bestDiscard.reason}).
            </p>
          )}
        </>
      );
    }

    return (
      <p className="mjong-actions__line is-muted">
        Waiting for {nameOf(players, v.turn, me)} to play.
      </p>
    );
  };

  return (
    <div className="mjong mjong--play">
      <header className="mjong-head">
        <div className="mjong-head__left">
          <span className="mjong-head__wind">
            Hand {v.handNumber} · You: {WIND_SHORT[(mySeat - v.dealerSeat + 4) % 4]}
          </span>
          <span className="mjong-head__wall">{v.wallLeft} left</span>
          <span className="mjong-head__score">{signed(v.scores[me] ?? 0)}</span>
        </div>
        <button
          type="button"
          className={`mjong-suggest-btn${suggestOn ? ' is-on' : ''}`}
          aria-pressed={suggestOn}
          onClick={() => setSuggestOn((on) => !on)}
        >
          {suggestOn ? 'Suggest: On' : 'Suggest'}
        </button>
      </header>

      <div className="mjong-stage">
        <div className="mjong-table-wrap">
          <SquareTable v={v} players={players} bottomSeat={mySeat} showCorner={showCorner} />
        </div>
      </div>

      <aside className="mjong-side">
        <div className="mjong-seats" aria-label="Other players">
          {opponents.map((seat) => {
            const id = v.ids[seat]!;
            const p = players.find((x) => x.id === id);
            const wind = WIND_SHORT[(seat - v.dealerSeat + 4) % 4];
            const isDealer = seat === v.dealerSeat;
            const isTurn = v.phase === 'play' && v.turn === id;
            const melds = v.melds[id] ?? [];
            return (
              <div
                key={id}
                className={`mjong-seat${isTurn ? ' is-turn' : ''}${isDealer ? ' is-dealer' : ''}`}
              >
                <span className="mjong-seat__tok">
                  {p && <Token avatar={p.avatar} size={22} away={p.online === false} />}
                </span>
                <span className="mjong-seat__name">{nameOf(players, id, me)}</span>
                <span className="mjong-seat__wind">{wind}</span>
                <span className="mjong-seat__meta">
                  {signed(v.scores[id] ?? 0)} · {v.handCounts[id] ?? 0} tiles
                </span>
                {melds.length > 0 && (
                  <div className="mjong-seat__melds">
                    <MeldRow melds={melds} showCorner={showCorner} size="xs" />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <section className="mjong-actions" aria-label="Actions and coach">
          {renderActionBar()}
        </section>
      </aside>

      <section className="mjong-hand" aria-label="Your tiles">
        {v.myMelds.length > 0 && (
          <div className="mjong-hand__my-melds">
            <span>Melds:</span>
            <MeldRow melds={v.myMelds} showCorner={showCorner} size="xs" revealConcealed />
          </div>
        )}
        <div className="mjong-hand__rows">
          {renderHandRow(row1)}
          {row2.length > 0 && renderHandRow(row2)}
        </div>
      </section>

      {v.phase === 'handEnd' && v.lastHand && (
        <div className="mjong-handend-overlay" role="dialog" aria-label="Hand result">
          <HandSummaryPanel
            hand={v.lastHand}
            players={players}
            me={me}
            showCorner={showCorner}
            compact
          />
          <div className="mjong-summary__foot">
            <button
              type="button"
              className="mjong-btn mjong-btn--jade"
              disabled={busy}
              onClick={() => void send({ type: 'nextHand', seq: v.seq })}
            >
              Next hand
            </button>
          </div>
        </div>
      )}

      <HandMoment v={v} players={players} me={me} />
    </div>
  );
};

export const TvScreen: GameUi['TvScreen'] = ({ tableView, ...props }) => {
  const v = tableView as MahjongTableView;
  const players = props.players as ScreenPlayer[];
  const showCorner = v.options.westernNumbers !== 'off';

  const renderTvSeat = (seat: number, pos: 'top' | 'right' | 'bottom' | 'left') => {
    const id = v.ids[seat]!;
    const p = players.find((x) => x.id === id);
    const isTurn = v.phase === 'play' && v.turn === id;
    const wind = WIND_SHORT[(seat - v.dealerSeat + 4) % 4];
    const count = v.handCounts[id] ?? 0;
    const melds = v.melds[id] ?? [];
    const vertical = pos === 'left' || pos === 'right';
    return (
      <div className={`mjong-tv__seat mjong-tv__seat--${pos}`}>
        <div className={`mjong-tv__badge${isTurn ? ' is-turn' : ''}`}>
          {p && <Token avatar={p.avatar} size={36} away={p.online === false} />}
          <span>{nameOf(players, id)}</span>
          <strong>{wind}</strong>
          <span>{signed(v.scores[id] ?? 0)}</span>
        </div>
        <div className={`mjong-tv__backs${vertical ? ' is-vert' : ''}`} aria-hidden="true">
          {Array.from({ length: count }, (_, i) => (
            <MjTileBack key={i} size="tv" vertical={!vertical} />
          ))}
        </div>
        {melds.length > 0 && <MeldRow melds={melds} showCorner={showCorner} size="tv" />}
      </div>
    );
  };

  return (
    <div className="mjong mjong-tv">
      {renderTvSeat(2, 'top')}
      {renderTvSeat(3, 'left')}
      <div className="mjong-tv__board">
        <SquareTable v={v} players={players} bottomSeat={0} showCorner={showCorner} tv />
      </div>
      {renderTvSeat(1, 'right')}
      {renderTvSeat(0, 'bottom')}
      <HandMoment v={v} players={players} tv />
    </div>
  );
};

export const WatchScreen: GameUi['WatchScreen'] = ({ tableView, ...props }) => {
  const v = tableView as MahjongTableView;
  const players = props.players as ScreenPlayer[];
  const showCorner = v.options.westernNumbers !== 'off';

  return (
    <div className="mjong mjong-watch">
      <div className="mjong-watch__head">
        <span>Hand {v.handNumber}</span>
        <span>{v.wallLeft} tiles left</span>
      </div>
      <div className="mjong-watch__seats">
        {v.ids.map((id, seat) => {
          const p = players.find((x) => x.id === id);
          const wind = WIND_SHORT[(seat - v.dealerSeat + 4) % 4];
          return (
            <div key={id} className={`mjong-seat${v.turn === id ? ' is-turn' : ''}`}>
              <span className="mjong-seat__tok">
                {p && <Token avatar={p.avatar} size={20} away={p.online === false} />}
              </span>
              <span className="mjong-seat__name">{nameOf(players, id)}</span>
              <span className="mjong-seat__wind">{wind}</span>
              <span className="mjong-seat__meta">{signed(v.scores[id] ?? 0)}</span>
            </div>
          );
        })}
      </div>
      <div className="mjong-watch__board">
        <SquareTable v={v} players={players} bottomSeat={0} showCorner={showCorner} compact />
      </div>
    </div>
  );
};

export const Reveal: GameUi['Reveal'] = ({ result, players, me }) => {
  const r = result.reveal as MahjongReveal | undefined;
  if (!r || !r.lastHand) return null;
  const showCorner = r.options?.westernNumbers !== 'off';
  return (
    <div className="mjong mjong-reveal">
      <HandSummaryPanel
        hand={r.lastHand}
        players={players}
        me={me ?? undefined}
        showCorner={showCorner}
      />
    </div>
  );
};

export const TvReveal: GameUi['TvReveal'] = ({ result, players }) => {
  const r = result.reveal as MahjongReveal | undefined;
  if (!r || !r.lastHand) return null;
  const showCorner = r.options?.westernNumbers !== 'off';
  return (
    <div className="mjong mjong-tv-reveal">
      <HandSummaryPanel hand={r.lastHand} players={players} showCorner={showCorner} />
    </div>
  );
};
