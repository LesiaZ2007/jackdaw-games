'use client';

import { prefersReducedMotion } from '@jackdaw/ui';
import { cardClass, cardVars, NAMES, type Suit } from './card';

/**
 * A card on its way to the card in play: lifted off the mountain in an arc, or turned over off the
 * pack. A copy does the flying, so the board underneath is already as it will be.
 */
export function flyCard(
  root: HTMLElement | null | undefined,
  from: Element | null | undefined,
  to: Element | null | undefined,
  rank: number,
  suit: Suit,
  turned: boolean,
): void {
  if (!root || !from || !to || prefersReducedMotion() || typeof root.animate !== 'function') return;
  const [r, a, b] = [root, from, to].map((e) => e.getBoundingClientRect()) as [
    DOMRect,
    DOMRect,
    DOMRect,
  ];
  if (!a.width || !b.width) return;
  const card = document.createElement('span');
  card.className = `tpk-flying ${cardClass(rank, suit)}`;
  for (const [k, v] of Object.entries(cardVars(rank, suit))) card.style.setProperty(k, v);
  card.style.setProperty('--w', `${b.width}px`);
  card.setAttribute('aria-hidden', 'true');
  card.style.left = `${b.left - r.left}px`;
  card.style.top = `${b.top - r.top}px`;
  card.style.width = `${b.width}px`;
  card.style.height = `${b.height}px`;
  const face = document.createElement('b');
  face.textContent = NAMES[rank]!;
  card.append(face, document.createElement('i'), document.createElement('i'));
  root.append(card);
  const dx = a.left + a.width / 2 - (b.left + b.width / 2);
  const dy = a.top + a.height / 2 - (b.top + b.height / 2);
  const s = `${a.width / b.width} ${a.height / b.height}`;
  const lift = turned ? -34 : -Math.min(90, 40 + Math.abs(dx) * 0.2);
  if (turned)
    for (const part of card.children)
      part.animate([{ opacity: 0 }, { opacity: 0, offset: 0.5 }, { opacity: 1, offset: 0.51 }], {
        duration: 420,
      });
  const run = card.animate(
    turned
      ? [
          { transform: `translate(${dx}px, ${dy}px) rotateY(180deg)` },
          { transform: `translate(${dx / 2}px, ${dy / 2 + lift}px) rotateY(90deg)`, offset: 0.5 },
          { transform: 'none' },
        ]
      : [
          { transform: `translate(${dx}px, ${dy}px) scale(${s})`, easing: 'ease-out' },
          {
            transform: `translate(${dx * 0.62}px, ${dy * 0.7 + lift}px) rotate(${dx < 0 ? 9 : -9}deg) scale(1.12)`,
            offset: 0.45,
            easing: 'ease-in',
          },
          { transform: 'none' },
        ],
    { duration: 420 },
  );
  const done = () => card.remove();
  run.finished.then(done, done);
}
