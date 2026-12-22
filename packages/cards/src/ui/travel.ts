import { useLayoutEffect, useRef } from 'react';
interface Position {
  box: DOMRect;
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
    observer.observe(root.current!);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    const el = root.current!;
    const old = previous.current;
    const positions = new Map<string, Position>();
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const scale = el.getBoundingClientRect().width / el.offsetWidth || 1;
    const timing = { duration: 320, easing: 'cubic-bezier(.22,1,.36,1)' };
    function delta(a: DOMRect, b: DOMRect) {
      return `translate(${(a.x + a.width / 2 - b.x - b.width / 2) / scale}px,${(a.y + a.height / 2 - b.y - b.height / 2) / scale}px) scale(${Math.min(1.2, a.height / b.height || 1)})`;
    }
    for (const node of el.querySelectorAll<HTMLElement>('[data-piece]')) {
      const key = node.dataset.piece!;
      node.getAnimations().forEach((a) => a.cancel());
      const box = node.getBoundingClientRect();
      const onTable = !!node.closest('[data-drop]');
      positions.set(key, { box, node, onTable, count: Number(node.dataset.count) });
      if (!old.size || reduced || !node.classList.contains('jdck-card')) continue;
      const before = old.get(key);
      const origin = before?.box ?? old.get(node.dataset.from ?? '')?.box;
      if (
        origin &&
        (!before ||
          onTable !== before.onTable ||
          Math.hypot(origin.x - box.x, origin.y - box.y) > 1)
      ) {
        node.animate(
          [
            { transform: delta(origin, box), opacity: 0.75 },
            { transform: 'none', opacity: 1 },
          ],
          timing,
        );
      }
    }
    previous.current = positions;
    if (reduced) return;
    const bounds = el.getBoundingClientRect();
    function fly(node: HTMLElement, box: DOMRect, to: DOMRect) {
      const ghost = node.cloneNode(true) as HTMLElement;
      ghost.removeAttribute('data-piece');
      ghost.setAttribute('aria-hidden', 'true');
      Object.assign(ghost.style, {
        position: 'absolute',
        pointerEvents: 'none',
        left: (box.x - bounds.x) / scale + 'px',
        top: (box.y - bounds.y) / scale + 'px',
        width: box.width / scale + 'px',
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
      for (const [key, { box, node, onTable }] of old) {
        if (onTable && !positions.has(key) && node.classList.contains('jdck-card'))
          fly(node, box, to);
      }
    // Hidden draws use only a back and the public count change.
    const stock = old.get('stock');
    const back = stock?.node.querySelector<HTMLElement>('.jdck-card');
    if (stock && back)
      for (const [id, seat] of positions) {
        const before = old.get(id);
        if (before && id !== collect && seat.count > before.count) fly(back, stock.box, seat.box);
      }
  }, [revision, collect]);
  return root;
}
