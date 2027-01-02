'use client';

import { useState } from 'react';
import { Token, useMoment, VerdictMoment, type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import {
  visibleToPlayer,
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
import { pointsText, wonPoints } from '../scoring';
import { wildKind, tileKind, tileName, WIND_NAMES, WIND_SHORT } from '../tiles';
import { HandSummaryPanel, MeldRow, MjTile, WildGuide, nameOf, signed } from './parts';
import { useHandMotion } from './hand-motion';
import { Table } from './table';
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
    ? 'Nobody wins'
    : last.winner === me
      ? 'Mahjong! You win'
      : `${nameOf(players, last.winner!, me)} wins`;
  const detail = last.draw
    ? 'The wall ran out.'
    : `${pointsText(wonPoints(last))} · ${last.reason}`;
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

type Group = ReturnType<typeof groupHandForDisplay>[number] & { bare?: boolean };

/** The hand in two rows of at most seven, keeping each set together wherever it fits. */
function handRows(tiles: readonly number[], wild?: number): [Group[], Group[]] {
  const units: Group[] = groupHandForDisplay(tiles, wild).flatMap((g): Group[] =>
    g.kind === 'loose' ? g.tiles.map((t, i) => ({ ...g, tiles: [t], bare: i > 0 })) : [g],
  );
  const rows: [Group[], Group[]] = [[], []];
  let room = 7;
  let left = 7;
  for (const u of units) {
    if (u.tiles.length <= room) {
      rows[0].push(u);
      room -= u.tiles.length;
    } else {
      rows[1].push(u);
      left -= u.tiles.length;
    }
  }
  // A hand of awkward sizes: split it down the middle instead.
  if (left < 0) {
    const flat = units.flatMap((u) =>
      u.tiles.map((t, i) => ({ ...u, tiles: [t], bare: u.bare || i > 0 })),
    );
    return [flat.slice(0, 7), flat.slice(7)];
  }
  for (const row of rows) {
    let seen = false;
    for (const u of row)
      if (u.kind === 'loose') {
        u.bare = seen;
        seen = true;
      }
  }
  return rows;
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

  const wild = wildKind(v.indicator);
  const visible = visibleToPlayer(v);
  const handKinds = v.hand.map(tileKind);
  const bestDiscard =
    isMyTurn && !v.canSelfWin ? suggestDiscardTile(v.hand, v.myMelds.length, visible, wild) : null;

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

  const hand = useHandMotion(v);
  const [row1, row2] = handRows(v.hand, wild);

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
            wild,
          ),
        }))
      : [];

  const renderHandRow = (row: Group[], melds: boolean) => (
    <div className={`mjong-hand__row${melds && v.myMelds.length > 0 ? ' has-melds' : ''}`}>
      {row.map((g) => (
        <div key={g.tiles[0]} className={`mjong-unit is-${g.kind}${g.bare ? ' is-bare' : ''}`}>
          <span className="mjong-unit__tag">{g.bare ? '' : g.label}</span>
          <div className="mjong-unit__tiles">
            {g.tiles.map((tile) => {
              const k = tileKind(tile);
              const isSel = activeSelected === tile;
              const isSuggested = suggestOn && isMyTurn && bestDiscard?.kind === k;
              const isNew = isMyTurn && v.justDrawn === tile;
              return (
                <MjTile
                  key={tile}
                  tile={tile}
                  kind={k}
                  showCorner={showCorner}
                  size="hand"
                  selected={isSel}
                  suggested={isSuggested}
                  wild={k === wild}
                  justDrawn={isNew}
                  disabled={!isMyTurn || busy}
                  ariaLabel={`${tileName(k)}${k === wild ? ', wild' : ''}${isNew ? ', just drawn' : ''}${isSel ? ', tap again to throw it away' : ''}${isSuggested ? ', suggested' : ''}`}
                  onClick={() => handleTileTap(tile)}
                />
              );
            })}
          </div>
        </div>
      ))}
      {melds && v.myMelds.length > 0 && (
        <div className="mjong-hand__mine" aria-label="Sets you have shown">
          <MeldRow melds={v.myMelds} showCorner={showCorner} size="xs" revealConcealed />
        </div>
      )}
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
        return <p className="mjong-actions__line is-muted">Waiting for the others to decide.</p>;
      }
      if (claimAdviceList.length === 0) {
        return <p className="mjong-actions__line is-muted">Someone may want the {discardName}.</p>;
      }
      const hasWin = claimAdviceList.some((x) => x.opt.kind === 'win');
      return (
        <div className="mjong-claim">
          <p className="mjong-actions__line">
            <strong>{nameOf(players, v.claim.from, me)}</strong>{' '}
            {v.claim.kind === 'rob' ? 'is adding' : 'threw away'} the <strong>{discardName}</strong>
            .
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
              {hasWin ? 'Don’t win yet' : 'Pass'}
            </button>
          </div>
        </div>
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
                Throw away {tileKind(activeSelected) === wild ? 'wild ' : ''}
                {tileName(tileKind(activeSelected))}
              </button>
            ) : (
              <p className="mjong-actions__line">
                {bestDiscard &&
                (wild === undefined ||
                  bestDiscard.shantenAfter > 0 ||
                  bestDiscard.useful.length > 0)
                  ? `${tilesAwayPhrase(bestDiscard.shantenAfter)} Tap a tile to throw away.`
                  : 'Tap a tile to pick it.'}
              </p>
            )}
          </div>
          {suggestOn && bestDiscard && activeSelected === null && (
            <p className="mjong-actions__line is-muted">
              Try the {tileName(bestDiscard.kind)}: {bestDiscard.reason}.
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
        <WildGuide indicator={v.indicator} showCorner={showCorner} />
        <div className="mjong-table-wrap">
          <Table v={v} players={players} bottom={mySeat} own />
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

      <section className="mjong-hand" aria-label="Your tiles" ref={hand}>
        {renderHandRow(row1, row2.length === 0)}
        {row2.length > 0 && renderHandRow(row2, true)}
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

  const card = (seat: number) => {
    const id = v.ids[seat]!;
    const p = players.find((x) => x.id === id);
    const melds = v.melds[id] ?? [];
    return (
      <div
        key={id}
        className={`mjong-tv__seat${v.phase === 'play' && v.turn === id ? ' is-turn' : ''}`}
      >
        {p && <Token avatar={p.avatar} size={72} away={p.online === false} />}
        <strong className="mjong-tv__name">{nameOf(players, id)}</strong>
        <span>
          {WIND_NAMES[(seat - v.dealerSeat + 4) % 4]}
          {seat === v.dealerSeat && ', dealer'}
        </span>
        <b className="mjong-tv__score">{signed(v.scores[id] ?? 0)}</b>
        {melds.length > 0 && <MeldRow melds={melds} showCorner={showCorner} size="tv" />}
      </div>
    );
  };

  return (
    <div className="mjong mjong-tv">
      <div className="mjong-tv__side">{[2, 3].map(card)}</div>
      <WildGuide indicator={v.indicator} showCorner={showCorner} />
      <Table v={v} players={players} bottom={0} />
      <div className="mjong-tv__side">{[1, 0].map(card)}</div>
      <HandMoment v={v} players={players} tv />
    </div>
  );
};

export const WatchScreen: GameUi['WatchScreen'] = ({ tableView, ...props }) => {
  const v = tableView as MahjongTableView;
  const players = props.players as ScreenPlayer[];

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
        <WildGuide indicator={v.indicator} showCorner={v.options.westernNumbers !== 'off'} />
        <Table v={v} players={players} bottom={0} />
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
