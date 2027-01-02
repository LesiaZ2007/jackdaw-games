'use client';

import { useState, type CSSProperties } from 'react';
import { Token, useMoment, VerdictMoment, type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import { hintPlay } from '../bot';
import type { CardCode } from '../cards';
import { describeCombo, explainSelection, findBeatingPlays } from '../combos';
import type {
  LandlordAction,
  LandlordPlayerView,
  LandlordReveal,
  LandlordTableView,
} from '../rules';
import {
  CardFace,
  CardRun,
  ComboGuideSheet,
  comboTag,
  EstateSeat,
  KittyStrip,
  Riffle,
  nameOf,
  PloughMark,
  SealMark,
  signed,
} from './parts';
import './landlord.css';

function HandMoment({
  v,
  players,
  me,
  tv,
}: {
  v: LandlordTableView;
  players: ScreenPlayer[];
  me?: string;
  tv?: boolean;
}) {
  const [fresh, dismiss] = useMoment(v.history.length);
  const last = fresh && v.lastHand ? v.lastHand : null;
  if (!last) return null;
  const iWon = me ? (last.landlord === me ? last.landlordWon : !last.landlordWon) : undefined;
  const title = last.landlordWon
    ? last.spring
      ? 'Landlord wins in a spring!'
      : 'Landlord wins!'
    : last.spring
      ? 'Farmers win in a spring!'
      : 'Farmers win!';
  const detail = `Hand ${last.handNumber}: stake ×${last.stake}${last.bombs ? `, ${last.bombs} bomb${last.bombs === 1 ? '' : 's'}` : ''}${last.rocket ? ', rocket' : ''}`;
  return (
    <VerdictMoment
      key={fresh}
      size={tv ? 'tv' : undefined}
      outcome={me ? (iWon ? 'win' : 'loss') : 'reveal'}
      title={title}
      detail={detail}
      avatar={players.find((p) => p.id === last.landlord)?.avatar}
      ms={2600}
      onDone={dismiss}
    />
  );
}

/** Split hand into up to 2 rows on narrow phones so cards remain big and untrimmed. */
function splitHandRows(hand: readonly CardCode[]): CardCode[][] {
  if (hand.length <= 11) return [[...hand]];
  const mid = Math.ceil(hand.length / 2);
  return [hand.slice(0, mid), hand.slice(mid)];
}

export const PlayerScreen: GameUi['PlayerScreen'] = ({
  view,
  me,
  sendAction,
  reactions,
  ...props
}) => {
  const v = view as LandlordPlayerView;
  const players = props.players as ScreenPlayer[];
  const myTurn = v.phase !== 'over' && v.turn === me;
  const myIndex = v.ids.indexOf(me);
  // Show opponents in clockwise seating order along the far edge.
  const leftId = v.ids[(myIndex + 1) % 3]!;
  const rightId = v.ids[(myIndex + 2) % 3]!;
  const isLandlord = v.landlord === me;
  const isFarmer = v.landlord !== null && v.landlord !== me;
  const forcedBid = v.redeals >= 2 && v.ids[v.firstBidder] === me && v.highBid === 0;

  const [picked, setPicked] = useState<string[]>([]);
  const [hintStep, setHintStep] = useState(0);
  const [guideOpen, setGuideOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  // A new deal starts with nothing picked, even if one of the same cards comes back.
  const dealKey = `${v.handNumber}:${v.redeals}`;
  const [seenDeal, setSeenDeal] = useState(dealKey);
  if (seenDeal !== dealKey) {
    setSeenDeal(dealKey);
    setPicked([]);
    setHintStep(0);
  }

  // Drop stale selections whenever cards leave hand.
  const handSet = new Set(v.hand);
  const selectedCards = picked.filter((c): c is CardCode => handSet.has(c as CardCode));
  const selectedSet = new Set(selectedCards);

  const selection = explainSelection(selectedCards, v.lastPlay?.combo ?? null);

  const toggleCard = (c: CardCode) => {
    setHintStep(0);
    setPicked((prev) => (prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]));
  };

  const doAction = async (action: LandlordAction) => {
    if (busy) return;
    setBusy(true);
    const ok = await sendAction(action);
    if (ok) {
      setPicked([]);
      setHintStep(0);
    }
    setBusy(false);
  };

  const onHint = () => {
    if (!myTurn || v.phase !== 'play') return;
    if (!v.lastPlay) {
      const lead = hintPlay(v);
      if (lead) setPicked(lead);
      return;
    }
    const beats = findBeatingPlays(v.hand, v.lastPlay.combo);
    if (beats.length === 0) {
      setPicked([]);
      return;
    }
    const pick = beats[hintStep % beats.length]!;
    setPicked(pick);
    setHintStep((n) => n + 1);
  };

  const roleText = isLandlord ? 'Landlord' : isFarmer ? 'Farmer' : 'Bidding';
  const myScore = v.scores[me] ?? 0;

  const statusLine =
    v.phase === 'over'
      ? 'Match complete.'
      : v.phase === 'bid'
        ? myTurn
          ? forcedBid
            ? 'Two redeals, so you must bid at least 1.'
            : 'Bid 1, 2, or 3 for the kitty, or pass.'
          : `${nameOf(players, v.turn, me)} to bid.`
        : myTurn
          ? selection.text
          : `${nameOf(players, v.turn, me)} to play.`;

  const rows = splitHandRows(v.hand);

  return (
    <div className="lndrd lndrd--play">
      <header className="lndrd-head">
        <span className="lndrd-head__hand">
          Hand <strong>{v.handNumber}</strong>/{v.totalHands}
        </span>
        <span className="lndrd-head__stake">
          Stake <strong>×{v.stake}</strong>
        </span>
        <button
          type="button"
          className="lndrd-guide-btn"
          onClick={() => setGuideOpen(true)}
          aria-label="What can I play?"
        >
          What can I play?
        </button>
      </header>

      <div className="lndrd-body">
        <section className="lndrd-table" aria-label="The table">
          {/* Far edge: Song dynasty handscroll band with the two opponent estates */}
          <div className="lndrd-scroll">
            <div className="lndrd-estates">
              <EstateSeat v={v} id={leftId} players={players} me={me} reactions={reactions} />
              <EstateSeat v={v} id={rightId} players={players} me={me} reactions={reactions} />
            </div>
          </div>

          {/* Center trick & kitty */}
          <div className="lndrd-center">
            <KittyStrip v={v} size="kitty" />
            <Riffle v={v} />
            <div className="lndrd-trick" aria-label="Current play on the table">
              {v.phase === 'bid' ? (
                <p className="lndrd-trick__empty">
                  {v.redeals > 0 ? `Redeal ${v.redeals}. ` : ''}
                  {v.highBid > 0
                    ? `High bid: ${v.highBid} by ${nameOf(players, v.highBidder!, me)}`
                    : 'Waiting for the first bid'}
                </p>
              ) : v.lastPlay ? (
                <div className="lndrd-trick__play">
                  <span className="lndrd-trick__who">
                    {nameOf(players, v.lastPlay.by, me)} played {comboTag(v.lastPlay.combo)}
                  </span>
                  <CardRun
                    cards={v.lastPlay.cards}
                    size="table"
                    label={describeCombo(v.lastPlay.combo)}
                  />
                </div>
              ) : (
                <p className="lndrd-trick__empty">
                  {myTurn
                    ? 'Your lead. Play any combination.'
                    : `${nameOf(players, v.turn, me)} leads.`}
                </p>
              )}
            </div>
          </div>

          {/* Player's own estate strip */}
          <div className="lndrd-me-bar">
            <span className="lndrd-me-bar__role">
              {isLandlord && <SealMark size={16} />}
              {isFarmer && <PloughMark size={16} />}
              <strong>{roleText}</strong>
              <span className="lndrd-me-bar__score">{signed(myScore)} pts</span>
            </span>
            <span className="lndrd-me-bar__count">
              {v.hand.length} {v.hand.length === 1 ? 'card' : 'cards'}
            </span>
          </div>
        </section>

        {/* Desktop side panel: full scores, kitty & recent hand log */}
        <aside className="lndrd-side" aria-label="Scores and history">
          <div className="lndrd-side__box">
            <h3>Estates</h3>
            <ul className="lndrd-scoreboard">
              {v.ids.map((id) => {
                const p = players.find((x) => x.id === id);
                return (
                  <li key={id} className={v.turn === id ? 'is-turn' : ''}>
                    {p && <Token avatar={p.avatar} size={26} />}
                    <span className="lndrd-scoreboard__name">{nameOf(players, id, me)}</span>
                    {v.landlord === id && <SealMark size={14} />}
                    {v.landlord !== null && v.landlord !== id && <PloughMark size={14} />}
                    <strong>{signed(v.scores[id] ?? 0)}</strong>
                  </li>
                );
              })}
            </ul>
          </div>
          <div className="lndrd-side__box">
            <h3>Recent hands</h3>
            {v.history.length === 0 ? (
              <p className="lndrd-side__empty">First hand in play.</p>
            ) : (
              <ol className="lndrd-side__log">
                {[...v.history]
                  .reverse()
                  .slice(0, 6)
                  .map((h) => (
                    <li key={h.handNumber}>
                      <span>
                        #{h.handNumber} {h.landlordWon ? 'Landlord' : 'Farmers'}
                        {h.spring ? ' · Spring' : ''}
                      </span>
                      <strong>×{h.stake}</strong>
                    </li>
                  ))}
              </ol>
            )}
          </div>
        </aside>
      </div>

      {/* Hand and controls dock */}
      <section className="lndrd-dock" aria-label="Your hand and actions">
        <p
          className={`lndrd-status${myTurn && v.phase === 'play' && selectedCards.length > 0 ? (selection.legal ? ' is-legal' : ' is-illegal') : ''}`}
          role="status"
          aria-live="polite"
        >
          {statusLine}
        </p>

        <div
          className="lndrd-hand"
          role="group"
          aria-label="Your cards"
          style={{ '--total': Math.max(4, v.hand.length) } as CSSProperties}
        >
          {rows.map((row, ri) => (
            <div
              key={ri}
              className="lndrd-hand__row"
              style={{ '--cols': Math.max(4, row.length) } as CSSProperties}
            >
              {row.map((c, ci) => (
                <CardFace
                  key={c}
                  card={c}
                  tucked={ci > 0}
                  selected={selectedSet.has(c)}
                  disabled={busy}
                  onClick={() => toggleCard(c)}
                />
              ))}
            </div>
          ))}
        </div>

        <div className="lndrd-controls">
          {v.phase === 'bid' ? (
            <>
              <button
                type="button"
                className="lndrd-btn"
                disabled={!myTurn || busy || forcedBid}
                onClick={() => void doAction({ type: 'bid', seq: v.seq, amount: 0 })}
              >
                Pass
              </button>
              {([1, 2, 3] as const).map((amt) => (
                <button
                  key={amt}
                  type="button"
                  className={`lndrd-btn${amt === 3 ? ' lndrd-btn--primary' : ''}`}
                  disabled={!myTurn || busy || amt <= v.highBid}
                  onClick={() => void doAction({ type: 'bid', seq: v.seq, amount: amt })}
                >
                  Bid {amt}
                </button>
              ))}
            </>
          ) : (
            <>
              <button
                type="button"
                className="lndrd-btn"
                disabled={!myTurn || busy || !v.lastPlay}
                onClick={() => void doAction({ type: 'pass', seq: v.seq })}
              >
                Pass
              </button>
              <button
                type="button"
                className="lndrd-btn"
                disabled={!myTurn || busy}
                onClick={onHint}
              >
                Hint
              </button>
              <button
                type="button"
                className="lndrd-btn"
                disabled={selectedCards.length === 0 || busy}
                onClick={() => {
                  setPicked([]);
                  setHintStep(0);
                }}
              >
                Clear
              </button>
              <button
                type="button"
                className={`lndrd-btn lndrd-btn--primary${myTurn && selection.legal ? ' is-ready' : ''}`}
                disabled={!myTurn || !selection.legal || busy}
                onClick={() => void doAction({ type: 'play', seq: v.seq, cards: selectedCards })}
              >
                Play{selectedCards.length > 0 ? ` (${selectedCards.length})` : ''}
              </button>
            </>
          )}
        </div>
      </section>

      <ComboGuideSheet open={guideOpen} onClose={() => setGuideOpen(false)} />
      <HandMoment v={v} players={players} me={me} />
    </div>
  );
};

export const TvScreen: GameUi['TvScreen'] = ({ tableView, reactions, ...props }) => {
  const v = tableView as LandlordTableView;
  const players = props.players as ScreenPlayer[];

  return (
    <div className="lndrd lndrd-tv">
      <div className="lndrd-tv__main">
        <div className="lndrd-scroll lndrd-scroll--tv">
          <div className="lndrd-tv__estates">
            {v.ids.map((id) => (
              <EstateSeat key={id} v={v} id={id} players={players} reactions={reactions} tv />
            ))}
          </div>
        </div>

        <div className="lndrd-tv__center">
          <KittyStrip v={v} size="kitty" />
          <Riffle v={v} />
          <div className="lndrd-tv__trick">
            {v.phase === 'bid' ? (
              <p>
                {v.highBid > 0
                  ? `High bid ${v.highBid} (${nameOf(players, v.highBidder!)})`
                  : `${nameOf(players, v.turn)} to bid`}
              </p>
            ) : v.lastPlay ? (
              <>
                <span className="lndrd-tv__trick-label">
                  {nameOf(players, v.lastPlay.by)} played {comboTag(v.lastPlay.combo)}
                </span>
                <CardRun
                  cards={v.lastPlay.cards}
                  size="table"
                  label={describeCombo(v.lastPlay.combo)}
                />
              </>
            ) : (
              <p>{nameOf(players, v.turn)} leads the trick</p>
            )}
          </div>
        </div>
      </div>

      <aside className="lndrd-tv__side">
        <h2>
          Hand <strong>{v.handNumber}</strong> / {v.totalHands}
        </h2>
        <p className="lndrd-tv__stake">Stake ×{v.stake}</p>
        <ul className="lndrd-tv__scores">
          {v.ids.map((id) => {
            const p = players.find((x) => x.id === id);
            return (
              <li key={id} className={v.turn === id ? 'is-turn' : ''}>
                {p && <Token avatar={p.avatar} size={44} />}
                <span className="lndrd-tv__name">{nameOf(players, id)}</span>
                {v.landlord === id && <SealMark size={24} />}
                {v.landlord !== null && v.landlord !== id && <PloughMark size={24} />}
                <strong>{signed(v.scores[id] ?? 0)}</strong>
              </li>
            );
          })}
        </ul>
      </aside>

      <HandMoment v={v} players={players} tv />
    </div>
  );
};

export const WatchScreen: NonNullable<GameUi['WatchScreen']> = ({
  tableView,
  players,
  reactions,
}) => {
  const v = tableView as LandlordTableView;
  const ps = players as ScreenPlayer[];
  return (
    <div className="lndrd lndrd-watch">
      <header className="lndrd-head">
        <span className="lndrd-head__hand">
          Hand <strong>{v.handNumber}</strong>/{v.totalHands}
        </span>
        <span className="lndrd-head__stake">
          Stake <strong>×{v.stake}</strong>
        </span>
      </header>
      <div className="lndrd-scroll">
        <div className="lndrd-estates lndrd-estates--three">
          {v.ids.map((id) => (
            <EstateSeat key={id} v={v} id={id} players={ps} reactions={reactions} />
          ))}
        </div>
      </div>
      <div className="lndrd-center">
        <KittyStrip v={v} size="kitty" />
        <Riffle v={v} />
        <div className="lndrd-trick">
          {v.lastPlay ? (
            <div className="lndrd-trick__play">
              <span className="lndrd-trick__who">
                {nameOf(ps, v.lastPlay.by)} played {comboTag(v.lastPlay.combo)}
              </span>
              <CardRun cards={v.lastPlay.cards} size="table" />
            </div>
          ) : (
            <p className="lndrd-trick__empty">
              {v.phase === 'bid' ? `${nameOf(ps, v.turn)} to bid` : `${nameOf(ps, v.turn)} to lead`}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

function ScoreLedger({
  rv,
  players,
  tv,
}: {
  rv: LandlordReveal;
  players: ScreenPlayer[];
  tv?: boolean;
}) {
  const order = [...rv.ids].sort((a, b) => (rv.scores[b] ?? 0) - (rv.scores[a] ?? 0));
  return (
    <div className={`lndrd lndrd-reveal${tv ? ' lndrd-reveal--tv' : ''}`}>
      <div className="lndrd-reveal__standings">
        {order.map((id) => {
          const p = players.find((x) => x.id === id);
          return (
            <div key={id} className="lndrd-reveal__player">
              {p && <Token avatar={p.avatar} size={tv ? 44 : 28} />}
              <b>{p?.name ?? 'Someone'}</b>
              <strong>{signed(rv.scores[id] ?? 0)}</strong>
            </div>
          );
        })}
      </div>
      <ol className="lndrd-reveal__hands">
        {rv.history.map((h) => (
          <li key={h.handNumber}>
            <span className="lndrd-reveal__tag">Hand {h.handNumber}</span>
            <span>
              {h.landlordWon ? 'Landlord' : 'Farmers'} won · {nameOf(players, h.landlord)} bid{' '}
              {h.bid}
              {h.bombs > 0 ? ` · ${h.bombs} bomb${h.bombs === 1 ? '' : 's'}` : ''}
              {h.rocket ? ' · rocket' : ''}
              {h.spring ? ' · spring' : ''}
            </span>
            <strong>×{h.stake}</strong>
          </li>
        ))}
      </ol>
    </div>
  );
}

export const Reveal: NonNullable<GameUi['Reveal']> = ({ result, players }) => (
  <ScoreLedger rv={result.reveal as LandlordReveal} players={players} />
);

export const TvReveal: NonNullable<GameUi['TvReveal']> = ({ result, players }) => (
  <ScoreLedger rv={result.reveal as LandlordReveal} players={players} tv />
);
