'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import type { Avatar } from '@jackdaw/engine';
import { Icon } from './icons';
import { Token } from './pieces';
import { Medal, Standard, type Hem } from './standard';
import { cx } from './util';
import './celebrate.css';

/**
 * The outcome moment every game shares. When a round or a game resolves, each phone shows the
 * player's own result as a woven standard hung from a rail (`standard.tsx`), with a brass medal
 * holding their token:
 *
 * - win: green cloth hoisted up, its hem raised, and a burst of cut threads and jackdaw feathers;
 * - loss: madder cloth that drops to a deep point under the medal's weight;
 * - draw: slate cloth with a level hem;
 * - reveal: blue cloth, level, for someone watching (a spectator, or the TV naming the winners).
 *
 * One orchestrated motion (the cloth unrolls, the medal lands, the burst flies), about 1.4s.
 * With reduced motion it simply appears. See `game-ui.ts` for how games use it.
 */
export type Outcome = 'win' | 'loss' | 'draw' | 'reveal';

const vars = (v: Record<string, string | number>) => v as CSSProperties;

export interface VerdictProps {
  outcome: Outcome;
  /** Short and plain: "You won the round", "Rook wins". */
  title: string;
  /** One line: who beat whom, the score. Short ones are woven in, longer ones go underneath. */
  detail?: ReactNode;
  /** The token set in the medal. Without one the medal shows a crown (win) or a mark. */
  avatar?: Avatar;
  /** Something else for the medal, e.g. a game emblem. Wins over `avatar`. */
  emblem?: ReactNode;
  /** `tv` nearly doubles every dimension for a screen across the room. */
  size?: 'phone' | 'tv';
  className?: string;
}

/** The banner and medal, in place (results screens, the head of a game's reveal). */
export function Verdict({
  outcome,
  title,
  detail,
  avatar,
  emblem,
  size = 'phone',
  className,
}: VerdictProps) {
  const inside = typeof detail === 'string' && detail.length <= DETAIL_FITS;
  return (
    <div
      className={cx(
        'jd-verdict',
        `jd-verdict--${outcome}`,
        size === 'tv' && 'jd-verdict--tv',
        className,
      )}
      role="status"
      aria-live="polite"
    >
      <div className={cx('jd-standard', `jd-standard--${HEM[outcome]}`)}>
        <Standard hem={HEM[outcome]} />
        <div className="jd-standard__copy">
          <h2
            className={cx(
              'jd-verdict__title',
              title.length > 14 && 'jd-verdict__title--long',
              title.length > 26 && 'jd-verdict__title--longer',
            )}
          >
            {title}
          </h2>
          {inside && detail && <p className="jd-verdict__line">{whole(detail)}</p>}
        </div>
        {outcome === 'win' && <Burst />}
        <Medal>
          {emblem ??
            (avatar ? (
              <Token avatar={avatar} />
            ) : (
              <span className="jd-verdict__mark">
                {outcome === 'win' ? <Icon.host /> : <SealMark />}
              </span>
            ))}
        </Medal>
      </div>
      {!inside && detail && <p className="jd-verdict__detail">{whole(detail)}</p>}
    </div>
  );
}

const HEM: Record<Outcome, Hem> = { win: 'raised', loss: 'point', draw: 'level', reveal: 'level' };

/** Keeps a score like 5–2 on one row. */
const whole = (detail: ReactNode) =>
  typeof detail === 'string'
    ? detail.split(/(\d+[–-]\d+)/).map((part, i) =>
        i % 2 ? (
          <span key={i} className="jd-verdict__score">
            {part}
          </span>
        ) : (
          part
        ),
      )
    : detail;

/** The longest line the cloth takes in about two rows. */
const DETAIL_FITS = 52;

/**
 * The same moment laid over a game screen for a few seconds (between rounds). Tap anywhere or
 * press Escape to put it away; it also clears itself after `ms`, so it never blocks the next move.
 */
export function VerdictMoment({
  onDone,
  ms,
  ...props
}: VerdictProps & { onDone: () => void; ms?: number }) {
  return (
    <Moment
      onDone={onDone}
      ms={ms}
      size={props.size}
      // A new moment (outcome or title) starts its own clock.
      about={`${props.outcome} ${props.title}`}
    >
      <Verdict {...props} />
    </Moment>
  );
}

