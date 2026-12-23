'use client';

import { useEffect, useRef, type RefObject } from 'react';
import { flightMs, legs, SETTLE_MS } from '../flight';
import type { StarsMove } from '../rules';
import { stoneOf } from './stones';

/** The stone's picture is this many pixels across while it rolls. */
const N = 112;
const TURN = Math.PI * 2;

type Pixels = Uint8ClampedArray;

/** The painted glint, up and to the left. It stays where the light is while the stone turns. */
const glint = (x: number, y: number) => {
  const [dx, dy] = [x + 0.52, y + 0.63];
  // Along and across its slant.
  const [a, b] = [dx * 0.68 - dy * 0.73, dx * 0.73 + dy * 0.68];
  return Math.min(1, Math.max(0, 1.6 - Math.hypot(a / 0.21, b / 0.13)));
};
/** Darker toward the edge, as the pictures are. */
const shade = (r2: number) => 1 - 0.34 * r2 * r2;

/**
 * Turns the flat picture of a stone as if it were the ball it shows: every pixel looks up where
 * on the sphere it came from. After a whole turn it's the picture again exactly, so nothing
 * jumps when the still stone takes over.
 */
function turned(src: Pixels, out: Pixels, angle: number, dx: number, dy: number) {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const k = (j * N + i) * 4;
      const x = ((i + 0.5) / N) * 2 - 1;
      const y = ((j + 0.5) / N) * 2 - 1;
      const r2 = x * x + y * y;
      if (r2 > 0.9) {
        // The inked rim doesn't turn.
        for (let c = 0; c < 4; c++) out[k + c] = src[k + c]!;
        continue;
      }
      const z = Math.sqrt(1 - r2);
      const along = x * dx + y * dy;
      const from = along * cos - z * sin;
      let u = x + (from - along) * dx;
      let v = y + (from - along) * dy;
      const s2 = u * u + v * v;
      if (s2 > 0.88) {
        // Past the edge of the picture, fold back in rather than smear the edge.
        const s = (2 * Math.sqrt(0.88) - Math.sqrt(s2)) / Math.sqrt(s2);
        u *= s;
        v *= s;
      }
      // The glint isn't part of the stone, so borrow the far side's grain there.
      if (glint(u, v) > 0) {
        u = -u;
        v = -v;
      }
      const p = (Math.floor(((v + 1) / 2) * N) * N + Math.floor(((u + 1) / 2) * N)) * 4;
      const light = shade(r2) / shade(Math.min(0.88, s2));
      const g = glint(x, y);
      for (let c = 0; c < 3; c++) out[k + c] = src[p + c]! * light * (1 - g) + src[k + c]! * g;
      out[k + 3] = 255;
    }
}

/**
 * The last move, played out over the board: the stone rolls a step, or leaps over each stone in
 * its way with its shadow falling behind, and squashes a little as it lands.
 */
