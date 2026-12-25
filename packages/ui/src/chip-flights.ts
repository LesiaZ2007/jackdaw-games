'use client';

import { useLayoutEffect, useRef, type RefObject } from 'react';

/** Chips moving between two places marked `data-chips="…"`. A place that isn't on screen is skipped. */
export interface ChipFlight {
  from: string;
  to: string;
  /** The class of each chip, up to about six. */
  chips: string[];
  /** Milliseconds before the first one leaves. */
  after?: number;
  /** Keep what lies at `to` out of sight until the chips land there. */
  hold?: boolean;
}

interface Spot {
  x: number;
  y: number;
}

const GAP = 60;

/** Where each marked place is now, in the root's own pixels. The first one on screen counts. */
function places(root: HTMLElement): Map<string, Spot> {
  const r = root.getBoundingClientRect();
  const scale = r.width / root.offsetWidth || 1;
  const out = new Map<string, Spot>();
  for (const el of root.querySelectorAll<HTMLElement>('[data-chips]')) {
    const name = el.dataset.chips!;
    if (out.has(name) || !el.getClientRects().length) continue;
    const b = el.getBoundingClientRect();
    out.set(name, {
      x: (b.x + b.width / 2 - r.x) / scale,
      y: (b.y + b.height / 2 - r.y) / scale,
    });
  }
  return out;
}

function fly(root: HTMLElement, a: Spot, b: Spot, f: ChipFlight): number {
  const far = Math.hypot(b.x - a.x, b.y - a.y);
  const ms = Math.min(720, 340 + far * 0.5);
  const lift = Math.min(90, 16 + far * 0.14);
  f.chips.forEach((look, i) => {
    const chip = document.createElement('span');
    chip.className = look;
    chip.setAttribute('aria-hidden', 'true');
    Object.assign(chip.style, {
      position: 'absolute',
      left: `${a.x}px`,
      top: `${a.y}px`,
      margin: '0',
      opacity: '0',
      pointerEvents: 'none',
      // Over a round's banner, which comes up as they are paid.
      zIndex: '70',
    });
    root.append(chip);
    // They land in a loose heap, not on one point.
    const dx = b.x - a.x + (((i * 5) % 7) - 3) * 1.6;
    const dy = b.y - a.y - i * 2;
    const at = (x: number, y: number, turn: number, size: number) =>
      `translate(-50%, -50%) perspective(600px) translate(${x}px, ${y}px) rotateX(${turn}deg) rotateZ(${turn / 5 + i * 24}deg) scale(${size})`;
    const flight = chip.animate(
      [
        { opacity: 1, transform: at(0, 0, 0, 0.9) },
        { opacity: 1, transform: at(dx * 0.55, dy * 0.55 - lift, 200, 1.2), offset: 0.5 },
        { opacity: 1, transform: at(dx, dy, 360, 1) },
      ],
      { duration: ms, delay: (f.after ?? 0) + i * GAP, easing: 'cubic-bezier(.35,0,.35,1)' },
    );
    flight.onfinish = flight.oncancel = () => chip.remove();
  });
  return ms;
}

/**
 * Moves chips about the table whenever `state` changes: `moves` gets the old and the new one and
 * says what went where. Chips leave from where a place was before the change, so a bet that has
 * just been swept off the table still has somewhere to leave from. Nothing flies on the first
 * look, or with reduced motion.
 */
export function useChipFlights<T>(
  root: RefObject<HTMLElement | null>,
  state: T,
  moves: (before: T, now: T) => ChipFlight[],
): void {
  const was = useRef<{ state: T; places: Map<string, Spot> } | null>(null);
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const before = was.current;
    const now = places(el);
    was.current = { state, places: now };
    if (!before || Object.is(before.state, state)) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    for (const f of moves(before.state, state)) {
      const a = before.places.get(f.from) ?? now.get(f.from);
      const b = now.get(f.to) ?? before.places.get(f.to);
      if (!a || !b || !f.chips.length) continue;
      const ms = fly(el, a, b, f);
      if (f.hold)
        el.querySelector(`[data-chips="${CSS.escape(f.to)}"]`)?.animate(
          [{ opacity: 0 }, { opacity: 0 }],
          { duration: (f.after ?? 0) + ms },
        );
    }
  });
}

/**
 * An amount as chips, largest first: which of the `sizes` (small to large) each one is, and no
 * more than `most` of them.
 */
export function asChips(amount: number, sizes: readonly number[], most = 6): number[] {
  const out: number[] = [];
  let left = amount;
  for (let i = sizes.length - 1; i >= 0; i--)
    while (left >= sizes[i]! && out.length < most) {
      out.push(i);
      left -= sizes[i]!;
    }
  return out.length || amount <= 0 ? out : [0];
}
