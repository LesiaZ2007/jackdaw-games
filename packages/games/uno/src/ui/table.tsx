'use client';

import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import type { Reaction } from '@jackdaw/engine';
import { PlayerReaction, Tally, Token, type ScreenPlayer } from '@jackdaw/ui';
import { COLOUR_NAME, cardName, cardOf, type Colour } from '../cards';
import type { UnoTableView, Move } from '../rules';
import { cardRectAt, flyFrom, tiltOf } from './fly';
import { GameCard } from './pieces';

/** What the newest moves did to each seat: "Skipped", "+2", "Caught! +2". */
export function seatTags(moves: Move[]): Map<string, { text: string; seq: number; bad: boolean }> {
  const tags = new Map<string, { text: string; seq: number; bad: boolean }>();
  const put = (id: string | undefined, text: string, seq: number, bad = true) => {
    if (id) tags.set(id, { text, seq, bad });
  };
  for (const m of moves.slice(-2)) {
    const face = m.card !== undefined ? cardOf(m.card).face : null;
    if (m.kind === 'play' && (face === 'skip' || (face === 'rev' && m.target)))
      put(m.target, 'Skipped', m.seq);
    if (m.kind === 'take') put(m.player, `+${m.count}`, m.seq);
    if (m.kind === 'draw')
      put(m.player, m.count ? `Drew ${m.count}` : 'No cards left', m.seq, false);
    if (m.kind === 'pass') put(m.player, 'Kept it', m.seq, false);
    if (m.kind === 'catch') put(m.target, `Caught! +${m.count}`, m.seq);
    if (m.kind === 'challenge') {
      if (m.ok) put(m.target, `Bluffed! +${m.count}`, m.seq);
      else put(m.player, `Wrong! +${m.count}`, m.seq);
    }
  }
  return tags;
}

/** Who the move handed cards to (a draw, a Draw Two or Four taken, a catch, a challenge), and how many. */
export function takerOf(m: Move | undefined): { id: string; count: number } | null {
  if (!m || !m.count) return null;
  const id =
    m.kind === 'draw' || m.kind === 'take'
      ? m.player
      : m.kind === 'catch'
        ? m.target
        : m.kind === 'challenge'
          ? m.ok
            ? m.target
            : m.player
          : undefined;
  return id ? { id, count: m.count } : null;
}

/** The word stamped over the pile when an action card goes down. */
export function flashOf(m: Move | undefined): string | null {
  if (!m || m.kind !== 'play' || m.card === undefined) return null;
  const face = cardOf(m.card).face;
  if (face === 'skip') return 'Skip!';
  if (face === 'rev') return 'Reverse!';
  if (face === 'draw2') return '+2!';
  if (face === 'wild4') return '+4!';
  if (face === 'wild') return `${COLOUR_NAME[m.colour ?? 'r']}!`;
  return null;
}

/**
 * The cloth the whole table is laid with: printed cotton in the color in play. When the color
 * changes, the new cloth spreads out over the old one from the pile.
 */
export function Cloth({ colour }: { colour: Colour }) {
  const [laid, setLaid] = useState<{ now: Colour; was: Colour | null }>({ now: colour, was: null });
  if (laid.now !== colour) setLaid({ now: colour, was: laid.now });
  return (
    <div className="uno-cloth" aria-hidden="true">
      {laid.was && <i className={`uno-cloth__piece uno-cloth__piece--${laid.was}`} />}
      <i
        key={`${laid.was}${laid.now}`}
        className={`uno-cloth__piece uno-cloth__piece--${laid.now}${laid.was ? ' is-spreading' : ''}`}
      />
    </div>
  );
}

/** Where the others sit: over the top of the table from your left to your right, in percent. */
export function seatAt(k: number, n: number): { x: number; y: number } {
  if (k === 0) return { x: 50, y: 100 };
  const others = n - 1;
  // Eight or more: two columns down the sides and a row across the top, so no two seats collide.
  if (others >= 7) {
    const side = others === 7 ? 2 : 3;
    const top = others - side * 2;
    const down = (row: number) => (side === 2 ? 38 + row * 34 : 35 + row * 23);
    if (k <= side) return { x: 14, y: down(side - k) };
    if (k > others - side) return { x: 86, y: down(k - (others - side) - 1) };
    return { x: 50 + (k - side - (top + 1) / 2) * (top === 2 ? 38 : 31), y: 12 };
  }
  // Few people sit round the top; a full table reaches down both sides.
  const reach = others === 1 ? 0 : Math.min(114, 40 + others * 9);
  const a = ((others === 1 ? 0 : -reach + ((k - 1) / (others - 1)) * reach * 2) * Math.PI) / 180;
  return { x: 50 + 36 * Math.sin(a), y: 44 - 34 * Math.cos(a) };
}

