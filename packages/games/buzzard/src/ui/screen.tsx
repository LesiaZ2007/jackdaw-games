'use client';

import {
  PlayerReaction,
  Tally,
  Token,
  useCountdown,
  useMoment,
  VerdictMoment,
  type GameUi,
  type ScreenPlayer,
} from '@jackdaw/ui';
import type { Reaction } from '@jackdaw/engine';
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { ANSWER_MAX, FINAL_BEAT_MS, FINAL_FLOOR, STEP, cellKey, stakeLimit } from '../constants';
import type { BuzzardAction, BuzzardPlayerView, BuzzardTableView, Try } from '../rules';
import { pts, secs, signed, statusLine } from './words';
import './buzzard.css';

/**
 * Buzzard's screens: a collector's drawer of birds' eggs, from Henry Seebohm's plates of 1896. The
 * drawer is the board; the egg someone picks is lifted out beside its clue, and on a phone that
 * egg is the buzzer. The phone, the laptop and the TV share every piece here.
 */

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');
const vars = (v: Record<string, string | number>) => v as CSSProperties;
type Send = (a: BuzzardAction) => Promise<boolean>;
type Name = (id: string) => string;
/** Longer clues are set smaller, so each one fills its card. */
const setIn = (q: string) => vars({ '--set': q.length < 45 ? 1.25 : q.length < 62 ? 1.05 : 0.88 });

/** An egg off the plates: a bigger value has a bigger kind of egg. */
function Egg({ c, value, board }: { c: number; value: number; board: number }) {
  const r = value / (STEP * (board + 1)) - 1;
  return (
    <span
      className="bzd-egg"
      aria-hidden="true"
      style={vars({ '--ex': (c + board * 2) % 5, '--ey': r })}
    />
  );
}

/** True once `at` has come, by the server's clock. */
function useReached(at: number | null, now: () => number): boolean {
  const [hit, setHit] = useState<number | null>(null);
  useEffect(() => {
    if (at === null) return;
    const id = setTimeout(() => setHit(at), Math.max(0, at - now()));
    return () => clearTimeout(id);
  }, [at, now]);
  return at !== null && hit === at;
}

const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Carries eggs between the drawer, the clue and the shelf of scores. Where every egg lay is noted
 * while the drawer is open, so the one that's picked can fly from its hollow.
 */
function useFlights(t: BuzzardTableView) {
  const root = useRef<HTMLDivElement>(null);
  const laid = useRef(new Map<string, DOMRect>());
  const big = useRef<{ rect: DOMRect; egg: HTMLElement } | null>(null);
  const before = useRef(t.phase);
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const was = before.current;
    before.current = t.phase;
    const stage = el.querySelector<HTMLElement>('[data-stage-egg] .bzd-egg');
    if (stage && was === 'pick' && t.cur && !still()) {
      const from = laid.current.get(cellKey(t.cur.c, t.cur.r));
      const to = stage.getBoundingClientRect();
      if (from && to.width) {
        const dx = from.x + from.width / 2 - to.x - to.width / 2;
        const dy = from.y + from.height / 2 - to.y - to.height / 2;
        const k = from.width / to.width;
        stage.animate(
          [
            { transform: `translate(${dx}px, ${dy}px) scale(${k})` },
            {
              transform: `translate(${dx * 0.45}px, ${dy * 0.45 - 40}px) scale(${(1 + k) / 2}) rotate(-9deg)`,
              offset: 0.5,
            },
            { transform: 'none' },
          ],
          { duration: 620, easing: 'cubic-bezier(0.3, 0.7, 0.3, 1)' },
        );
      }
    }
    // The egg goes to whoever answered.
    const winner = t.phase !== 'reveal' && was === 'reveal' ? lastWinner(t) : null;
    const plate = winner && el.querySelector<HTMLElement>(`[data-seat="${CSS.escape(winner)}"]`);
    if (plate && big.current && !still()) {
      const { rect, egg } = big.current;
      const to = plate.getBoundingClientRect();
      const ghost = egg.cloneNode() as HTMLElement;
      ghost.classList.add('bzd-ghost');
      Object.assign(ghost.style, {
        left: `${rect.x}px`,
        top: `${rect.y}px`,
        width: `${rect.width}px`,
        height: `${rect.height}px`,
      });
      el.append(ghost);
      const dx = to.x + to.width / 2 - rect.x - rect.width / 2;
      const dy = to.y + to.height / 2 - rect.y - rect.height / 2;
      const run = ghost.animate(
        [
          { transform: 'none', opacity: 1 },
          { transform: `translate(${dx}px, ${dy}px) scale(0.2) rotate(20deg)`, opacity: 1 },
        ],
        { duration: 560, easing: 'cubic-bezier(0.5, 0, 0.3, 1)' },
      );
      run.onfinish = run.oncancel = () => ghost.remove();
    }
    if (stage) big.current = { rect: stage.getBoundingClientRect(), egg: stage };
    if (t.phase === 'pick')
      for (const cell of el.querySelectorAll<HTMLElement>('[data-cell]')) {
        const egg = cell.querySelector('.bzd-egg');
        if (egg) laid.current.set(cell.dataset.cell!, egg.getBoundingClientRect());
      }
  });
  return root;
}
/** Who took the egg just played: the last one right chooses next. */
const lastWinner = (t: BuzzardTableView) =>
  Object.values(t.taken).includes(t.picker) ? t.picker : null;

