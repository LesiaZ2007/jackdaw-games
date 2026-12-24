import { useLayoutEffect, useRef, type RefObject } from 'react';

interface Seen {
  node: HTMLElement;
  box: DOMRect;
  card: number;
  same?: string;
}
const FLIGHT = 520;
const SWEEP = 340;
const center = (b: DOMRect) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });

/** Throws a copy of `from` across `root` onto `to`, turning over once in the air. */
export function toss(root: HTMLElement, from: HTMLElement, to: HTMLElement): void {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const scale = root.getBoundingClientRect().width / root.offsetWidth || 1;
  const r = root.getBoundingClientRect();
  const a = from.getBoundingClientRect();
  const c = center(a);
  const t = center(to.getBoundingClientRect());
  const dx = (t.x - c.x) / scale;
  const dy = (t.y - c.y) / scale;
  const ghost = from.cloneNode(true) as HTMLElement;
  ghost.setAttribute('aria-hidden', 'true');
  Object.assign(ghost.style, {
    position: 'absolute',
    left: `${(a.x - r.x) / scale}px`,
    top: `${(a.y - r.y) / scale}px`,
    width: `${a.width / scale}px`,
    height: `${a.height / scale}px`,
    margin: '0',
    pointerEvents: 'none',
    zIndex: '30',
  });
  root.append(ghost);
  const flight = ghost.animate(
    [
      { transform: 'perspective(700px) translate(0, 0) rotateX(0deg)' },
      {
        transform: `perspective(700px) translate(${dx * 0.55}px, ${dy * 0.55 - 40}px) scale(1.25) rotateX(200deg)`,
        offset: 0.5,
      },
      { transform: `perspective(700px) translate(${dx}px, ${dy}px) scale(0.8) rotateX(360deg)` },
    ],
    { duration: 380, easing: 'cubic-bezier(.35,0,.4,1)' },
  );
  flight.onfinish = flight.oncancel = () => ghost.remove();
}

/**
 * Deals cards across a table. Every `[data-deal]` inside the returned ref that wasn't there last
 * time comes off the `[data-shoe]` pack, turning face up on the way, and every one that's gone is
 * swept to the `[data-discard]`. Cards already lying there when the screen opens stay put.
 */
