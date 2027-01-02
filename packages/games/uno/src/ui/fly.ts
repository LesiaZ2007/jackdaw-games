'use client';

import { prefersReducedMotion } from '@jackdaw/ui';

/**
 * Cards moving across the table: a card played flies from the hand or seat it left to the pile,
 * and cards drawn fly from the deck to the hand or seat that took them. Each is a short Web
 * Animation from where the card came from to where it now sits (nothing here changes layout), so
 * a missing element or reduced motion just means the card is already there. True when it flew.
 */
export function flyFrom(
  el: Element | null | undefined,
  from: DOMRect | null | undefined,
  opts: { delay?: number; duration?: number; spin?: number; fade?: boolean } = {},
): boolean {
  if (!el || !from || prefersReducedMotion() || typeof el.animate !== 'function') return false;
  const to = el.getBoundingClientRect();
  // The card's own width: a tilted card's bounding box is wider than the card.
  const w = (el as HTMLElement).offsetWidth || to.width;
  if (!w || !from.width) return false;
  const dx = from.left + from.width / 2 - (to.left + to.width / 2);
  const dy = from.top + from.height / 2 - (to.top + to.height / 2);
  const s = from.width / w;
  const spin = opts.spin ?? 0;
  // Its own tilt (a card in a fanned hand), so it lands at the angle it keeps.
  const rest = getComputedStyle(el).rotate;
  // The separate translate/scale/rotate properties, so a playable card's lift and a pile card's
  // tilt (both `transform`) stay put underneath and nothing jumps when the flight ends.
  el.animate(
    [
      {
        translate: `${dx}px ${dy}px`,
        scale: `${s}`,
        rotate: `${spin}deg`,
        opacity: opts.fade ? 0 : 1,
      },
      { opacity: 1, offset: 0.25 },
      { translate: '0px 0px', scale: '1', rotate: rest === 'none' ? '0deg' : rest, opacity: 1 },
    ],
    {
      duration: opts.duration ?? 420,
      delay: opts.delay ?? 0,
      easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)',
      fill: 'backwards',
    },
  );
  return true;
}

/** A short buzz on phones that have one (Android): your turn, or cards coming your way. */
export function buzz(pattern: number | number[]): void {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
  try {
    navigator.vibrate(pattern);
  } catch {
    // Not allowed before the first tap, and that's fine.
  }
}

/** A rect `w` px wide, card-shaped, centered on `el`: where a card leaves from or lands at a seat. */
export function cardRectAt(el: Element | null | undefined, w: number): DOMRect | null {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  const h = w * 1.48;
  return new DOMRect(r.left + r.width / 2 - w / 2, r.top + r.height / 2 - h / 2, w, h);
}

/** A tilt a card keeps on the pile, the same on every screen: from the move that put it there. */
export function tiltOf(seq: number): number {
  return ((seq * 37) % 17) - 8;
}

/**
 * A card turning over as it flies: back up when it leaves, face up before it lands. The two
 * faces are copies on a layer over the page, so nothing clips them, and the real card waits
 * unseen where it belongs until they arrive. True when it flew.
 */
export function flipFrom(
  el: HTMLElement | null | undefined,
  from: DOMRect | null | undefined,
  opts: { delay?: number; duration?: number; faceDown?: boolean } = {},
): boolean {
  if (!el || !from || !from.width || prefersReducedMotion()) return false;
  if (typeof el.animate !== 'function') return false;
  const to = el.getBoundingClientRect();
  const card = el.matches('.uno-card') ? el : el.querySelector<HTMLElement>('.uno-card');
  if (!card || !to.width) return false;
  // On a TV the whole stage is scaled, so the card's size on the glass is not its layout size.
  const w = card.offsetWidth * stageScale(card);
  // A card on the pile keeps its tilt in `--tilt`, one in the hand in `rotate`.
  const style = getComputedStyle(el);
  const tilt = parseFloat(style.getPropertyValue('--tilt')) || parseFloat(style.rotate) || 0;
  const h = (w * 7.4) / 5;
  const { delay = 0, duration = 640, faceDown = false } = opts;

  const fly = document.createElement('div');
  fly.className = 'uno-fly';
  fly.setAttribute('aria-hidden', 'true');
  const x = to.left + to.width / 2;
  const y = to.top + to.height / 2;
  fly.style.cssText = `left:${x - w / 2}px;top:${y - h / 2}px;width:${w}px;height:${h}px;--w:${w}px`;
  const copy = card.cloneNode(true) as HTMLElement;
  copy.removeAttribute('style');
  copy.className = card.className.replace(/uno-hand__\S+|uno-card--(?:can|dim)|uno-land/g, '');
  const back = document.createElement('span');
  back.className = 'uno-card uno-card--back';
  back.innerHTML =
    '<span class="uno-card__field"><span class="uno-card__oval"></span><span class="uno-card__name">UNO</span></span>';
  fly.append(copy, back);
  document.body.append(fly);

  const dx = from.left + from.width / 2 - x;
  const dy = from.top + from.height / 2 - y;
  const s = from.width / w;
  const lift = Math.min(70, 20 + Math.hypot(dx, dy) * 0.12);
  const end = faceDown ? 180 : 0;
  const at = (t: number, turn: number, size: number, up: number) =>
    `perspective(900px) translate3d(${dx * (1 - t)}px, ${dy * (1 - t) - up}px, 0) scale(${size}) rotate(${tilt * t}deg) rotateY(${turn}deg)`;
  const mid = s + (1 - s) * 0.55;
  // Transforms only: animating opacity flattens the two faces, and the back never shows.
  const move = fly.animate(
    [
      { transform: at(0, 180, s, 0) },
      { transform: at(0.3, 180, s + (1 - s) * 0.3 + 0.03, lift * 0.8), offset: 0.26 },
      { transform: at(0.62, 90 + end / 2, mid + 0.1, lift), offset: 0.52 },
      { transform: at(0.92, end, 1.05, lift * 0.25), offset: 0.8 },
      { transform: at(1, end, 1, 0) },
    ],
    { duration, delay, easing: 'ease-in-out', fill: 'both' },
  );
  const hide = el.animate([{ opacity: 0 }, { opacity: 0 }], {
    duration: delay + duration,
    fill: 'none',
  });
  const over = () => {
    hide.cancel();
    fly.remove();
  };
  move.onfinish = over;
  move.oncancel = over;
  return true;
}

/** How much a parent's transform scales what's drawn (1 outside the TV's stage). */
function stageScale(el: HTMLElement): number {
  let at: HTMLElement | null = el.parentElement;
  while (at && at !== document.body) {
    const r = at.getBoundingClientRect();
    if (at.offsetWidth > 400) return r.width / at.offsetWidth;
    at = at.parentElement;
  }
  return 1;
}
