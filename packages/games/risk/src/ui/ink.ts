/*
 * The lands' inks on a canvas. A browser goes over strokes and clipped edges again and again while
 * a drawing slides about; a canvas is a picture, so it's inked once and then only moved. What to
 * ink, and in which colors, is read from the board's own svg (every `rk-ink` in it, which is laid
 * out but never shown), so risk.css stays the one place that says how the map looks.
 */
import { simpleView } from '@jackdaw/ui';
import type { Sheet } from './camera';

/** No canvas has more pixels than this: a phone's memory is small. */
const MOST = 9e6;

const shapes = new Map<string, Path2D>();
const shape = (d: string) => {
  let p = shapes.get(d);
  if (!p) shapes.set(d, (p = new Path2D(d)));
  return p;
};
/** `color(srgb …)`, which color-mix() comes out as, isn't known to every canvas. */
export function plain(color: string): string {
  const m = /^color\(srgb ([\d.e-]+) ([\d.e-]+) ([\d.e-]+)(?: \/ ([\d.e-]+))?\)$/.exec(color);
  if (!m) return color;
  const [r, g, b] = [m[1], m[2], m[3]].map((v) => Math.round(Number(v) * 255));
  return `rgba(${r}, ${g}, ${b}, ${m[4] ?? 1})`;
}

/** How many canvas pixels there are to one of the sheet's. */
export function fineness(w: number, h: number, dots: number): number {
  return Math.min(dots, Math.sqrt(MOST / (w * h)));
}

export function ink(canvas: HTMLCanvasElement, svg: SVGSVGElement, { x0, y0, x1, y1, px }: Sheet) {
  const [w, h] = [(x1 - x0) * px, (y1 - y0) * px];
  // The TV scales its whole page up, so a pixel there can be several of the screen's.
  const view = canvas.closest('.rk-view') as HTMLElement | null;
  const page = view?.offsetWidth ? view.getBoundingClientRect().width / view.offsetWidth : 1;
  const dots = (window.devicePixelRatio || 1) * page;
  const fine = fineness(w, h, simpleView() ? Math.min(1.25, dots) : dots);
  canvas.width = Math.round(w * fine);
  canvas.height = Math.round(h * fine);
  const c = canvas.getContext('2d');
  if (!c) return;
  const k = px * fine;
  c.setTransform(k, 0, 0, k, -x0 * k, -y0 * k);
  for (const el of svg.querySelectorAll<SVGPathElement | SVGLineElement>('.rk-ink')) {
    const s = getComputedStyle(el);
    const d =
      el instanceof SVGLineElement
        ? `M${el.x1.baseVal.value} ${el.y1.baseVal.value}L${el.x2.baseVal.value} ${el.y2.baseVal.value}`
        : el.getAttribute('d')!;
    const p = shape(d);
    c.save();
    if (el.dataset.clip) c.clip(shape(el.dataset.clip));
    if (s.transform && s.transform !== 'none') {
      const m = new DOMMatrix(s.transform);
      c.translate(m.e, m.f);
    }
    if (s.fill !== 'none') {
      c.globalAlpha = Number(s.fillOpacity) || 0;
      c.fillStyle = plain(s.fill);
      c.fill(p);
    }
    if (s.stroke !== 'none') {
      c.globalAlpha = Number(s.strokeOpacity) || 0;
      c.strokeStyle = plain(s.stroke);
      c.lineWidth = parseFloat(s.strokeWidth);
      c.lineJoin = s.strokeLinejoin as CanvasLineJoin;
      c.setLineDash(
        s.strokeDasharray === 'none' ? [] : s.strokeDasharray.split(/[\s,]+/).map(parseFloat),
      );
      c.stroke(p);
    }
    c.restore();
  }
}

/** Calls back when the page goes from day to night or back. */
export function onLight(changed: () => void): () => void {
  const seen = new MutationObserver(changed);
  seen.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  const night = window.matchMedia('(prefers-color-scheme: dark)');
  night.addEventListener('change', changed);
  return () => {
    seen.disconnect();
    night.removeEventListener('change', changed);
  };
}