export function useDeal(revision: string | number): RefObject<HTMLDivElement | null> {
  const root = useRef<HTMLDivElement>(null);
  const seen = useRef<Map<string, Seen> | null>(null);
  useLayoutEffect(() => {
    const el = root.current!;
    const old = seen.current;
    const now = new Map<string, Seen>();
    const bounds = el.getBoundingClientRect();
    const scale = bounds.width / el.offsetWidth || 1;
    for (const node of el.querySelectorAll<HTMLElement>('[data-deal]')) {
      const before = old?.get(node.dataset.deal!);
      // A card still in the air is measured where it will land.
      const moving = before?.node === node && node.getAnimations().length > 0;
      now.set(node.dataset.deal!, {
        node,
        box: moving ? before.box : node.getBoundingClientRect(),
        card: node.offsetWidth,
        same: node.dataset.same,
      });
    }
    seen.current = now;
    if (!old || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const shoe = el.querySelector('[data-shoe]')?.getBoundingClientRect();
    const bin = el.querySelector('[data-discard]')?.getBoundingClientRect() ?? shoe;
    if (!shoe || !bin) return;

    const gone = [...old].filter(([key]) => !now.has(key)).map(([, s]) => s);
    const fresh = [...now].filter(([key]) => !old.has(key)).map(([, s]) => s);
    let swept = 0;
    for (const s of gone) {
      if (!s.box.width || (s.same && fresh.some((f) => f.same === s.same))) continue;
      const ghost = s.node.cloneNode(true) as HTMLElement;
      for (const name of ['data-deal', 'data-same', 'role', 'aria-label'])
        ghost.removeAttribute(name);
      ghost.setAttribute('aria-hidden', 'true');
      Object.assign(ghost.style, {
        position: 'absolute',
        left: `${(s.box.x - bounds.x) / scale}px`,
        top: `${(s.box.y - bounds.y) / scale}px`,
        margin: '0',
        pointerEvents: 'none',
        zIndex: '20',
      });
      ghost.style.setProperty('--card', `${s.card}px`);
      el.append(ghost);
      const a = center(s.box);
      const b = center(bin);
      const timing = { duration: SWEEP, delay: swept * 25, easing: 'cubic-bezier(.5,0,.7,1)' };
      ghost
        .querySelector('.fcd__turn')
        ?.animate(
          [
            { transform: 'perspective(900px) rotateY(0deg)' },
            { transform: 'perspective(900px) rotateY(-180deg)' },
          ],
          { ...timing, fill: 'both' },
        );
      const flight = ghost.animate(
        [
          { transform: 'none' },
          {
            transform: `translate(${(b.x - a.x) / scale}px, ${(b.y - a.y) / scale}px) rotate(-14deg) scale(${bin.width / s.box.width})`,
          },
        ],
        { ...timing, fill: 'both' },
      );
      flight.onfinish = flight.oncancel = () => ghost.remove();
      swept++;
    }

    const lead = swept ? SWEEP * 0.7 : 0;
    let nth = 0;
    for (const s of fresh) {
      const { node, box } = s;
      const turner = node.querySelector<HTMLElement>('.fcd__turn');
      const wait = node.dataset.wait ? Number(node.dataset.wait) : lead + 85 * nth++;
      const timing: KeyframeAnimationOptions = { duration: FLIGHT, delay: wait, fill: 'backwards' };
      if (node.dataset.turn) {
        turner?.animate(
          [
            { transform: 'perspective(900px) rotateY(180deg)' },
            {
              transform: 'perspective(900px) translateZ(60px) rotateY(80deg)',
              offset: 0.5,
            },
            { transform: 'perspective(900px) rotateY(0deg)' },
          ],
          { ...timing, easing: 'ease-in-out' },
        );
        continue;
      }
      const from = s.same ? gone.find((g) => g.same === s.same) : undefined;
      const a = center(from?.box ?? shoe);
      const b = center(box);
      const x = (a.x - b.x) / scale;
      const y = (a.y - b.y) / scale;
      const size = (from?.box.width ?? shoe.width) / box.width;
      node.animate(
        [
          {
            transform: `translate(${x}px, ${y}px) rotate(${from ? 0 : 24}deg) scale(${size})`,
            opacity: wait > lead && !from ? 0 : 1,
            easing: 'cubic-bezier(.3,.1,.4,1)',
          },
          { opacity: 1, offset: 0.02 },
          {
            transform: `translate(${x * 0.3}px, ${y * 0.3}px) rotate(${from ? 0 : 6}deg) scale(${(size + 2) / 3 + 0.14})`,
            offset: 0.6,
            easing: 'cubic-bezier(.3,0,.3,1)',
          },
          { transform: 'none' },
        ],
        timing,
      );
      if (!from && node.querySelector('.fcd__face'))
        turner?.animate(
          [
            { transform: 'perspective(900px) rotateY(180deg)' },
            { transform: 'perspective(900px) rotateY(180deg)', offset: 0.25 },
            { transform: 'perspective(900px) rotateY(0deg)' },
          ],
          timing,
        );
    }
  }, [revision]);
  // A resize moves cards without a deal, and a sweep starts from where they lie now.
  useLayoutEffect(() => {
    const watch = new ResizeObserver(() => {
      for (const s of seen.current?.values() ?? [])
        if (s.node.isConnected && !s.node.getAnimations().length) {
          s.box = s.node.getBoundingClientRect();
          s.card = s.node.offsetWidth;
        }
    });
    watch.observe(root.current!);
    return () => watch.disconnect();
  }, []);
  return root;
}