/** The veil and the clock of a `VerdictMoment`, for a game that draws its own result inside. */
export function Moment({
  onDone,
  ms = 3400,
  size,
  about,
  children,
}: {
  onDone: () => void;
  ms?: number;
  size?: 'phone' | 'tv';
  /** When this changes, the clock starts again. */
  about: string;
  children: ReactNode;
}) {
  // The latest onDone, so a re-render (every snapshot) doesn't restart the timer.
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  }, [onDone]);
  useEffect(() => {
    const t = setTimeout(() => done.current(), ms);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && done.current();
    document.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t);
      document.removeEventListener('keydown', onKey);
    };
  }, [ms, about]);
  return (
    <div
      className={cx('jd-moment', size === 'tv' && 'jd-moment--tv')}
      onClick={onDone}
      style={vars({ '--moment-ms': `${ms}ms` })}
    >
      {children}
      {size !== 'tv' && <span className="jd-moment__hint">Tap to carry on</span>}
    </div>
  );
}

/**
 * A burst of cut threads and black feathers flying from the centre of its parent. The
 * parent needs `position: relative`. Deterministic: the same pieces fly the same way every time.
 */
export function Burst({ pieces = 22 }: { pieces?: number }) {
  return (
    <span className="jd-burst" aria-hidden="true">
      {Array.from({ length: pieces }, (_, i) => {
        // Spread evenly around the circle, nudged by a fixed wobble so it doesn't look mechanical.
        const angle = (i / pieces) * Math.PI * 2 + Math.sin(i * 12.9898) * 0.35;
        const reach = 0.75 + ((Math.sin(i * 78.233) + 1) / 2) * 0.55;
        const feather = i % 5 === 2;
        return (
          <span
            key={i}
            className={feather ? 'jd-burst__feather' : 'jd-burst__thread'}
            style={vars({
              '--x': Math.cos(angle) * reach,
              '--y': Math.sin(angle) * reach,
              '--spin': `${((i * 137) % 360) - 180}deg`,
              '--fill': `var(--${BURST_FILLS[i % BURST_FILLS.length]})`,
              '--delay': `${(i % 4) * 30}ms`,
            })}
          >
            {feather && <Feather />}
          </span>
        );
      })}
    </span>
  );
}

const BURST_FILLS = ['w3', 'rail-brass', 'w4', 'rail-glint', 'w5'];

/** A small colored result chip ("Won", "+2") that pops in when it appears or changes. */
export function OutcomeChip({
  outcome,
  children,
  className,
}: {
  outcome: Outcome;
  children: ReactNode;
  className?: string;
}) {
  return <span className={cx('jd-chip', `jd-chip--${outcome}`, className)}>{children}</span>;
}

/**
 * A score that pops and shows a rising "+n" whenever it goes up. Starts still: a score that is
 * already there when the screen opens doesn't animate.
 */
export function Tally({ value, className }: { value: number; className?: string }) {
  const [shown, setShown] = useState(value);
  const [gain, setGain] = useState<{ by: number; at: number } | null>(null);
  // Adjusting state while rendering (not in an effect): React's pattern for "value changed".
  if (value !== shown) {
    setGain(value > shown ? { by: value - shown, at: value } : null);
    setShown(value);
  }
  return (
    <span className={cx('jd-tally', className)}>
      <span
        key={gain?.at ?? 'still'}
        className={gain ? 'jd-tally__n jd-tally__n--up' : 'jd-tally__n'}
      >
        {value}
      </span>
      {gain && (
        <span key={`gain-${gain.at}`} className="jd-tally__gain" aria-hidden="true">
          +{gain.by}
        </span>
      )}
    </span>
  );
}

/**
 * Remembers a key (e.g. "rounds resolved so far") and returns it when it moves on after the
 * screen first opened, until dismissed. A refresh mid-game shows nothing old again.
 */
export function useMoment<K extends string | number>(key: K): [K | null, () => void] {
  const [seen, setSeen] = useState(key);
  const [fresh, setFresh] = useState<K | null>(null);
  if (key !== seen) {
    setSeen(key);
    setFresh(key);
  }
  const dismiss = useCallback(() => setFresh(null), []);
  return [fresh, dismiss];
}

function SealMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M12 3l2.4 5.6L20 9.3l-4.3 3.9 1.3 5.8L12 16l-5 3 1.3-5.8L4 9.3l5.6-.7z"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** A jackdaw's feather, drawn in ink. */
function Feather() {
  return (
    <svg viewBox="0 0 24 48" aria-hidden="true">
      <path d="M12 46C11 34 4 30 5 18 6 8 11 3 12 2c2 3 7 8 7 17 0 11-6 15-7 27z" />
      <path d="M12 46V8" fill="none" stroke="var(--rule)" strokeWidth="1.2" />
    </svg>
  );
}