/** The way play turns: a stitched line that runs that way, with arrowheads on it. */
function Ring({ dir, box }: { dir: 1 | -1; box: { w: number; h: number } }) {
  const [rx, ry] = [box.w * 0.41, box.h * 0.38];
  return (
    <svg
      key={dir}
      className={dir === 1 ? 'uno-arrows' : 'uno-arrows uno-arrows--back'}
      viewBox={`0 0 ${box.w} ${box.h}`}
    >
      <ellipse cx={box.w / 2} cy={box.h * 0.49} rx={rx} ry={ry} strokeDasharray="14 9" />
      {[-125, -55, 55, 125].map((deg) => {
        const a = (deg * Math.PI) / 180;
        const turn = (Math.atan2(ry * Math.sin(a), rx * Math.cos(a)) * 180) / Math.PI;
        const [x, y] = [box.w / 2 + rx * Math.sin(a), box.h * 0.49 - ry * Math.cos(a)];
        return (
          <path
            key={deg}
            d="M-9 -11L7 0L-9 11"
            transform={`translate(${x} ${y}) rotate(${turn + (dir === 1 ? 0 : 180)})`}
          />
        );
      })}
    </svg>
  );
}

/**
 * The table from your seat: the draw pile and a large discard pile in the middle, the others
 * round the top with their token, name, how many cards they hold and their score in a longer
 * game, and you along the bottom edge. A stitched line runs round it the way play goes. The phone's table (the TV draws its own, in tv.tsx).
 */
