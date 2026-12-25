'use client';

import { useEffect, useState, type ReactNode, type Ref } from 'react';
import { asChips, Token, type ScreenPlayer } from '@jackdaw/ui';
import { chipSizes, gain, signed, type Bank } from '../index';
import './chips.css';

export const num = (n: number): string => n.toLocaleString('en-US');
export const nameOf = (players: ScreenPlayer[], id: string, me?: string | null): string =>
  id === me ? 'You' : (players.find((p) => p.id === id)?.name ?? 'Someone');

/**
 * The view as it was before `key` last changed, until `ms` have passed: chips, lists and banners
 * read this one, so nothing gives a result away before the reels, dice or cards on this screen.
 */
export function useHeld<T>(view: T, key: number, ms: number): { held: T; settled: boolean } {
  const [shown, setShown] = useState(key);
  const [kept, setKept] = useState(view);
  const settled = shown === key;
  if (settled && kept !== view) setKept(view);
  useEffect(() => {
    if (settled) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const id = window.setTimeout(() => setShown(key), still ? 0 : ms);
    return () => window.clearTimeout(id);
  }, [settled, key, ms]);
  return { held: settled ? view : kept, settled };
}

export function useCountdown(until: number | null, now: () => number): number | null {
  const [at, setAt] = useState(now);
  useEffect(() => {
    if (until === null) return;
    const id = window.setInterval(() => setAt(now()), 400);
    return () => window.clearInterval(id);
  }, [until, now]);
  return until === null ? null : Math.max(0, Math.ceil((until - at) / 1000));
}

/** Chips worth `amount`, for `useChipFlights`, in the sizes that suit what the player has. */
export const flying = (amount: number, chips: number, most = 5): string[] =>
  asChips(amount, chipSizes(chips), most).map((i) => `cps-fly is-${i}`);

/** The chip size in hand: the one picked, or the second smallest that suits these chips. */
export function useChipSize(chips: number): [number, (n: number) => void] {
  const [picked, pick] = useState(0);
  const sizes = chipSizes(chips);
  return [sizes.includes(picked) ? picked : sizes[1]!, pick];
}

export function ChipTray({
  chips,
  left,
  size,
  onPick,
  disabled,
}: {
  /** All the player's chips, which set the sizes. */
  chips: number;
  /** Chips not yet bet. */
  left: number;
  size: number;
  onPick: (n: number) => void;
  disabled?: boolean;
}) {
  return (
    <div className="cps-tray" role="group" aria-label="Chip size">
      {chipSizes(chips).map((n) => (
        <button
          key={n}
          type="button"
          className="cps-chip"
          aria-pressed={size === n}
          disabled={disabled || n > left}
          onClick={() => onPick(n)}
        >
          {num(n)}
        </button>
      ))}
    </div>
  );
}

/** Everyone's chips, most first. */
export function Purses({
  bank,
  players,
  me,
  net,
  note,
  mark,
  tv,
}: {
  bank: Bank;
  players: ScreenPlayer[];
  me?: string | null;
  /** What each player just won or lost. */
  net?: Record<string, number>;
  /** A word beside a name, such as "Ready". */
  note?: (id: string) => ReactNode;
  /** Whose name stands out, such as the shooter. */
  mark?: string | null;
  tv?: boolean;
}) {
  const order = [...bank.ids].sort((a, b) => bank.chips[b]! - bank.chips[a]!);
  return (
    <ul className={`cps-purses${tv ? ' is-tv' : ''}`} aria-label="Everyone’s chips">
      {order.map((id) => {
        const p = players.find((x) => x.id === id);
        const won = net?.[id];
        return (
          <li key={id} data-out={!bank.chips[id] || undefined} data-mark={mark === id || undefined}>
            {p && <Token avatar={p.avatar} size={tv ? 40 : 22} away={!tv && p.online === false} />}
            <span className="cps-purses__name">{nameOf(players, id, me)}</span>
            <span className="cps-purses__note">{bank.chips[id] ? note?.(id) : 'Watching'}</span>
            {won !== undefined && (
              <span className="cps-purses__net" data-up={won > 0 || undefined}>
                {signed(won)}
              </span>
            )}
            <strong data-chips={`purse:${id}`}>{num(bank.chips[id]!)}</strong>
          </li>
        );
      })}
    </ul>
  );
}

/** The phone and laptop screen: a line of facts, the scene, and the panel you bet from. */
export function Table({
  className,
  root,
  round,
  bank,
  me,
  seconds,
  scene,
  children,
}: {
  className: string;
  /** Where chips fly (`useChipFlights`). */
  root?: Ref<HTMLDivElement>;
  round: ReactNode;
  bank: Bank;
  me: string | null;
  seconds?: number | null;
  scene: ReactNode;
  children: ReactNode;
}) {
  const mine = me !== null && bank.ids.includes(me);
  return (
    <div className={`cps ${className}`} ref={root}>
      <header className="cps-head">
        <strong className="cps-head__round">{round}</strong>
        {seconds !== null && seconds !== undefined && <span className="cps-clock">{seconds}s</span>}
        {mine && (
          <span className="cps-purse" data-chips={`purse:${me}`}>
            <strong>{num(bank.chips[me]!)}</strong> chips
            {gain(bank, me) !== 0 && <small>{signed(gain(bank, me))}</small>}
          </span>
        )}
      </header>
      <section className="cps-scene">{scene}</section>
      <aside className="cps-panel">{children}</aside>
    </div>
  );
}

export function TvTable({
  className,
  root,
  title,
  round,
  seconds,
  scene,
  children,
}: {
  className: string;
  root?: Ref<HTMLDivElement>;
  title: string;
  round: ReactNode;
  seconds?: number | null;
  scene: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className={`cps cps-tv ${className}`} ref={root}>
      <section className="cps-scene">{scene}</section>
      <aside className="cps-tv__side">
        <h2>{title}</h2>
        <p className="cps-tv__round">
          {round}
          {seconds !== null && seconds !== undefined && (
            <span className="cps-clock">{seconds}s</span>
          )}
        </p>
        {children}
      </aside>
    </div>
  );
}

/** What someone without chips sees where the bets would be. */
export function NoChips({ casino }: { casino?: boolean }) {
  return (
    <p className="cps-note">
      {casino ? 'Out of chips until the host gives more.' : 'Out of chips. Watching the rest.'}
    </p>
  );
}