function Drawer({ t, onPick }: { t: BuzzardTableView; onPick?: (c: number, r: number) => void }) {
  const fresh = Object.keys(t.taken).length === 0;
  return (
    <div
      className={cx('bzd-drawer', fresh && 'bzd-drawer--fresh', onPick && 'bzd-drawer--mine')}
      style={vars({ '--rows': t.values.length })}
      key={t.board}
    >
      {t.values.map((v, r) => (
        <span key={v} className="bzd-value" style={vars({ '--r': r })}>
          {pts(v)}
        </span>
      ))}
      {t.cats.map((cat, c) => (
        <h3 key={cat} className="bzd-cat" style={vars({ '--c': c })}>
          <span>{cat}</span>
        </h3>
      ))}
      {t.cats.flatMap((cat, c) =>
        t.values.map((v, r) => {
          const key = cellKey(c, r);
          const gone = key in t.taken;
          return (
            <button
              key={key}
              type="button"
              data-cell={key}
              className={cx('bzd-cell', gone && 'bzd-cell--gone')}
              style={vars({
                '--c': c,
                '--r': r,
                '--size': 0.7 + 0.3 * (r / (t.values.length - 1)),
              })}
              disabled={gone || !onPick}
              aria-label={gone ? `${cat}, ${pts(v)}: gone` : `${cat} for ${pts(v)}`}
              onClick={() => onPick?.(c, r)}
            >
              <span className="bzd-hollow" />
              {!gone && <Egg c={c} value={v} board={t.board} />}
            </button>
          );
        }),
      )}
    </div>
  );
}

function Shelf({
  t,
  byId,
  me,
  name,
  reactions,
  size,
}: {
  t: BuzzardTableView;
  byId: Map<string, ScreenPlayer>;
  me: string | null;
  name: Name;
  reactions?: Reaction[];
  size: number;
}) {
  const live = t.phase === 'answer' ? t.cur!.answering : null;
  const picking = t.phase === 'pick' || t.phase === 'stake' ? t.picker : null;
  const out = (id: string) =>
    (t.phase === 'clue' || t.phase === 'answer') &&
    (t.cur!.passed.includes(id) || t.cur!.tries.some((x) => x.id === id));
  const n = t.players.length;
  return (
    <ul
      className={cx('bzd-shelf', n > 6 && 'bzd-shelf--many')}
      style={vars({ '--n': n, '--half': n > 4 ? Math.ceil(n / 2) : n })}
      aria-label="Scores"
    >
      {t.players.map((id) => (
        <li
          key={id}
          data-seat={id}
          className={cx(
            'bzd-seat',
            id === me && 'bzd-seat--me',
            (id === live || id === picking) && 'bzd-seat--on',
            t.phase === 'clue' && t.cur!.buzzed.includes(id) && 'bzd-seat--on',
            out(id) && 'bzd-seat--out',
            t.last?.done.includes(id) && t.phase !== 'lastReveal' && 'bzd-seat--done',
          )}
        >
          {byId.get(id) && <Token avatar={byId.get(id)!.avatar} size={size} />}
          <span className="bzd-seat__name">
            {n > 6 && t.bots.includes(id) ? name(id).replace(/^Bot /, '') : name(id)}
          </span>
          <span className={cx('bzd-seat__pts', t.scores[id]! < 0 && 'bzd-seat__pts--low')}>
            {t.scores[id]! < 0 ? pts(t.scores[id]!) : <Tally value={t.scores[id]!} />}
          </span>
          <PlayerReaction reactions={reactions} playerId={id} />
        </li>
      ))}
    </ul>
  );
}

