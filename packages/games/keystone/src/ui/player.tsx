'use client';

import { useEffect, useRef, useState } from 'react';
import { PlayerReaction, Token, type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import {
  hash,
  MIN_LENGTH,
  pointsFor,
  sum,
  usesAll,
  type KeystoneAction,
  type KeystonePlayerView,
} from '../rules';
import { Arch, Clock, inOrder, plural } from './parts';
import './keystone.css';

/** Words go in together, this long after the first of them. */
const HOLD_MS = 7000;
const LONGEST = 18;

type Said = { text: string; good: boolean; n: number };

const KEEP = 'jackdaw:keystone';
/** Words from before a reload that the server may not have. */
function kept(v: KeystonePlayerView): string[] {
  try {
    const k = JSON.parse(sessionStorage.getItem(KEEP) ?? 'null') as {
      salt: string;
      words: string[];
    } | null;
    return k?.salt === v.salt ? k.words.filter((w) => typeof w === 'string') : [];
  } catch {
    return [];
  }
}

/** What this phone has found: shown at once, and sent a few at a time. */
function useWords(
  v: KeystonePlayerView,
  now: () => number,
  send: (a: KeystoneAction) => Promise<boolean>,
) {
  const [held, setHeld] = useState(() => ({ salt: v.salt, words: kept(v) }));
  const waiting = (held.salt === v.salt ? held.words : []).filter((w) => !v.mine.includes(w));
  const latest = useRef({ v, waiting, send });
  const waiting0 = useRef(waiting.length > 0);
  useEffect(() => {
    latest.current = { v, waiting, send };
  });
  const busy = useRef(false);
  /** Asked to send while a lot was on its way: the rest goes right after it. */
  const again = useRef(false);
  const here = useRef(true);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const flush = async () => {
    clearTimeout(timer.current);
    timer.current = undefined;
    const { v: at, waiting: words, send: go } = latest.current;
    if (busy.current) again.current = true;
    if (busy.current || !words.length || at.phase === 'over') return;
    busy.current = true;
    again.current = false;
    const ok = await go({ type: 'words', words: words.slice(0, 80) });
    busy.current = false;
    // Whatever was found meanwhile, or didn't get there, goes with the next lot.
    if (here.current)
      timer.current ??= setTimeout(
        () => void run.current(),
        ok ? (again.current ? 50 : HOLD_MS) : 2000,
      );
  };
  const run = useRef(flush);
  useEffect(() => {
    run.current = flush;
  });
  // The last ones have to be in before the end.
  useEffect(() => {
    here.current = true;
    const t = setInterval(() => {
      const left = latest.current.v.until - now();
      if (left < 700 && left > -2900) void run.current();
    }, 600);
    // Before the phone goes dark, and again as soon as it's back.
    const hide = () => void run.current();
    document.addEventListener('visibilitychange', hide);
    // A reload picks them up again from here.
    if (waiting0.current) timer.current ??= setTimeout(() => void run.current(), 500);
    return () => {
      here.current = false;
      clearInterval(t);
      clearTimeout(timer.current);
      timer.current = undefined;
      document.removeEventListener('visibilitychange', hide);
    };
  }, [now]);
  const add = (word: string) => {
    const words = [...waiting, word];
    setHeld({ salt: v.salt, words });
    try {
      sessionStorage.setItem(KEEP, JSON.stringify({ salt: v.salt, words }));
    } catch {
      // Private windows can refuse; the words still go to the server.
    }
    timer.current ??= setTimeout(() => void run.current(), HOLD_MS);
  };
  return [[...v.mine, ...waiting], add] as const;
}

const mix = (letters: string) => {
  const rest = [...letters.slice(1)];
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [rest[i], rest[j]] = [rest[j]!, rest[i]!];
  }
  return letters[0]! + rest.join('');
};

