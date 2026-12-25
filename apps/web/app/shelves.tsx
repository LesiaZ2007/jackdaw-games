'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { CoverArt, Plaque, range, Sheet } from '@jackdaw/ui';
import {
  boxes,
  CAPTIONS,
  INDEX_LINES,
  SHELVES,
  unfitReason,
  type BoxEntry,
  type Shelf,
} from '@/lib/games-lite';
import { MAX_PLAYERS } from './games/filters';
import './shelves.css';

const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const countOf = (n: number) => (n === 1 ? '1 game' : `${n} games`);
const byName = [...boxes].sort((a, b) => a.meta.name.localeCompare(b.meta.name));
const box = new Map(boxes.map((b) => [b.meta.id, b]));

/** Loose spelling for the index: "pacman" finds "Pac Man". */
const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * The games, as a cabinet: every game's printed cover in a linework frame, standing on ledges a
 * few to a shelf. Arrows or a swipe turn a shelf. The index lists the same games by name, with a
 * search. A group size leaves out what won't fit, and "Surprise me" draws one that does.
 */
export function GameShelves({
  title = 'The games',
  group,
  selected,
  onChoose,
  aside,
}: {
  title?: string;
  /** How many are at the table: what won't fit them stays on the shelf, marked with why. */
  group?: number;
  selected?: string | null;
  /** Picking a game in a lobby. Without it, a cover opens the game's page. */
  onChoose?: (id: string, cover: Element | null) => void;
  /** Sits at the end of the top row, e.g. a way back. */
  aside?: ReactNode;
}) {
  const pick: Pick = { onChoose, selected, group };
  const [view, setView] = useState<'shelves' | 'index'>('shelves');
  const [players, setPlayers] = useState<number | null>(null);
  const [find, setFind] = useState('');
  const [drawing, setDrawing] = useState(false);

  const fits = (b: BoxEntry) => !players || !unfitReason(b.meta, players);
  const pool = boxes.filter((b) => fits(b) && !(group && unfitReason(b.meta, group)));
  const shelves = SHELVES.map((s) => ({
    ...s,
    boxes: s.games.flatMap((id) => box.get(id) ?? []).filter(fits),
  })).filter((s) => s.boxes.length > 0);
  const wanted = plain(find);
  const listed = byName.filter(
    (b) =>
      fits(b) &&
      (plain(b.meta.name).includes(wanted) ||
        plain((CAPTIONS[b.meta.id] ?? []).join('')).includes(wanted)),
  );

  return (
    <>
      <div className="cab-bar">
        <h2 id="home-shelves-title" className="jd-display">
          {title}
        </h2>
        <div className="cab-switch" role="group" aria-label="How to list the games">
          <button
            type="button"
            aria-pressed={view === 'shelves'}
            onClick={() => setView('shelves')}
          >
            Shelves
          </button>
          <button type="button" aria-pressed={view === 'index'} onClick={() => setView('index')}>
            Index
          </button>
        </div>
        {/* a lobby already knows how many are playing */}
        {!group && (
          <select
            className="cab-seats"
            aria-label="Find games by group size"
            value={players ?? ''}
            onChange={(e) => setPlayers(Number(e.target.value) || null)}
          >
            <option value="">Any group size</option>
            {Array.from({ length: MAX_PLAYERS }, (_, i) => (
              <option key={i} value={i + 1}>
                {i ? `${i + 1} players` : '1 player'}
              </option>
            ))}
          </select>
        )}
        <button type="button" className="cab-surprise" onClick={() => setDrawing(true)}>
          <Die />
          <span>Surprise me</span>
        </button>
        {aside}
      </div>

      {view === 'shelves' ? (
        <div className="cab-shelves">
          {shelves.map((s, i) => (
            <Rack
              key={s.id}
              shelf={s}
              boxes={s.boxes}
              visitor={i === 1}
              late={i % 2 === 1}
              pick={pick}
            />
          ))}
        </div>
      ) : (
        <div className="cab-index">
          <div className="cab-find">
            <input
              className="jd-input"
              type="search"
              aria-label="Find a game by name"
              placeholder="Find a game"
              value={find}
              onChange={(e) => setFind(e.target.value)}
            />
            <span role="status">{countOf(listed.length)}</span>
          </div>
          {listed.length === 0 ? (
            <p className="cat-empty">
              Nothing by that name{players ? ` for ${players}` : ''}.{' '}
              <button type="button" className="jd-link" onClick={() => setFind('')}>
                Show every game
              </button>
            </p>
          ) : (
            <ul>
              {listed.map((b) => (
                <li key={b.meta.id}>
                  <Pickable box={b} pick={pick} className="cab-entry">
                    <span className="cab-entry__art">
                      {b.art.cover && <CoverArt cover={b.art.cover} sizes="64px" />}
                    </span>
                    <b>{b.meta.name}</b>
                    <span className="cab-entry__line">
                      {/* The index gives the name already, so “Plays like Scrabble” would echo it. */}
                      {INDEX_LINES[b.meta.id] ?? <Caption id={b.meta.id} />}
                    </span>
                    <small>{why(b, pick) ?? facts(b)}</small>
                  </Pickable>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <Surprise open={drawing} onClose={() => setDrawing(false)} pool={pool} pick={pick} />
    </>
  );
}

interface Pick {
  onChoose?: (id: string, cover: Element | null) => void;
  selected?: string | null;
  group?: number;
}

/** Why this table can't play a game, if it can't. */
const why = (b: BoxEntry, pick: Pick) => (pick.group ? unfitReason(b.meta, pick.group) : null);

/** A game you can take off the shelf: a link to its page, or in a lobby, a button that picks it. */
function Pickable({
  box: b,
  pick,
  className,
  children,
}: {
  box: BoxEntry;
  pick: Pick;
  className: string;
  children: ReactNode;
}) {
  const label = `${b.meta.name}, ${why(b, pick) ?? facts(b)}`;
  const { onChoose } = pick;
  const mark = {
    className,
    'aria-label': label,
    'data-unfit': why(b, pick) ? true : undefined,
    'data-selected': pick.selected === b.meta.id || undefined,
  };
  if (onChoose)
    return (
      <button
        type="button"
        {...mark}
        aria-pressed={pick.selected === b.meta.id}
        onClick={(e) => onChoose(b.meta.id, e.currentTarget.querySelector('.cab-box'))}
      >
        {children}
      </button>
    );
  return (
    <Link
      href={`/games/${b.meta.id}`}
      {...mark}
      draggable={false}
      target={pick.group ? '_blank' : undefined}
    >
      {children}
    </Link>
  );
}

const facts = (b: BoxEntry) => {
  const { minPlayers, maxPlayers, minutes } = b.meta;
  const size = range([minPlayers, maxPlayers]);
  return `${size} ${maxPlayers === 1 ? 'player' : 'players'} · ${range(minutes)} min`;
};

export function Caption({ id }: { id: string }) {
  const [lead, strong] = CAPTIONS[id] ?? ['', ''];
  return (
    <>
      {lead && `${lead} `}
      <b>{strong}</b>
    </>
  );
}

/** Pixels a second, how long it rests at either end, and how long it leaves you alone. */
const DRIFT = 22;
const REST = 2200;
const LEAVE = 12000;

/**
 * A shelf drifts slowly along and back, so every game comes past. It holds still under a pointer
 * or the keyboard, and for a while after it's touched, turned or swiped. It also stops out of
 * sight, and never starts for anyone who asks for less motion.
 */
function useDrift(lane: RefObject<HTMLUListElement | null>, ids: string, late: boolean) {
  useEffect(() => {
    // A test's click waits for its target to stop moving, and has no pointer to hold a shelf with.
    if (navigator.webdriver) return;
    const el = lane.current!;
    const rack = el.closest('.cab-rack')!;
    const still = matchMedia('(prefers-reduced-motion: reduce)');
    let way: 1 | -1 = 1;
    let at = el.scrollLeft;
    let last = 0;
    let wait = performance.now() + (late ? 2 * REST : REST);
    let frame = 0;
    let hover = false;

    const stop = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      delete el.dataset.drift;
    };
    const step = (now: number) => {
      frame = requestAnimationFrame(step);
      const dt = Math.min(now - last, 50);
      last = now;
      const rest = el.scrollWidth - el.clientWidth;
      const held = hover || !!rack.querySelector(':focus-visible');
      if (held || now < wait || rest < 8 || still.matches) {
        // Snapping comes back once it stops for someone, so a swipe still lands on whole covers.
        if (held || still.matches) delete el.dataset.drift;
        at = el.scrollLeft;
        return;
      }
      el.dataset.drift = '';
      at += (way * DRIFT * dt) / 1000;
      if (at <= 0 || at >= rest) {
        at = Math.max(0, Math.min(rest, at));
        way = at <= 0 ? 1 : -1;
        wait = now + REST;
      }
      el.scrollLeft = at;
    };
    const leave = () => {
      wait = performance.now() + LEAVE;
      delete el.dataset.drift;
    };
    const enter = (e: Event) => {
      if ((e as PointerEvent).pointerType === 'mouse') hover = true;
    };
    const exit = () => {
      hover = false;
      wait = Math.max(wait, performance.now() + 900);
    };
    const seen = new IntersectionObserver(([entry]) => {
      stop();
      if (!entry!.isIntersecting) return;
      last = performance.now();
      frame = requestAnimationFrame(step);
    });
    seen.observe(el);
    const touched = ['pointerdown', 'touchmove', 'wheel', 'keydown'];
    for (const type of touched) rack.addEventListener(type, leave, { passive: true });
    rack.addEventListener('pointerenter', enter);
    rack.addEventListener('pointerleave', exit);
    return () => {
      stop();
      seen.disconnect();
      for (const type of touched) rack.removeEventListener(type, leave);
      rack.removeEventListener('pointerenter', enter);
      rack.removeEventListener('pointerleave', exit);
    };
  }, [lane, ids, late]);
}

/** One shelf: its heading, then covers that swipe or turn with the arrows. */
function Rack({
  shelf,
  boxes,
  visitor,
  late,
  pick,
}: {
  shelf: Shelf;
  boxes: BoxEntry[];
  visitor: boolean;
  /** Every other shelf sets off a little later, so they don't move as one block. */
  late: boolean;
  pick: Pick;
}) {
  const lane = useRef<HTMLUListElement>(null);
  const [ends, setEnds] = useState({ back: false, on: false });
  const ids = boxes.map((b) => b.meta.id).join();

  // Whether there's more to either side, for the arrows and the fade at the edge.
  useEffect(() => {
    const el = lane.current!;
    const check = () => {
      const rest = el.scrollWidth - el.clientWidth;
      const next = { back: el.scrollLeft > 4, on: el.scrollLeft < rest - 4 };
      setEnds((was) => (was.back === next.back && was.on === next.on ? was : next));
    };
    const size = new ResizeObserver(check);
    size.observe(el);
    el.addEventListener('scroll', check, { passive: true });
    return () => {
      size.disconnect();
      el.removeEventListener('scroll', check);
    };
  }, [ids]);

  useDrift(lane, ids, late);

  function turn(by: 1 | -1) {
    const el = lane.current!;
    const items = el.querySelectorAll('li');
    const step = items.length > 1 ? items[1]!.offsetLeft - items[0]!.offsetLeft : el.clientWidth;
    // A full screenful, but always whole covers.
    const count = Math.max(1, Math.floor((el.clientWidth + 4) / step));
    el.scrollBy({ left: by * step * count, behavior: reduceMotion() ? 'auto' : 'smooth' });
  }

  return (
    <section className="cab-rack" aria-labelledby={`shelf-${shelf.id}`}>
      <header>
        <Crest id={shelf.id} />
        <h3 id={`shelf-${shelf.id}`}>{shelf.title}</h3>
        <span className="cab-rule">{visitor && <Visitor />}</span>
        {(ends.back || ends.on) && (
          <div className="cab-pair">
            <button
              type="button"
              aria-label={`Back along ${shelf.title}`}
              disabled={!ends.back}
              onClick={() => turn(-1)}
            >
              <Arrow />
            </button>
            <button
              type="button"
              aria-label={`More of ${shelf.title}`}
              disabled={!ends.on}
              onClick={() => turn(1)}
            >
              <Arrow />
            </button>
          </div>
        )}
      </header>
      <div className="cab-view" data-back={ends.back} data-on={ends.on}>
        <ul className="cab-lane" role="list" ref={lane}>
          {boxes.map((b) => (
            <li key={b.meta.id}>
              <Pickable box={b} pick={pick} className="cab-game">
                <Framed box={b} />
                <span className="cab-legend">
                  <span>
                    <Caption id={b.meta.id} />
                  </span>
                  <small>{why(b, pick) ?? facts(b)}</small>
                </span>
              </Pickable>
            </li>
          ))}
        </ul>
        <div className="cab-ledge" aria-hidden="true" />
      </div>
    </section>
  );
}

/** A cover in its linework frame. */
export function Framed({ box: b, eager }: { box: BoxEntry; eager?: boolean }) {
  return (
    <span className="cab-box">
      <svg viewBox="0 0 244 244" aria-hidden="true">
        {[0, 90, 180, 270].map((turn) => (
          <g key={turn} transform={`rotate(${turn} 122 122)`}>
            <path d="M2 122V20H8V8H20V2H122M6 63V24H12V12H24V6H63" />
            <path className="cab-stud" d="M3 0L6 3 3 6 0 3Z" />
          </g>
        ))}
      </svg>
      {b.art.cover && (
        <CoverArt
          cover={b.art.cover}
          eager={eager}
          sizes="(max-width: 740px) 44vw, (max-width: 1100px) 24vw, 260px"
        />
      )}
    </span>
  );
}

/** Draws a game that fits the group, flicking past a few on the way. */
function Surprise({
  open,
  onClose,
  pool,
  pick,
}: {
  open: boolean;
  onClose: () => void;
  pool: BoxEntry[];
  pick: Pick;
}) {
  return (
    <Sheet open={open} onClose={onClose} title="How about this one?" className="cab-draw">
      <Draw pool={pool} pick={pick} onClose={onClose} />
    </Sheet>
  );
}

function Draw({ pool, pick, onClose }: { pool: BoxEntry[]; pick: Pick; onClose: () => void }) {
  const draw = (not?: BoxEntry) => {
    const others = pool.length > 1 ? pool.filter((b) => b !== not) : pool;
    return others[Math.floor(Math.random() * others.length)];
  };
  const [drawn, setDrawn] = useState(() => draw());
  const [left, setLeft] = useState(() => (reduceMotion() ? 0 : 7));
  useEffect(() => {
    if (!left) return;
    // Each flick is a little slower than the last, so the draw settles.
    const t = setTimeout(
      () => {
        setDrawn((was) => draw(was));
        setLeft(left - 1);
      },
      70 + (7 - left) * 28,
    );
    return () => clearTimeout(t);
  });
  if (!drawn) return <p>No game fits that many players.</p>;
  return (
    <>
      <div className="cab-draw__box" data-settled={!left} key={drawn.meta.id}>
        <Framed box={drawn} eager />
      </div>
      <div className="cab-draw__text" aria-live="polite" aria-busy={left > 0}>
        <b className="jd-display">{drawn.meta.name}</b>
        <p>{drawn.meta.tagline}</p>
        <small>{facts(drawn)}</small>
      </div>
      <div className="cab-draw__go">
        {pick.onChoose ? (
          <Plaque
            go
            disabled={left > 0}
            onClick={() => {
              onClose();
              pick.onChoose!(drawn.meta.id, null);
            }}
          >
            Play this one
          </Plaque>
        ) : (
          <Link href={`/games/${drawn.meta.id}`} className="jd-plaque jd-plaque--go">
            See the game
          </Link>
        )}
        <Plaque onClick={() => setLeft(reduceMotion() ? 1 : 7)} disabled={left > 0}>
          Draw again
        </Plaque>
      </div>
    </>
  );
}

function Arrow() {
  return (
    <svg viewBox="0 0 36 22" aria-hidden="true">
      <path
        fill="currentColor"
        d="M2 11 5 8.8 8 9.8 24 9.8 20 3.6 34 11 20 18.4 24 12.2 8 12.2 5 13.2Z"
      />
    </svg>
  );
}

function Die() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <rect x="2" y="2" width="20" height="20" rx="3" fill="none" stroke="currentColor" />
      {[7, 17].flatMap((x) => [7, 17].map((y) => <circle key={`${x}${y}`} cx={x} cy={y} r="2" />))}
      <circle cx="12" cy="12" r="2" />
    </svg>
  );
}

/** Each shelf's engraved emblem. */
const CRESTS: Record<Shelf['id'], ReactNode> = {
  two: (
    <path d="M4 37h35M2 40h39M6 33h14l-2-3q-4-5-3-9l2-2-2-2a6 6 0 1 0-6 0l-2 2 2 2q1 4-3 9l-2 3ZM9 21h6M8 18h8M6 30h12M24 33h15v-3q-4-2-4-9l4-4V8h-4v5h-2V8h-4v5h-2V8h-4v9l4 4q0 7-3 9ZM27 21h8M24 17h14M24 30h15M11 24l-1 4M30 23l-1 5" />
  ),
  party: (
    <>
      <g transform="rotate(-14 16 23)">
        <path className="cab-solid" d="M2 8Q12 13 24 8v13Q22 33 13 35Q3 32 2 20Z" />
        <path d="M6 17l5 2q-4 3-5-2Zm14 0-5 2q4 3 5-2ZM8 29q4-7 9-1" />
      </g>
      <g transform="rotate(19 28 24)">
        <path className="cab-solid" d="M17 12Q29 17 41 12v11Q41 36 29 39Q17 35 17 23Z" />
        <path d="M21 22q3-4 6 0q-3 2-6 0ZM32 22q3-4 6 0q-3 2-6 0ZM23 28q6 3 12 0Q29 38 23 28Z" />
      </g>
    </>
  ),
  cards: (
    <>
      <g transform="rotate(-13 16 24)">
        <path className="cab-solid" d="M5 9h19v28H5Z" />
        <path d="M8 12h13v22H8ZM8 23h13M14.5 12v22M8 12l13 22M21 12 8 34" />
      </g>
      <g transform="rotate(11 29 24)">
        <path className="cab-solid" d="M19 8h20v30H19Z" />
        <path d="M29 15q-8 7-8 11a4 4 0 0 0 7 2l-2 5h6l-2-5a4 4 0 0 0 7-2q0-4-8-11ZM22 11v3M36 32v3" />
      </g>
    </>
  ),
  casino: (
    <>
      <path className="cab-solid" d="M4 27h22v11H4Z" />
      <path d="M4 32.500h22M9 27v5.500M15 27v5.500M21 27v5.500M9 32.500V38M15 32.500V38M21 32.500V38" />
      <g transform="rotate(12 27 16)">
        <path className="cab-solid" d="M18 6h19v19H18Z" />
        <path
          d="M23 11h.1M32 11h.1M27.500 15.500h.1M23 20h.1M32 20h.1"
          strokeWidth="4"
          strokeLinecap="round"
        />
      </g>
    </>
  ),
  bluff: (
    <>
      <path
        className="cab-solid"
        d="M3 14Q12 10 22 15Q32 10 41 14Q42 29 31 31Q25 31 22 25Q19 31 13 31Q2 29 3 14Z"
      />
      <path d="M9 20q5-4 9 1q-5 3-9-1ZM35 20q-5-4-9 1q5 3 9-1ZM3 15l-1 14M41 15l1 14M16 12q2-6 6-8q4 2 6 8M22 4v7" />
    </>
  ),
  words: (
    <>
      <path className="cab-solid" d="M5 14h23v25H5Z" />
      <path d="M8 17h17v19H8ZM12 33l4.500-12L21 33M13.500 29h6" />
      <path className="cab-solid" d="M41 3Q29 5 25 19l-3 9 2 1 3-7Q39 19 41 3Z" />
      <path d="M38 7Q30 13 26 22M33 9v5M37 13l-6 2" />
    </>
  ),
  action: (
    <>
      <circle className="cab-solid" cx="19" cy="25" r="16" />
      <circle cx="19" cy="25" r="10.500" />
      <circle cx="19" cy="25" r="4.500" />
      <path d="M19 25 38 6M33 5v6h6M36 3v5h5" />
    </>
  ),
  solo: (
    <>
      <path className="cab-solid" d="M14 34q0-9 5-14a7 7 0 1 1 6 0q5 5 5 14Z" />
      <path d="M10 34h24v5H10ZM15 20h14M16 30h12M5 8v6M2 11h6M38 20v6M35 23h6" />
    </>
  ),
  boards: (
    <>
      <path d="M22 3 39 12.5V31.5L22 41 5 31.5V12.5ZM22 7.5 35 14.800V29.200L22 36.5 9 29.200V14.800Z" />
      <path d="M16 30V20l6-5 6 5v10ZM20 30v-5h4v5M14 21.5l8-6.800 8 6.800M12 30h20" />
    </>
  ),
  quick: (
    <>
      <path d="M11 4h22M11 40h22M13 4v5q0 6 7 13-7 7-7 13v5M31 4v5q0 6-7 13 7 7 7 13v5M9 7h26M9 37h26" />
      <path d="M16.5 13h11M19 17h6M22 21v9M17 35q1-5 5-5t5 5ZM22 24v.1" />
    </>
  ),
};

function Crest({ id }: { id: Shelf['id'] }) {
  return (
    <svg className="cab-crest" viewBox="0 0 44 44" aria-hidden="true">
      {CRESTS[id]}
    </svg>
  );
}

/** A jackdaw that wanders along one shelf's rule, stops, and looks things over. */
function Visitor() {
  return (
    <span className="cab-visitor" aria-hidden="true">
      <svg viewBox="0 0 112 72" fill="#17191e" strokeLinecap="round" strokeLinejoin="round">
        <g fill="none" stroke="var(--leg)" strokeWidth="3.1">
          <path className="cab-step cab-rear" d="M68 45l-1 8 10 15 8 1m-8-1-6 2m6-2 5 2" />
          <path className="cab-step cab-front" d="M54 46l-6 9 3 13 9 1m-9-1-6 2m6-2 5 2" />
        </g>
        <g stroke="var(--rim)" strokeWidth="1.6">
          <path d="M43 34L3 55l5 1-4 3 11-1 30-9" />
          <path d="M24 46Q31 36 46 26Q55 20 68 17L86 22C86 36 77 47 68 50L65 54 59 50 50 53 49 50Q39 50 24 46Z" />
        </g>
        <path fill="#637181" d="M7 55l29-13L16 54l20-8-22 10Z" />
        <path fill="#363c47" d="M45 45q15 11 29-5-13 7-29 5" />
        <g className="cab-nod">
          <path
            stroke="var(--rim)"
            strokeWidth="1.6"
            d="M61 21C67 15 68 5 80 5Q91 4 96 14Q104 15 110 20L96 20L89 24 86 30 84 28 82 33"
          />
          <path d="M62 22L74 12 90 19 83 33 66 35Z" />
          <path
            fill="#b4b7b3"
            d="M59 21Q66 17 70 10L77 7 73 11 79 9Q70 18 80 26L75 24 78 30 69 26 73 31 58 23Z"
          />
          <path fill="#656e7a" d="M61 22l9-7-4 6 8-8-5 10 5-4-1 6Z" />
          <path fill="#51565a" d="M94 14L108 19 94 17Z" />
          <path stroke="#9ba6b1" strokeWidth="1.1" d="M94 18l13 1M80 8q7-2 12 4" />
          <circle cx="87" cy="15" r="3.35" fill="#d6e9f0" />
          <circle cx="87.4" cy="15" r="1.6" />
        </g>
        <path
          stroke="#11151a"
          strokeWidth="2"
          fill="#2b3441"
          d="M15 49C28 40 51 18 64 24Q75 30 64 38Q53 45 15 49Z"
        />
        <path fill="#72839a" d="M19 47L51 29Q61 21 67 28L59 27 63 29 51 30 57 31Z" />
        <path fill="#11151a" d="M59 31L22 47Q63 42 70 32L58 36 64 31Z" />
        <path fill="none" stroke="#8695a7" strokeWidth="1.6" d="M30 44l20-9m-11 7 17-7m-7 5 11-4" />
        <path stroke="#d2d2c8" strokeWidth="1.15" fill="none" d="M67 43l7-5m-3 5 5-4" />
      </svg>
    </span>
  );
}