/** Points to stake: a slider in steps of 100, with three quick choices. */
function Stake({
  score,
  floor,
  least,
  onStake,
  busy,
}: {
  score: number;
  floor: number;
  least: number;
  onStake: (n: number) => void;
  busy: boolean;
}) {
  const most = Math.floor(stakeLimit(score, floor) / STEP) * STEP;
  const half = Math.max(least, Math.round(most / 2 / STEP) * STEP);
  const [amount, setAmount] = useState(half);
  return (
    <form
      className="bzd-stake"
      onSubmit={(e) => {
        e.preventDefault();
        onStake(amount);
      }}
    >
      <output className="bzd-stake__n">{pts(amount)}</output>
      <input
        type="range"
        min={least}
        max={most}
        step={STEP}
        value={amount}
        aria-label="Points to stake"
        onChange={(e) => setAmount(Number(e.target.value))}
      />
      <div className="bzd-row">
        {[
          [least ? 'Least' : 'Nothing', least],
          ['Half', half],
          ['Everything', most],
        ].map(([label, v]) => (
          <button
            key={label}
            type="button"
            className={cx('bzd-btn', amount === v && 'bzd-btn--on')}
            onClick={() => setAmount(v as number)}
          >
            {label === 'Everything' && most > score ? 'Most' : label}
          </button>
        ))}
      </div>
      <button type="submit" className="bzd-btn bzd-btn--go" disabled={busy}>
        Stake {pts(amount)}
      </button>
    </form>
  );
}

