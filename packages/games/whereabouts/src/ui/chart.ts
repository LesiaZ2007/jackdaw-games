import { seen, type Line, type Part } from '../coast';
import { HEIGHT, toMap, WIDTH } from '../geo';

/*
 * The chart, drawn on a canvas: a canvas is a picture, so it can be slid about and scaled without
 * the browser going over the coastline again. The colors come from whereabouts.css.
 */

export interface World {
  land: Line[];
  lakes: Line[];
  borders: Line[];
}

/** What a mapmaker puts in the empty seas, in map units. They fade as the map comes closer. */
const SEAS = [
  { art: 'rose', at: toMap({ lat: -33, lon: 84 }), w: 640, h: 658 },
  { art: 'ship', at: toMap({ lat: -30, lon: -17 }), w: 470, h: 341 },
  { art: 'serpent', at: toMap({ lat: -37, lon: -118 }), w: 700, h: 333 },
  { art: 'ship', at: toMap({ lat: 38, lon: -168 }), w: 400, h: 290 },
];
const GRID = [
  ...Array.from({ length: 24 }, (_, i) => `M${i * 300} 0V${HEIGHT}`),
  ...[-45, -30, -15, 0, 15, 30, 45, 60, 75].map(
    (lat) => `M0 ${toMap({ lat, lon: 0 }).y.toFixed(1)}H${WIDTH}`,
  ),
].join('');
/** Sailing lines, out from the compass rose. */
const WINDS = Array.from({ length: 16 }, (_, i) => {
  const a = (i * Math.PI) / 8;
  const { x, y } = SEAS[0]!.at;
  return `M${x} ${y}l${(3400 * Math.cos(a)).toFixed(0)} ${(3400 * Math.sin(a)).toFixed(0)}`;
}).join('');

const arts = new Map<string, Promise<HTMLImageElement | null>>();
function load(art: string) {
  let a = arts.get(art);
  if (!a) {
    const img = new Image();
    img.src = `/games/whereabouts/${art}.webp`;
    a = img.decode().then(
      () => img,
      () => {
        arts.delete(art);
        return null;
      },
    );
    arts.set(art, a);
  }
  return a;
}
const pictures = new Map<string, HTMLImageElement>();
/** Fetches the ships and the rest, and says when they can be drawn. */
export async function loadSeas(): Promise<void> {
  await Promise.all(
    SEAS.map(async ({ art }) => {
      const img = await load(art);
      if (img) pictures.set(art, img);
    }),
  );
}

/** No canvas has more pixels than this: a phone's memory is small. */
const MOST = 9e6;

/** Draws a part of the chart, `k` pixels to a map unit. The world goes on past its own ends. */
export function draw(canvas: HTMLCanvasElement, art: World, part: Part, k: number) {
  const [w, h] = [(part.x1 - part.x0) * k, (part.y1 - part.y0) * k];
  const map = canvas.closest<HTMLElement>('.wha-map');
  // The TV scales its whole page up, so a pixel there can be several of the screen's.
  const page = map?.offsetWidth ? map.getBoundingClientRect().width / map.offsetWidth : 1;
  const fine = Math.min((window.devicePixelRatio || 1) * page, Math.sqrt(MOST / (w * h)));
  canvas.width = Math.round(w * fine);
  canvas.height = Math.round(h * fine);
  const c = canvas.getContext('2d');
  if (!c) return;
  const css = getComputedStyle(canvas);
  const ink = (name: string) => css.getPropertyValue(`--wha-${name}`).trim();
  const z = k * fine;
  const pad = 6 / k;
  c.lineJoin = 'round';
  for (const by of [-WIDTH, 0, WIDTH]) {
    if (by >= part.x1 || by + WIDTH <= part.x0) continue;
    const here = {
      x0: part.x0 - by - pad,
      x1: part.x1 - by + pad,
      y0: part.y0 - pad,
      y1: part.y1 + pad,
    };
    c.setTransform(z, 0, 0, z, (by - part.x0) * z, -part.y0 * z);
    c.lineWidth = 1 / k;
    c.strokeStyle = ink('line');
    c.save();
    c.beginPath();
    c.rect(0, 0, WIDTH, HEIGHT);
    c.clip();
    c.stroke(new Path2D(WINDS));
    c.stroke(new Path2D(GRID));
    c.restore();
    c.globalAlpha = Math.max(0, Math.min(1, (1.5 - k) * 2)) * Number(ink('seas'));
    if (c.globalAlpha > 0)
      for (const { art, at, w, h } of SEAS) {
        const img = pictures.get(art);
        if (img) c.drawImage(img, at.x - w / 2, at.y - h / 2, w, h);
      }
    c.globalAlpha = 1;
    const land = new Path2D(seen(art.land, k, here));
    c.strokeStyle = ink('shoal');
    c.lineWidth = 5 / k;
    c.stroke(land);
    c.fillStyle = ink('land');
    c.fill(land);
    c.strokeStyle = ink('coast');
    c.lineWidth = 1 / k;
    c.stroke(land);
    c.fillStyle = ink('sea');
    c.fill(new Path2D(seen(art.lakes, k, here)));
    // Fainter than the coast: the land shows through.
    c.strokeStyle = ink('coast');
    c.globalAlpha = 0.42;
    c.stroke(new Path2D(seen(art.borders, k, here)));
    c.globalAlpha = 1;
  }
}
