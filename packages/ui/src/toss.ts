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