export function UnoTable({
  t,
  players,
  me,
  reactions,
  onDraw,
  launchedFrom,
}: {
  t: UnoTableView;
  players: ScreenPlayer[];
  me?: string;
  reactions?: Reaction[];
  /** Tapping the draw pile draws (on your turn). */
  onDraw?: () => void;
  /** Where a card you just played left your hand, so it flies from there to the pile. */
  launchedFrom?: (card: number) => DOMRect | null;
}) {
  const byId = new Map(players.map((p) => [p.id, p]));
  const name = (id: string) => byId.get(id)?.name ?? 'Someone';
  const n = t.players.length;
  const start = me && t.players.includes(me) ? t.players.indexOf(me) : 0;
  const order = t.players.map((_, k) => t.players[(start + k) % n]!);
  const tags = seatTags(t.moves);
  const lastMove = t.moves[t.moves.length - 1];
  const lastPlay = [...t.moves].reverse().find((m) => m.kind === 'play');
  const flash = lastMove && lastMove.kind === 'play' ? flashOf(lastMove) : null;
  const done = t.phase !== 'play';
  // The last few cards played this round lie under the top one, each at its own angle.
  const plays = t.moves.filter((m) => m.kind === 'play' && m.card !== undefined);
  const under = lastPlay ? plays.slice(-3, -1) : [];
  const taker = done ? null : takerOf(lastMove);
  const ghosts = taker && taker.id !== me ? Math.min(taker.count, 4) : 0;

  const tableRef = useRef<HTMLDivElement>(null);
  const topRef = useRef<HTMLSpanElement>(null);
  const ghostRef = useRef<HTMLSpanElement>(null);
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  useLayoutEffect(() => {
    const el = tableRef.current;
    if (!el) return;
    const measure = () => setBox({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const seatEls = useRef(new Map<string, HTMLElement>());
  // What has already been animated: nothing flies for moves made before this screen opened.
  const shown = useRef(lastMove?.seq ?? 0);

  useLayoutEffect(() => {
    const seq = lastMove?.seq ?? 0;
    if (seq <= shown.current) return;
    shown.current = seq;
    const table = tableRef.current;
    const pileW = table?.querySelector('.uno-deck .uno-card')?.getBoundingClientRect().width ?? 0;
    // A card played: from your hand, or from the player's seat, onto the pile.
    if (lastMove?.kind === 'play' && lastMove.card !== undefined) {
      const top = topRef.current;
      const from =
        (lastMove.player === me ? launchedFrom?.(lastMove.card) : null) ??
        cardRectAt(seatEls.current.get(lastMove.player), pileW * 0.5);
      if (!flyFrom(top, from, { duration: 480, spin: tiltOf(seq) - 24 })) {
        top?.classList.add('uno-land');
      }
    }
    // Cards drawn by someone else: backs from the deck to their seat (yours land in your hand).
    const deck = table?.querySelector('.uno-deck .uno-card:last-of-type');
    const from = deck?.getBoundingClientRect();
    Array.from(ghostRef.current?.children ?? []).forEach((el, k) =>
      flyFrom(el, from, { delay: k * 90, duration: 420 }),
    );
  });

  return (
    <div
      ref={tableRef}
      className="uno-table"
      data-count={n}
      style={{ '--uno-now': `var(--uno-${t.colour})` } as CSSProperties}
    >
      <div className="uno-mat" aria-hidden="true">
        {box && box.w > 0 && <Ring dir={t.dir} box={box} />}
      </div>
      <div className="uno-middle">
        <div className="uno-piles">
          <button
            type="button"
            className="uno-deck"
            onClick={onDraw}
            disabled={!onDraw}
            aria-label={
              onDraw ? `Draw a card (${t.deckCount} left)` : `${t.deckCount} cards to draw`
            }
          >
            <GameCard down className="uno-deck__under" />
            <GameCard down />
            <span className="uno-deck__n">{t.deckCount}</span>
          </button>
          <span className="uno-discard" aria-live="polite">
            {under.map((m) => (
              <span
                key={m.seq}
                className="uno-discard__under"
                style={{ '--tilt': `${tiltOf(m.seq)}deg` } as CSSProperties}
                aria-hidden="true"
              >
                <GameCard id={m.card} called={m.colour} />
              </span>
            ))}
            {t.top !== null && (
              <span
                key={`${t.round}-${lastPlay?.seq ?? 0}`}
                ref={topRef}
                className="uno-discard__top"
                style={{ '--tilt': `${lastPlay ? tiltOf(lastPlay.seq) : 0}deg` } as CSSProperties}
              >
                <GameCard id={t.top} called={t.colour} label={`On the pile: ${cardOfName(t)}`} />
              </span>
            )}
          </span>
        </div>
        <p className="uno-now">
          <span className={`uno-swatch uno-swatch--${t.colour}`} aria-hidden="true" />
          {done ? `Round ${t.round}` : COLOUR_NAME[t.colour]}
        </p>
        {flash && !done && (
          <span key={lastMove!.seq} className="uno-flash" aria-hidden="true">
            {flash}
          </span>
        )}
      </div>

      {order.map((id, k) => {
        const { x, y } = seatAt(k, n);
        const p = byId.get(id);
        const count = t.counts[id] ?? 0;
        const tag = tags.get(id);
        const won = done && t.last?.winner === id;
        const classes = [
          'uno-seat',
          id === me && 'uno-seat--me',
          k === 0 && 'uno-seat--near',
          t.toAct === id && 'uno-seat--turn',
          won && 'uno-seat--won',
          !done && count === 1 && 'uno-seat--last',
          !done && tag?.bad && 'uno-seat--hit',
        ]
          .filter(Boolean)
          .join(' ');
        return (
          <div
            key={id}
            className={classes}
            style={{ left: `${x}%`, top: `${y}%` }}
            aria-label={`${name(id)}${id === me ? ' (you)' : ''}, ${count} ${count === 1 ? 'card' : 'cards'}${t.toAct === id ? ', to play' : ''}`}
          >
            <span
              className="uno-seat__tok"
              ref={(el) => {
                if (el) seatEls.current.set(id, el);
                else seatEls.current.delete(id);
              }}
            >
              {p && <Token avatar={p.avatar} away={!p.online} />}
              <PlayerReaction reactions={reactions} playerId={id} name={name(id)} />
              {id !== me && count > 0 && (
                <span className="uno-seat__fan" aria-hidden="true">
                  {Array.from({ length: Math.min(count, 5) }, (_, i) => (
                    <GameCard
                      key={i}
                      down
                      style={{ rotate: `${(i - Math.min(count, 5) / 2) * 9}deg` }}
                    />
                  ))}
                </span>
              )}
              <span className="uno-seat__count" aria-hidden="true">
                {count}
              </span>
            </span>
            <span className="uno-seat__name" title={name(id)}>
              <span className="uno-seat__who">{id === me ? 'You' : name(id)}</span>
              {t.target > 0 && (
                <span className="uno-seat__score" aria-label={`${t.scores[id] ?? 0} points`}>
                  <Tally value={t.scores[id] ?? 0} />
                </span>
              )}
            </span>
            {!done && t.called.includes(id) && <span className="uno-call">UNO!</span>}
            {!done && t.uncalled === id && (
              <span className="uno-call uno-call--open">One card</span>
            )}
            {tag && !done && (
              <span key={tag.seq} className={tag.bad ? 'uno-tag uno-tag--bad' : 'uno-tag'}>
                {tag.text}
              </span>
            )}
            {won && <span className="uno-tag uno-tag--won">Out!</span>}
            {ghosts > 0 && taker!.id === id && (
              <span
                key={`ghosts-${lastMove!.seq}`}
                ref={ghostRef}
                className="uno-ghosts"
                aria-hidden="true"
              >
                {Array.from({ length: ghosts }, (_, k) => (
                  <GameCard key={k} down />
                ))}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

function cardOfName(t: UnoTableView): string {
  const wild = cardOf(t.top!).colour === null;
  return wild ? `${cardName(t.top!)}, ${COLOUR_NAME[t.colour]} called` : cardName(t.top!);
}
