import { useLayoutEffect, useRef } from 'react';
interface Position {
  box: DOMRect;
  /** Size before any tilt: a turned card's box is wider than the card. */
  size: { w: number; h: number };
  node: HTMLElement;
  onTable: boolean;
  count: number;
}
/** Asks for fuller motion: a deal round the table, thrown cards, tricks swept up by their winner. */
export interface Lively {
  /** Changes with every new deal; undefined when there is no fresh deal to show. */
  deal?: string;
  dealer: string;
  /** Seats in dealing order, the dealer's left first. */
  seats: string[];
}
const middle = (b: DOMRect) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
/** Match card codes across renders. Seats and stock are fallback origins for hidden cards. */
export function useTravel(revision: string, collect?: string, lively?: Lively) {
  const root = useRef<HTMLDivElement>(null);
  const previous = useRef(new Map<string, Position>());
  const dealt = useRef<string>(undefined);
  // Initial hand measurement and a later resize change geometry without a move.
  useLayoutEffect(() => {
    const observer = new ResizeObserver(() => {
      for (const p of previous.current.values()) {
        if (p.node.isConnected && !p.node.getAnimations().length)
          p.box = p.node.getBoundingClientRect();
      }
    });
    const el = root.current!;
    observer.observe(el);
    // A dragged card flies on from where it was let go, not from its old place in the hand.
    const dropped = (e: Event) => {
      for (const p of previous.current.values())
        if ((e.target as HTMLElement).contains(p.node)) p.box = p.node.getBoundingClientRect();
    };
    el.addEventListener('jdck-drop', dropped);
    return () => {
      observer.disconnect();
      el.removeEventListener('jdck-drop', dropped);
    };
  }, []);
  useLayoutEffect(() => {
    const el = root.current!;
    const old = previous.current;
    const positions = new Map<string, Position>();
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const scale = el.getBoundingClientRect().width / el.offsetWidth || 1;
    const timing = { duration: 320, easing: 'cubic-bezier(.22,1,.36,1)' };
    /** Thrown: up off the hand, over in an arc, turning as it goes. */
    function toss(node: HTMLElement, a: DOMRect, b: DOMRect, grow: number) {
      const p = middle(a);
      const q = middle(b);
      const x = (p.x - q.x) / scale;
      const y = (p.y - q.y) / scale;
      const lift = Math.min(70, 18 + Math.hypot(x, y) * 0.16);
      const spin = x > 0 ? 16 : -16;
      const flight = node.animate(
        Array.from({ length: 13 }, (_, i) => {
          const s = i / 12;
          const left = (1 - s) ** 2.2;
          const up = Math.sin(Math.PI * (1 - left));
          return {
            transform: `translate(${x * left}px,${y * left - lift * up}px) scale(${1 + (grow - 1) * left + 0.14 * up}) rotate(${spin * left}deg)`,
          };
        }),
        { duration: 460 },
      );
      // Chrome keeps the small drawing it made mid-flight, so the face is drawn afresh on landing.
      flight.onfinish = () => {
        const face = node.querySelector('svg');
        if (face) node.append(face);
      };
      const field = node.closest<HTMLElement>('.jdck-field');
      if (field) {
        field.style.zIndex = '5';
        setTimeout(() => (field.style.zIndex = ''), 460);
      }
    }
    function delta(a: DOMRect, b: DOMRect, grow = a.height / b.height || 1) {
      return `translate(${(a.x + a.width / 2 - b.x - b.width / 2) / scale}px,${(a.y + a.height / 2 - b.y - b.height / 2) / scale}px) scale(${Math.min(1.2, grow)})`;
    }
    const deals = !!lively?.deal && lively.deal !== dealt.current;
    if (deals) dealt.current = lively.deal;
    const fresh: HTMLElement[] = [];
    for (const node of el.querySelectorAll<HTMLElement>('[data-piece]')) {
      const key = node.dataset.piece!;
      // Still on its way in from a deal: leave it to land.
      if (node.dataset.landing) {
        const was = old.get(key);
        if (was) positions.set(key, { ...was, node });
        continue;
      }
      node.getAnimations().forEach((a) => a.cancel());
      const box = node.getBoundingClientRect();
      const onTable = !!node.closest('[data-drop]');
      const size = { w: node.offsetWidth, h: node.offsetHeight };
      positions.set(key, { box, size, node, onTable, count: Number(node.dataset.count) });
      if (reduced || !node.classList.contains('jdck-card')) continue;
      if (deals && !onTable) fresh.push(node);
      if (!old.size || deals) continue;
      const before = old.get(key);
      if (lively && !before && node.closest('[data-hand]')) {
        fresh.push(node);
        continue;
      }
      const seat = old.get(node.dataset.from ?? '');
      const origin = before?.box ?? seat?.box;
      const grow = (before ?? seat)?.size.h;
      if (
        origin &&
        (!before ||
          onTable !== before.onTable ||
          Math.hypot(origin.x - box.x, origin.y - box.y) > 1)
      ) {
        if (lively && onTable && !before?.onTable) {
          toss(node, origin, box, Math.max(0.45, Math.min(1.2, grow! / size.h || 1)));
          continue;
        }
        node.animate(
          [
            { transform: delta(origin, box, grow! / size.h || 1), opacity: 0.75 },
            { transform: 'none', opacity: 1 },
          ],
          timing,
        );
      }
    }
    previous.current = positions;
    if (reduced) return;
    const bounds = el.getBoundingClientRect();
    function fly(node: HTMLElement, { box, size }: Pick<Position, 'box' | 'size'>, to: DOMRect) {
      const ghost = node.cloneNode(true) as HTMLElement;
      ghost.removeAttribute('data-piece');
      ghost.setAttribute('aria-hidden', 'true');
      Object.assign(ghost.style, {
        position: 'absolute',
        pointerEvents: 'none',
        left: (box.x + box.width / 2 - bounds.x) / scale - size.w / 2 + 'px',
        top: (box.y + box.height / 2 - bounds.y) / scale - size.h / 2 + 'px',
        width: size.w + 'px',
        zIndex: '10',
      });
      el.append(ghost);
      const flight = ghost.animate(
        [{ opacity: 1 }, { transform: delta(to, box), opacity: 0 }],
        timing,
      );
      flight.onfinish = flight.oncancel = () => ghost.remove();
    }
    if (fresh.length > 3 && lively) arrive(fresh, lively, deals);
    /** Lay a copy of a card over a spot on the table, to be moved and then taken away. */
    function ghost(node: HTMLElement, at: DOMRect, w: number, h: number, z = 10) {
      const copy = node.cloneNode(true) as HTMLElement;
      copy.removeAttribute('data-piece');
      copy.setAttribute('aria-hidden', 'true');
      const c = middle(at);
      Object.assign(copy.style, {
        position: 'absolute',
        pointerEvents: 'none',
        left: (c.x - bounds.x) / scale - w / 2 + 'px',
        top: (c.y - bounds.y) / scale - h / 2 + 'px',
        width: w + 'px',
        zIndex: `${z}`,
      });
      el.append(copy);
      return copy;
    }
    const gap = (a: DOMRect, b: DOMRect) => {
      const p = middle(a);
      const q = middle(b);
      return `translate(${(p.x - q.x) / scale}px,${(p.y - q.y) / scale}px)`;
    };
    /** The trick closes up on the winning card, then goes to its winner. */
    function sweep(to: DOMRect) {
      const lying = [...old].filter(
        ([key, p]) => p.onTable && !positions.has(key) && p.node.classList.contains('jdck-card'),
      );
      const won = lying.find(([, p]) => p.node.dataset.from === collect)?.[1];
      lying.forEach(([, p], i) => {
        const pile = gap((won ?? p).box, p.box);
        const copy = ghost(p.node, p.box, p.size.w, p.size.h, p === won ? 14 : 10 + i);
        const turn = p === won ? 0 : (i - 1.5) * 5;
        const flight = copy.animate(
          [
            { transform: 'none', easing: 'cubic-bezier(.3,0,.2,1)' },
            { transform: `${pile} rotate(${turn}deg)`, offset: 0.42 },
            {
              transform: `${pile} rotate(${turn}deg)`,
              offset: 0.5,
              easing: 'cubic-bezier(.5,0,.7,1)',
            },
            { opacity: 1, offset: 0.85 },
            { transform: `${gap(to, p.box)} scale(.3)`, opacity: 0 },
          ],
          { duration: 680, fill: 'forwards' },
        );
        flight.onfinish = flight.oncancel = () => copy.remove();
      });
    }
    /** A whole hand comes in card by card: from the dealer face down, or laid out by its owner. */
    function arrive(nodes: HTMLElement[], { dealer, seats }: Lively, dealing: boolean) {
      const hands = new Set(nodes.map((n) => n.closest<HTMLElement>('[data-hand]')));
      hands.forEach((h) => h?.setAttribute('data-arriving', 'true'));
      const play = () => {
        const place = new Map(
          [...el.querySelectorAll<HTMLElement>('[data-piece]:not(.jdck-card)')].map((n) => [
            n.dataset.piece!,
            n.getBoundingClientRect(),
          ]),
        );
        const back = el.querySelector<HTMLElement>('.jdck-blank .jdck-card');
        const step = 21;
        let size = el.clientHeight * 0.075;
        for (const hand of hands) {
          if (!hand?.isConnected) continue;
          hand.removeAttribute('data-arriving');
          const cards = [...hand.querySelectorAll<HTMLElement>('.jdck-card[data-piece]')];
          cards.forEach((node, i) => {
            const box = node.getBoundingClientRect();
            const w = node.offsetWidth;
            const h = node.offsetHeight;
            const from = place.get(dealing ? dealer : (node.dataset.from ?? ''));
            previous.current.set(node.dataset.piece!, {
              box,
              size: { w, h },
              node,
              onTable: !!node.closest('[data-drop]'),
              count: NaN,
            });
            if (!from) return;
            node.dataset.landing = 'true';
            let flight: Animation;
            if (dealing && back) {
              size = Math.max(size, w * 0.6);
              const delay = (i * seats.length + seats.length - 1) * step;
              const tilt =
                /rotate\(([-\d.]+)deg/.exec(
                  node.closest<HTMLElement>('.jdck-choice')?.style.transform ?? '',
                )?.[1] ?? 0;
              const copy = ghost(back, box, w, h, 10 + i);
              const lands = copy.animate(
                [
                  {
                    transform: `${gap(from, box)} scale(.45) rotate(-50deg)`,
                    opacity: 1,
                    easing: 'cubic-bezier(.2,.7,.3,1)',
                  },
                  { transform: `rotate(${tilt}deg)`, offset: 0.76, easing: 'ease-in' },
                  { transform: `rotate(${tilt}deg) scaleX(0)`, opacity: 1 },
                ],
                { duration: 460, delay, fill: 'both' },
              );
              if (delay) copy.style.visibility = 'hidden';
              setTimeout(() => (copy.style.visibility = ''), delay);
              lands.onfinish = lands.oncancel = () => copy.remove();
              flight = node.animate(
                [
                  { transform: 'scaleX(0)', opacity: 1 },
                  { transform: 'none', opacity: 1 },
                ],
                { duration: 150, delay: delay + 460, easing: 'ease-out' },
              );
              node.style.opacity = '0';
              setTimeout(() => (node.style.opacity = ''), delay + 460);
            } else
              flight = node.animate(
                [
                  { transform: `${gap(from, box)} scale(.3) rotate(-20deg)`, opacity: 0 },
                  { opacity: 1, offset: 0.3 },
                  { transform: 'none', opacity: 1 },
                ],
                {
                  duration: 420,
                  delay: i * 45,
                  easing: 'cubic-bezier(.22,1,.36,1)',
                  fill: 'backwards',
                },
              );
            flight.onfinish = flight.oncancel = () => {
              delete node.dataset.landing;
            };
          });
        }
        const start = place.get(dealer);
        if (!dealing || !back || !start) return;
        // Everyone else's cards go to their seats and out of sight.
        const mine = el.querySelector('.jdck-hand') ? seats.at(-1) : undefined;
        seats.forEach((id, s) => {
          const end = place.get(id);
          if (!end || id === dealer || id === mine) return;
          for (let i = 0; i < 13; i++) {
            const copy = ghost(back, end, size, size * 1.4, 9);
            const flight = copy.animate(
              [
                { transform: `${gap(start, end)} scale(.8) rotate(-40deg)`, opacity: 1 },
                { opacity: 1, offset: 0.75 },
                { transform: `scale(.55) rotate(${(i - 6) * 5}deg)`, opacity: 0 },
              ],
              {
                duration: 420,
                delay: (i * seats.length + s) * step,
                easing: 'cubic-bezier(.2,.7,.3,1)',
              },
            );
            copy.style.opacity = '0';
            flight.onfinish = flight.oncancel = () => copy.remove();
          }
        });
      };
      // A hand measures itself first, and may change its rows.
      requestAnimationFrame(() => requestAnimationFrame(play));
    }
    const to = collect && positions.get(collect)?.box;
    if (to && lively) sweep(to);
    else if (to)
      for (const [key, p] of old) {
        if (p.onTable && !positions.has(key) && p.node.classList.contains('jdck-card'))
          fly(p.node, p, to);
      }
    // Hidden draws use only a back and the public count change.
    const stock = old.get('stock');
    const back = stock?.node.querySelector<HTMLElement>('.jdck-card');
    if (stock && back)
      for (const [id, seat] of positions) {
        const before = old.get(id);
        if (before && id !== collect && seat.count > before.count)
          fly(
            back,
            { box: stock.box, size: { w: back.offsetWidth || stock.size.w, h: stock.size.h } },
            seat.box,
          );
      }
  }, [revision, collect]); // eslint-disable-line react-hooks/exhaustive-deps
  return root;
}