export const PlayerScreen: GameUi['PlayerScreen'] = ({
  view,
  sendAction,
  now,
  reactions,
  ...props
}) => {
  const v = view as KeystonePlayerView;
  const players = props.players as ScreenPlayer[];
  const solo = v.players.length === 1;
  const key = v.letters[0]!;
  const [order, setOrder] = useState(v.letters);
  const letters =
    order[0] === key && [...order].every((c) => v.letters.includes(c)) ? order : v.letters;
  const [word, setWord] = useState('');
  const [hit, setHit] = useState({ letter: '', n: 0 });
  const [said, setSaid] = useState<Said | null>(null);
  const [mine, add] = useWords(v, now, (a) => sendAction(a));
  const points = sum(mine);
  const live = v.phase === 'play';

  const say = (text: string, good = false) => setSaid((s) => ({ text, good, n: (s?.n ?? 0) + 1 }));
  const type = (letter: string) => {
    if (!live || word.length >= LONGEST) return;
    setWord(word + letter);
    setHit((h) => ({ letter, n: h.n + 1 }));
    setSaid(null);
    navigator.vibrate?.(6);
  };
  const back = () => {
    setWord(word.slice(0, -1));
    setSaid(null);
  };
  const enter = () => {
    if (!word || !live) return;
    setWord('');
    if (word.length < MIN_LENGTH) say(`${MIN_LENGTH} letters or more`);
    else if (!word.includes(key)) say(`It needs the ${key.toUpperCase()}`);
    else if (mine.includes(word)) say('Already in your wall');
    else if (now() > v.until) say('Time’s up');
    else if (!v.hashes.includes(hash(v.salt, word))) say(`No “${word}” in our list`);
    else {
      add(word);
      navigator.vibrate?.(usesAll(word) ? [20, 40, 20, 40, 60] : 18);
      say(usesAll(word) ? `All seven! +${pointsFor(word)}` : `+${pointsFor(word)}`, true);
    }
  };

  const keys = useRef({ type, back, enter });
  useEffect(() => {
    keys.current = { type, back, enter };
  });
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if ((e.target as HTMLElement).closest('input, textarea, [role="dialog"], [contenteditable]'))
        return;
      const c = e.key.toLowerCase();
      if (c === 'backspace') keys.current.back();
      else if (c === 'enter') {
        // Not on top of a button that's in focus.
        if ((e.target as HTMLElement).closest('button, a')) return;
        keys.current.enter();
      } else if (c.length === 1 && v.letters.includes(c)) keys.current.type(c);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', down);
    return () => window.removeEventListener('keydown', down);
  }, [v.letters]);

  const score = (id: string) => (id === v.me ? points : v.points[id]!);
  const ranked = [...v.players].sort((a, b) => score(b) - score(a));
  const shown = word || said?.text || '';

  return (
    <div className={`kst kst--phone${solo ? ' is-solo' : ''}`}>
      <header className="kst-head">
        <p>
          <b>{points}</b>
          <span>{solo ? `of ${v.goal} points` : 'points'}</span>
        </p>
        <Clock until={v.until} now={now} />
      </header>
      {!solo && (
        <ol className="kst-field" aria-label="Points">
          {ranked.map((id) => {
            const p = players.find((x) => x.id === id);
            return (
              <li key={id} className={id === v.me ? 'is-me' : ''}>
                {p && <Token avatar={p.avatar} size={24} away={!p.online} title={p.name} />}
                <PlayerReaction reactions={reactions} playerId={id} />
                <b>{score(id)}</b>
              </li>
            );
          })}
        </ol>
      )}
      <div className="kst-scene">
        <Arch letters={inOrder(letters)} onLetter={type} pressed={hit} label="The letters">
          <text
            key={word ? 'word' : `said${said?.n ?? 0}`}
            className={
              word ? 'kst-word' : `kst-said${said ? (said.good ? ' is-good' : ' is-no') : ''}`
            }
            x="448"
            y="590"
            textAnchor="middle"
            style={{
              fontSize: word
                ? Math.min(150, 640 / Math.max(1, word.length))
                : said?.good
                  ? Math.min(140, 780 / shown.length)
                  : Math.min(56, 860 / Math.max(1, shown.length)),
            }}
          >
            {word
              ? [...word].map((c, i) => (
                  <tspan key={i} className={c === key ? 'is-key' : ''}>
                    {c.toUpperCase()}
                  </tspan>
                ))
              : (said?.text ?? '')}
          </text>
        </Arch>
      </div>
      <p className="sr-only" role="status">
        {word ? '' : said?.text}
      </p>
      <ul className="kst-wall" aria-label={plural(mine.length, 'word')} tabIndex={0}>
        {[...mine].reverse().map((w) => (
          <li key={w} className={usesAll(w) ? 'is-seven' : ''} style={{ flexGrow: w.length }}>
            {w}
          </li>
        ))}
        {!mine.length && <li className="is-bare">Every word you find is a brick</li>}
      </ul>
      <footer className="kst-keys">
        <button type="button" onClick={back} disabled={!word}>
          Delete
        </button>
        <button type="button" onClick={() => setOrder(mix(letters))}>
          Shuffle
        </button>
        <button type="button" className="is-enter" onClick={enter} disabled={!word}>
          Enter
        </button>
      </footer>
    </div>
  );
};
