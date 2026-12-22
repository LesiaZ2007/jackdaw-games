import { useLayoutEffect, useRef } from 'react';
interface Position {
  box: DOMRect;
  /** Size before any tilt: a turned card's box is wider than the card. */
  size: { w: number; h: number };
  node: HTMLElement;
  onTable: boolean;
  count: number;
}
/** Match card codes across renders. Seats and stock are fallback origins for hidden cards. */
export function useTravel(revision: string, collect?: string) {
  const root = useRef<HTMLDivElement>(null);
  const previous = useRef(new Map<string, Position>());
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
    function delta(a: DOMRect, b: DOMRect, grow = a.height / b.height || 1) {
      return `translate(${(a.x + a.width / 2 - b.x - b.width / 2) / scale}px,${(a.y + a.height / 2 - b.y - b.height / 2) / scale}px) scale(${Math.min(1.2, grow)})`;
    }
    for (const node of el.querySelectorAll<HTMLElement>('[data-piece]')) {
      const key = node.dataset.piece!;
      node.getAnimations().forEach((a) => a.cancel());
      const box = node.getBoundingClientRect();
      const onTable = !!node.closest('[data-drop]');
      const size = { w: node.offsetWidth, h: node.offsetHeight };
      positions.set(key, { box, size, node, onTable, count: Number(node.dataset.count) });
      if (!old.size || reduced || !node.classList.contains('jdck-card')) continue;
      const before = old.get(key);
      const seat = old.get(node.dataset.from ?? '');
      const origin = before?.box ?? seat?.box;
      const grow = (before ?? seat)?.size.h;
      if (
        origin &&
        (!before ||
          onTable !== before.onTable ||
          Math.hypot(origin.x - box.x, origin.y - box.y) > 1)
      ) {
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
    const to = collect && positions.get(collect)?.box;
    if (to)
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
  }, [revision, collect]);
  return root;
}