/** Somewhere to type. What's written goes in by itself when the clock runs out. */
function Answer({
  by,
  now,
  onAnswer,
  busy,
}: {
  by: number | null;
  now: () => number;
  onAnswer: (text: string) => void;
  busy: boolean;
}) {
  const [text, setText] = useState('');
  const up = useReached(by, now);
  const sent = useRef(false);
  const send = (s: string) => {
    if (sent.current || !s.trim()) return;
    sent.current = true;
    onAnswer(s.trim());
  };
  useEffect(() => {
    if (up) send(text);
    // Only when the time is up: `text` is whatever stood there then.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [up]);
  return (
    <form
      className="bzd-answer"
      onSubmit={(e) => {
        e.preventDefault();
        send(text);
      }}
    >
      <input
        className="bzd-input"
        value={text}
        maxLength={ANSWER_MAX}
        autoFocus
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="send"
        placeholder="Your answer"
        aria-label="Your answer"
        onChange={(e) => setText(e.target.value)}
      />
      <button type="submit" className="bzd-btn bzd-btn--go" disabled={busy || !text.trim()}>
        Answer
      </button>
    </form>
  );
}

/** What people said, right or wrong. The table can count a refused answer. */
function Tries({
  tries,
  byId,
  name,
  size,
  canCount,
  onCount,
}: {
  tries: Try[];
  byId: Map<string, ScreenPlayer>;
  name: Name;
  size: number;
  canCount?: (id: string) => boolean;
  onCount?: (id: string) => void;
}) {
  if (!tries.length) return null;
  return (
    <ul className={cx('bzd-tries', tries.length > 4 && 'bzd-tries--many')}>
      {tries.map((x) => (
        <li key={x.id} className={cx('bzd-try', x.right ? 'bzd-try--right' : 'bzd-try--wrong')}>
          {byId.get(x.id) && <Token avatar={byId.get(x.id)!.avatar} size={size} />}
          <span className="bzd-try__what">
            <b>{name(x.id)}</b>
            <span>{x.text || 'Ran out of time'}</span>
          </span>
          {!x.right && x.text && onCount && canCount?.(x.id) ? (
            <button type="button" className="bzd-btn" onClick={() => onCount(x.id)}>
              Count it
            </button>
          ) : null}
          <span className="bzd-try__pts">{x.delta || x.right ? signed(x.delta) : 'No'}</span>
        </li>
      ))}
    </ul>
  );
}

function Screen({
  t,
  v,
  players,
  reactions,
  now,
  send: post,
}: {
  t: BuzzardTableView;
  v?: BuzzardPlayerView;
  players: ScreenPlayer[];
  reactions?: Reaction[];
  now: () => number;
  send?: (a: BuzzardAction) => Promise<unknown>;
}) {
  const tv = !v;
  const me = v?.me ?? null;
  const byId = new Map(players.map((p) => [p.id, p]));
  const name: Name = (id) => (id === me ? 'You' : (byId.get(id)?.name ?? 'Someone'));
  const [busy, setBusy] = useState(false);
  const send: Send = async (a) => {
    setBusy(true);
    try {
      return (await post?.(a)) !== false;
    } finally {
      setBusy(false);
    }
  };
  const root = useFlights(t);
  const cur = t.cur;
  const open = useReached(t.phase === 'clue' ? cur!.openAt : null, now);
  const by = t.phase === 'clue' ? (open ? cur!.closeAt : null) : t.actBy;
  const left = useCountdown(t.phase === 'over' ? null : by, now);

  // Your own result, the moment your answer is judged.
  const tries = cur?.tries ?? [];
  const [fresh, dismiss] = useMoment(`${t.n}:${tries.length}`);
  const lastTry = tries.at(-1);
  const moment =
    fresh !== null && lastTry && (tv ? lastTry.right : lastTry.id === me) ? lastTry : null;

  // Tapped on this phone, before the server has heard.
  const clueKey = cur ? `${t.n}:${cur.openAt}` : '';
  const [tapped, setTapped] = useState('');
  const mineOut = !!me && (cur?.passed.includes(me) || tries.some((x) => x.id === me));
  const buzzed = !!me && (cur?.buzzed.includes(me) || tapped === clueKey);
  const betting =
    (t.phase === 'stake' && t.picker === me) || (t.phase === 'lastStake' && v?.myStake === null);
  const writing =
    (t.phase === 'answer' && cur!.answering === me) ||
    (t.phase === 'lastClue' && v?.myText === null);
  const canBuzz = !tv && t.phase === 'clue' && open && !mineOut && !buzzed;
  const buzz = () => {
    if (!canBuzz) return;
    setTapped(clueKey);
    const ms = Math.max(0, Math.round(now() - cur!.openAt));
    void send({ type: 'buzz', n: t.n, ms }).then((ok) => !ok && setTapped(''));
  };
  useEffect(() => {
    if (!canBuzz) return;
    const on = (e: KeyboardEvent) => {
      if (e.repeat || (e.key !== ' ' && e.key !== 'Enter')) return;
      if ((e.target as HTMLElement).closest('input, textarea, button, a, [role="dialog"]')) return;
      e.preventDefault();
      buzz();
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  });

  const people = t.players.filter((id) => !t.bots.includes(id));
  const canCount = (id: string) => id !== me || !people.some((p) => p !== id);
  const token = tv ? 56 : 30;
  const status = statusLine(t, name, open);
  const shown = t.shown;
  const last = t.last;
  // Nobody had it: the egg breaks. Until then, whoever is answering sits on it.
  const lost = !!shown && !shown.tries.some((x) => x.right);
  const who = t.phase === 'answer' ? byId.get(cur!.answering!) : undefined;
  // The last answers turn over one by one, lowest score first.
  const order =
    t.phase === 'lastReveal' && shown
      ? [...shown.tries].sort((a, b) => t.scores[a.id]! - a.delta - (t.scores[b.id]! - b.delta))
      : [];
  const [startedAt] = useState(() => new Map<number, number>());
  if (t.phase === 'lastReveal' && !startedAt.has(t.since)) startedAt.set(t.since, now() - t.since);
  const gone = startedAt.get(t.since) ?? 0;

  const next =
    v && (t.phase === 'reveal' || t.phase === 'lastReveal') ? (
      <button
        type="button"
        className="bzd-btn bzd-btn--go"
        disabled={busy || t.ready.includes(v.me)}
        onClick={() => void send({ type: 'ready', n: t.n })}
      >
        {t.ready.includes(v.me)
          ? 'Waiting for the others'
          : t.phase === 'lastReveal'
            ? 'See the results'
            : 'Next'}
      </button>
    ) : null;

  return (
    <div ref={root} className={cx('bzd', tv && 'bzd--tv')}>
      <div className="bzd-in">
        <header className="bzd-head">
          {!tv && <h2 className="bzd-title">Buzzard</h2>}
          <p className="bzd-status" aria-live="polite" key={status}>
            {status}
          </p>
          <span className="bzd-count">
            {t.n < t.total ? `${t.n} of ${t.total}` : 'Last clue'}
            {left !== null && (
              <b className={cx('bzd-clock', left <= 5 && 'bzd-clock--low')}>{left}</b>
            )}
          </span>
        </header>

        <main
          className={cx(
            'bzd-stage',
            `bzd-stage--${t.phase}`,
            v && writing && 'bzd-stage--write',
            v && betting && 'bzd-stage--bet',
          )}
        >
          {t.phase === 'pick' && (
            <Drawer
              t={t}
              onPick={
                me === t.picker && !busy ? (c, r) => void send({ type: 'pick', c, r }) : undefined
              }
            />
          )}

          {cur && t.phase !== 'pick' && !last && (
            <>
              <section className="bzd-card" key={t.n}>
                <p className="bzd-card__cat">
                  <span>{cur.cat}</span>
                  <b>{cur.cuckoo ? 'Cuckoo’s egg' : pts(cur.value)}</b>
                </p>
                {cur.q ? (
                  <p className="bzd-q" style={setIn(cur.q)}>
                    {cur.q}
                  </p>
                ) : (
                  <p className="bzd-q">
                    {t.picker === me
                      ? 'Only you answer this one. How much do you stake?'
                      : `Only ${name(t.picker)} answers this one, for a stake.`}
                  </p>
                )}
                {shown && <p className="bzd-a">{shown.a}</p>}
              </section>

              <section className="bzd-side">
                {!(t.phase === 'answer' && cur.answering === me) &&
                  !(t.phase === 'stake' && me === t.picker) && (
                    <button
                      type="button"
                      data-stage-egg
                      className={cx(
                        'bzd-buzzer',
                        t.phase === 'clue' && (open ? 'bzd-buzzer--open' : 'bzd-buzzer--wait'),
                        t.phase === 'clue' && mineOut && 'bzd-buzzer--out',
                        buzzed && t.phase === 'clue' && 'bzd-buzzer--hit',
                        shown && 'bzd-buzzer--shown',
                        lost && 'bzd-buzzer--lost',
                      )}
                      style={vars({ '--read': `${Math.max(0, cur.openAt - cur.askedAt)}ms` })}
                      disabled={!canBuzz}
                      onPointerDown={buzz}
                      onClick={buzz}
                    >
                      <Egg c={cur.c} value={cur.value} board={t.board} />
                      {lost && <Egg c={cur.c} value={cur.value} board={t.board} />}
                      {who && (
                        <span className="bzd-buzzer__who">
                          <Token avatar={who.avatar} size={tv ? 128 : 64} />
                        </span>
                      )}
                      {!tv && t.phase === 'clue' && (
                        <span className="bzd-buzzer__label">
                          {buzzed ? 'Buzzed' : mineOut ? 'You’re out' : open ? 'Buzz' : 'Wait'}
                        </span>
                      )}
                    </button>
                  )}

                {t.phase === 'stake' && v && me === t.picker && (
                  <Stake
                    key={t.n}
                    score={t.scores[v.me]!}
                    floor={t.values.at(-1)!}
                    least={STEP}
                    busy={busy}
                    onStake={(amount) => void send({ type: 'stake', amount })}
                  />
                )}
                {t.phase === 'answer' && v && cur.answering === me && (
                  <Answer
                    key={`${t.n}:${tries.length}`}
                    by={t.actBy}
                    now={now}
                    busy={busy}
                    onAnswer={(text) => void send({ type: 'answer', n: t.n, text })}
                  />
                )}
                {t.phase === 'clue' && v && !mineOut && !buzzed && (
                  <button
                    type="button"
                    className="bzd-btn"
                    disabled={busy}
                    onClick={() => void send({ type: 'pass', n: t.n })}
                  >
                    Don’t know
                  </button>
                )}
                {(t.phase === 'clue' || shown) && (
                  <Tries
                    tries={shown?.tries ?? tries}
                    byId={byId}
                    name={name}
                    size={token}
                    canCount={canCount}
                    onCount={
                      v && shown ? (id) => void send({ type: 'count', n: t.n, id }) : undefined
                    }
                  />
                )}
                {next}
              </section>
            </>
          )}

          {last && t.phase !== 'over' && (
            <>
              <section
                className="bzd-card bzd-card--last"
                key={t.phase === 'lastStake' ? 's' : 'q'}
              >
                <p className="bzd-card__cat">
                  <span>{last.q ? last.cat : 'The category'}</span>
                  <b>Last clue</b>
                </p>
                {last.q ? (
                  <p className="bzd-q" style={setIn(last.q)}>
                    {last.q}
                  </p>
                ) : (
                  <>
                    <p className="bzd-q bzd-q--cat">{last.cat}</p>
                    <p className="bzd-card__say">Stake first, then everyone sees the clue.</p>
                  </>
                )}
                {shown && (
                  <p className="bzd-a bzd-a--late" style={vars({ '--d': `${-gone}ms` })}>
                    {shown.a}
                  </p>
                )}
              </section>
              <section className="bzd-side">
                {(t.phase !== 'lastReveal' || tv) && (
                  <span className={cx('bzd-auk', v && 'bzd-auk--small')} aria-hidden="true" />
                )}
                {t.phase === 'lastStake' &&
                  v &&
                  (v.myStake === null ? (
                    <Stake
                      score={t.scores[v.me]!}
                      floor={FINAL_FLOOR}
                      least={0}
                      busy={busy}
                      onStake={(amount) => void send({ type: 'stake', amount })}
                    />
                  ) : (
                    <p className="bzd-note">You staked {pts(v.myStake)}</p>
                  ))}
                {t.phase === 'lastClue' &&
                  v &&
                  (v.myText === null ? (
                    <>
                      <p className="bzd-note">Your stake: {pts(v.myStake ?? 0)}</p>
                      <Answer
                        by={t.actBy}
                        now={now}
                        busy={busy}
                        onAnswer={(text) => void send({ type: 'answer', n: t.n, text })}
                      />
                    </>
                  ) : (
                    <p className="bzd-note">You wrote “{v.myText}”</p>
                  ))}
                {t.phase === 'lastReveal' && (
                  <ul className={cx('bzd-finals', order.length > 5 && 'bzd-finals--many')}>
                    {order.map((x, i) => (
                      <li
                        key={x.id}
                        className={cx('bzd-try', x.right ? 'bzd-try--right' : 'bzd-try--wrong')}
                        style={vars({ '--d': `${i * FINAL_BEAT_MS + 700 - gone}ms` })}
                      >
                        {byId.get(x.id) && <Token avatar={byId.get(x.id)!.avatar} size={token} />}
                        <span className="bzd-try__what">
                          <b>{name(x.id)}</b>
                          <span>{x.text || 'Nothing written'}</span>
                        </span>
                        {!x.right && x.text && v && canCount(x.id) && (
                          <button
                            type="button"
                            className="bzd-btn"
                            onClick={() => void send({ type: 'count', n: t.n, id: x.id })}
                          >
                            Count it
                          </button>
                        )}
                        <span className="bzd-try__pts">
                          {signed(x.delta)}
                          <b>{pts(t.scores[x.id]!)}</b>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                {next}
              </section>
            </>
          )}
        </main>

        {t.phase !== 'lastReveal' && (
          <Shelf t={t} byId={byId} me={me} name={name} reactions={reactions} size={token} />
        )}
      </div>

      {moment && (
        <VerdictMoment
          key={fresh}
          size={tv ? 'tv' : undefined}
          outcome={moment.right ? 'win' : 'loss'}
          title={
            tv
              ? `${name(moment.id)} ${signed(moment.delta)}`
              : moment.delta
                ? signed(moment.delta)
                : 'Not that'
          }
          detail={
            moment.right
              ? `${shown?.a ?? moment.text}${moment.ms === undefined ? '' : `, buzzed in ${secs(moment.ms)}`}`
              : moment.text
                ? `Not “${moment.text}”`
                : 'Out of time'
          }
          avatar={byId.get(moment.id)?.avatar}
          onDone={dismiss}
          ms={1900}
        />
      )}
    </div>
  );
}

export const PlayerScreen: GameUi['PlayerScreen'] = ({
  view,
  tableView,
  players,
  sendAction,
  reactions,
  now,
}) => (
  <Screen
    t={tableView}
    v={view}
    players={players}
    reactions={reactions}
    now={now}
    send={sendAction}
  />
);
export const TvScreen: GameUi['TvScreen'] = ({ tableView, players, reactions, now }) => (
  <Screen t={tableView} players={players} reactions={reactions} now={now} />
);
