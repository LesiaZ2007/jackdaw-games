'use client';
import { useSyncExternalStore } from 'react';
import { isQuiet, onQuiet, setQuiet, wakeSound } from './sound';
import './solid.css';

const watchers = new Set<() => void>();
const flat = new Map<string, boolean>();
const key = (game: string) => 'jackdaw:' + game + ':flat';
function isFlat(game: string) {
  if (!flat.has(game)) {
    let was = false;
    try {
      was = localStorage.getItem(key(game)) === '1';
    } catch {
      // Storage is blocked: the choice lasts as long as the page.
    }
    flat.set(game, was);
  }
  return flat.get(game)!;
}
function setFlat(game: string, next: boolean) {
  flat.set(game, next);
  try {
    localStorage.setItem(key(game), next ? '1' : '0');
  } catch {
    // As above.
  }
  watchers.forEach((w) => w());
}
function onFlat(changed: () => void) {
  watchers.add(changed);
  return () => {
    watchers.delete(changed);
  };
}
/** This device's choice of board for a game. The server can't know it, and draws neither. */
export const useFlat = (game: string) =>
  useSyncExternalStore<boolean | null>(
    onFlat,
    () => isFlat(game),
    () => null,
  );

/** Flat or 3D, and sound: remembered on this device. */
export function Switches({
  game,
  flat,
  canTurn,
}: {
  game: string;
  flat: boolean;
  canTurn: boolean;
}) {
  const quiet = useSyncExternalStore(onQuiet, isQuiet, () => false);
  return (
    <div className="solid-switches">
      {canTurn && (
        <button
          type="button"
          aria-label={flat ? 'Show the board in 3D' : 'Show the board flat'}
          title={flat ? '3D board' : 'Flat board'}
          onClick={() => setFlat(game, !flat)}
        >
          {flat ? '3D' : 'Flat'}
        </button>
      )}
      {!flat && (
        <button
          type="button"
          aria-pressed={!quiet}
          aria-label="Sound"
          title={quiet ? 'Sound off' : 'Sound on'}
          onClick={() => {
            setQuiet(!quiet);
            wakeSound();
          }}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" />
            <path
              d={quiet ? 'M15.5 9.5l5 5m0-5l-5 5' : 'M15.5 9a4.5 4.5 0 010 6M18 6.5a8 8 0 010 11'}
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </svg>
        </button>
      )}
    </div>
  );
}