export function Flight({
  move,
  board,
  radius,
  onDone,
}: {
  move: StarsMove;
  board: RefObject<SVGSVGElement | null>;
  radius: number;
  onDone: () => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });

  useEffect(() => {
    const canvas = ref.current;
    const svg = board.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !svg || !ctx) return done.current();
    const plan = legs(move.path);
    const total = flightMs(move.path);
    const accent = getComputedStyle(svg).getPropertyValue('--strmq-accent');
    const ball = document.createElement('canvas');
    ball.width = ball.height = N;
    const bctx = ball.getContext('2d', { willReadFrequently: true })!;
    let src: Pixels | null = null;
    let frame = 0;
    let began = 0;
    const ducks: Animation[] = [];

    const draw = (t: number) => {
      const box = canvas.getBoundingClientRect();
      const m = svg.getScreenCTM();
      if (!m || !box.width) return;
      const dpr = Math.min(2, devicePixelRatio || 1);
      const [w, h] = [Math.round(box.width * dpr), Math.round(box.height * dpr)];
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      // From here on, one unit is the gap between two holes.
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.setTransform(m.a * dpr, 0, 0, m.d * dpr, (m.e - box.left) * dpr, (m.f - box.top) * dpr);

      const at = Math.max(0, plan.filter((l) => t >= l.start).length - 1);
      const leg = plan[at]!;
      const raw = Math.max(0, (t - leg.start) / leg.ms);
      const p = Math.min(1, raw);
      const [dx, dy] = [leg.to.x - leg.from.x, leg.to.y - leg.from.y];
      const len = Math.hypot(dx, dy);
      // A hop crosses at a steady pace while gravity does the rest; a roll starts and stops gently.
      const go = leg.hop ? p : p * p * (3 - 2 * p);
      let up = leg.hop ? 4 * p * (1 - p) : 0;
      // Contact: squashed for a moment, and one small bounce to finish.
      let squash = 0;
      const after = t - leg.start - leg.ms;
      if (leg.hop && after >= 0) {
        const rest = at === plan.length - 1 ? SETTLE_MS : 70;
        const q = Math.min(1, after / rest);
        squash = Math.sin(Math.min(1, q * (rest > 100 ? 2.4 : 1)) * Math.PI) * 0.2;
        if (rest > 100 && q > 0.42) up = Math.sin(((q - 0.42) / 0.58) * Math.PI) * 0.09;
      }
      const x = leg.from.x + dx * go;
      const y = leg.from.y + dy * go;

      // A ring spreads from each hole it touches down in.
      for (const l of plan) {
        const q = (t - l.start - l.ms) / 380;
        if (!l.hop || q <= 0 || q >= 1) continue;
        ctx.globalAlpha = (1 - q) * 0.8;
        ctx.strokeStyle = accent;
        ctx.lineWidth = 0.09 * (1 - q) + 0.02;
        ctx.beginPath();
        ctx.arc(l.to.x, l.to.y, radius + 0.42 * (1 - (1 - q) ** 2), 0, TURN);
        ctx.stroke();
      }

      // The light is up and to the left, so the higher it goes the further its shadow slides.
      ctx.globalAlpha = 0.52 - 0.2 * up;
      ctx.fillStyle = '#1d120c';
      ctx.beginPath();
      ctx.ellipse(
        x + 0.05 + 0.34 * up,
        y + 0.08 + 0.36 * up,
        radius * (0.98 + 0.12 * up),
        radius * (0.9 + 0.1 * up),
        0,
        0,
        TURN,
      );
      ctx.fill();
      ctx.globalAlpha = 1;

      if (!src) return;
      const image = bctx.createImageData(N, N);
      turned(src, image.data, go * TURN, dx / len, dy / len);
      bctx.putImageData(image, 0, 0);
      const r = radius * (1 + 0.5 * up);
      const [rx, ry] = [r * (1 + squash * 0.6), r * (1 - squash)];
      ctx.drawImage(ball, x - rx, y - 0.85 * up + (r - ry) - ry, rx * 2, ry * 2);
    };

    const tick = (now: number) => {
      const t = now - began;
      if (t >= total) return done.current();
      draw(t);
      frame = requestAnimationFrame(tick);
    };
    const begin = () => {
      began = performance.now();
      for (const l of plan) {
        const stone =
          l.over === null ? null : svg.querySelector(`[data-hole="${l.over}"] .strmq-stone`);
        if (!stone) continue;
        // The one underneath ducks.
        ducks.push(
          stone.animate(
            [
              { transform: 'none' },
              { transform: 'translate(0, 0.05px) scale(1.08, 0.82)', offset: 0.45 },
              { transform: 'translate(0, -0.03px) scale(0.97, 1.05)', offset: 0.75 },
              { transform: 'none' },
            ],
            { delay: l.start + l.ms * 0.18, duration: l.ms * 0.95, easing: 'ease-out' },
          ),
        );
      }
      frame = requestAnimationFrame(tick);
    };

    // It waits in its old hole until its picture is ready and the board is on screen (the
    // results play the winning move once you scroll to it).
    let seen = false;
    const ready = () => {
      if (!src || !seen || began) return;
      watch.disconnect();
      begin();
    };
    const watch = new IntersectionObserver(
      ([e]) => {
        seen = e!.isIntersecting;
        ready();
      },
      { threshold: 0.75 },
    );
    const img = new Image();
    img.onload = () => {
      bctx.drawImage(img, 0, 0, N, N);
      src = bctx.getImageData(0, 0, N, N).data;
      draw(0);
      ready();
    };
    img.onerror = () => done.current();
    img.src = stoneOf(move.seat).src;
    watch.observe(canvas);
    return () => {
      img.onload = img.onerror = null;
      watch.disconnect();
      cancelAnimationFrame(frame);
      ducks.forEach((a) => a.cancel());
    };
  }, [move, board, radius]);

  return <canvas ref={ref} className="strmq-flight" aria-hidden="true" />;
}
