import { useLayoutEffect, useRef } from 'react';
import type { MahjongPlayerView } from '../rules';

interface Place {
  x: number;
  y: number;
  el: HTMLElement;
}

/** Where a tile sits in the hand, whatever it's in the middle of doing. */
function placeIn(root: HTMLElement, el: HTMLElement): Place {
  let [x, y] = [0, 0];
  for (let n: HTMLElement | null = el; n && n !== root; n = n.offsetParent as HTMLElement | null) {
    x += n.offsetLeft;
    y += n.offsetTop;
  }
  return { x, y, el };
}

const LEAVE_MS = 240;
const ENTER_MS = 300;

/**
 * Your own tiles, moving in step with the ones on the table (`movesBetween` in scene.ts): a thrown
 * tile lifts out of the hand and over the table's near edge just as it appears there, a drawn one
 * drops in as the table's copy goes over that edge, and the rest close up around them.
 */
export function useHandMotion(v: MahjongPlayerView) {
  const ref = useRef<HTMLElement>(null);
  const was = useRef<{ v: MahjongPlayerView; places: Map<string, Place> } | null>(null);
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    const places = new Map(
      [...root.querySelectorAll<HTMLElement>('[data-tile]')].map((el) => [
        el.dataset.tile!,
        placeIn(root, el),
      ]),
    );
    const old = was.current;
    was.current = { v, places };
    if (old?.v.hand === v.hand) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const middle = root.offsetWidth / 2;
    const dealt = !old || old.v.handNumber !== v.handNumber;
    const fromTable = (p: Place) =>
      `translate(${(middle - p.x - p.el.offsetWidth / 2) * 0.8}px, ${-p.y - 70}px) scale(0.8)`;

    if (dealt) {
      // Joining a game under way isn't a deal.
      if (Object.values(v.discards).some((d) => d.length)) return;
      // Four at a time, as the table deals them.
      const seat = (v.ids.indexOf(v.turn) + 4) % 4;
      [...places.values()].forEach((p, i) => {
        p.el.animate(
          [
            { transform: fromTable(p), opacity: 0 },
            { transform: 'none', opacity: 1 },
          ],
          {
            duration: 340,
            delay: 760 + Math.floor(i / 4) * 340 + (seat % 4) * 20 + (i % 4) * 26,
            easing: 'cubic-bezier(.2,.8,.3,1)',
            fill: 'backwards',
          },
        );
      });
      return;
    }

    for (const [tile, p] of old.places) {
      if (places.has(tile)) continue;
      const ghost = p.el.cloneNode(true) as HTMLElement;
      ghost.removeAttribute('data-tile');
      ghost.setAttribute('aria-hidden', 'true');
      ghost.inert = true;
      Object.assign(ghost.style, {
        position: 'absolute',
        left: `${p.x}px`,
        top: `${p.y}px`,
        margin: '0',
        pointerEvents: 'none',
        zIndex: '4',
      });
      root.append(ghost);
      const flight = ghost.animate(
        [
          { transform: 'none' },
          {
            transform: `translate(${(middle - p.x) * 0.8}px, ${-p.y - 90}px) scale(0.72) rotate(6deg)`,
            opacity: 0.2,
          },
        ],
        { duration: LEAVE_MS, easing: 'cubic-bezier(.5,0,.8,.5)', fill: 'forwards' },
      );
      flight.onfinish = flight.oncancel = () => ghost.remove();
    }

    // The table plays every throw it has just heard of, then the draw comes over to you.
    const count = (view: MahjongPlayerView) =>
      Object.values(view.discards).reduce((n, d) => n + d.length, 0);
    const throws = Math.max(0, count(v) - count(old.v));
    const drew = v.wallLeft < old.v.wallLeft;
    const lands = drew ? (throws ? 160 + (throws - 1) * 420 + 560 : 0) + 520 : 0;
    for (const [tile, p] of places) {
      const before = old.places.get(tile);
      if (!before) {
        p.el.animate(
          [
            { transform: fromTable(p), opacity: 0 },
            { transform: 'none', opacity: 1 },
          ],
          {
            duration: ENTER_MS,
            delay: lands,
            easing: 'cubic-bezier(.2,1.2,.4,1)',
            fill: 'backwards',
          },
        );
      } else if (before.x !== p.x || before.y !== p.y) {
        p.el.animate(
          [
            { transform: `translate(${before.x - p.x}px, ${before.y - p.y}px)` },
            { transform: 'none' },
          ],
          {
            duration: 280,
            delay: Math.max(120, lands - 180),
            easing: 'cubic-bezier(.3,0,.2,1)',
            fill: 'backwards',
          },
        );
      }
    }
  });
  return ref;
}
