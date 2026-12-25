'use client';

import { useEffect, useRef, type RefObject } from 'react';
import { SIZE, colOf, rowOf, type Color } from '../board';

interface ThreadProps {
  /** Ref to the `.jdduel-grid` element whose intersections align with our canvas. */
  gridRef: RefObject<HTMLDivElement | null>;
  /** Last move index and color, animated as a pearl dropping along Z. */
  lastMove?: { to: number; color: Color; seq: number };
  /** Active four-in-a-row threat lines drawn with a cinnabar silk thread. */
  threats: number[][];
  /** Winning line (5+ indices) threaded on a crimson silk cord and lifted off the tray. */
  winLine?: number[];
  /** Outcome for pause tableau motion. */
  outcome?: 'win' | 'loss' | 'draw';
  /** Trigger key for pulsing new threats or outcomes. */
  seq: number;
  /** Called once the drop animation completes so the DOM pearl shows cleanly. */
  onDropDone?: (seq: number) => void;
  /** Called once the winning/losing strand begins lifting off the tray. */
  onLiftChange?: (lifted: boolean) => void;
}

interface Box {
  width: number;
  height: number;
}

const DROP_MS = 340;
const THREAT_MS = 280;
const WIN_MS = 1600;
const LOSS_MS = 900;
const DRAW_MS = 700;

function reducedMotion(): boolean {
  return (
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function readVars(el: HTMLElement) {
  const cs = getComputedStyle(el);
  const v = (name: string, fallback: string) => cs.getPropertyValue(name).trim() || fallback;
  return {
    accent: v('--mark', '#8c3b32'),
    ink: v('--grid', '#3f3a34'),
    pearlDark: v('--pearl-dark', '#191c22'),
    pearlDarkRim: v('--pearl-dark-rim', '#343944'),
    pearlDarkShine: v('--pearl-dark-shine', '#5a6370'),
    pearlLight: v('--pearl-light', '#f3ede2'),
    pearlLightRim: v('--pearl-light-rim', '#8f8472'),
    pearlLightShine: v('--pearl-light-shine', '#ffffff'),
    shadow: v('--shadow', '#172122'),
  };
}

function drawPearl(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: Color,
  pal: ReturnType<typeof readVars>,
) {
  const fill = color === 1 ? pal.pearlDark : pal.pearlLight;
  const rim = color === 1 ? pal.pearlDarkRim : pal.pearlLightRim;
  const shine = color === 1 ? pal.pearlDarkShine : pal.pearlLightShine;

  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = Math.max(1.2, r * 0.12);
  ctx.strokeStyle = rim;
  ctx.stroke();

  // Flat crescent highlight (no gradient, no glow).
  ctx.beginPath();
  ctx.arc(x - r * 0.28, y - r * 0.28, r * 0.26, 0, Math.PI * 2);
  ctx.fillStyle = shine;
  ctx.globalAlpha = color === 1 ? 0.52 : 0.9;
  ctx.fill();
  ctx.restore();
}

export function Thread({
  gridRef,
  lastMove,
  threats,
  winLine,
  outcome,
  seq,
  onDropDone,
  onLiftChange,
}: ThreadProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const doneRef = useRef(onDropDone);
  const liftRef = useRef(onLiftChange);
  // Every poll and tap brings new objects for the same board. The motion starts over only when the
  // board itself moves on.
  const now = useRef({ lastMove, threats, winLine });
  const shown = useRef(seq);
  useEffect(() => {
    doneRef.current = onDropDone;
    liftRef.current = onLiftChange;
    now.current = { lastMove, threats, winLine };
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    const grid = gridRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !grid || !ctx) return;
    const { lastMove, threats, winLine } = now.current;
    const dropped = seq > shown.current;
    shown.current = seq;

    const reduce = reducedMotion();
    const hasDrop = dropped && !!lastMove && !outcome;
    const hasThreat = threats.length > 0 && !outcome;
    const duration = reduce
      ? 0
      : outcome === 'win'
        ? WIN_MS
        : outcome === 'loss'
          ? LOSS_MS
          : outcome === 'draw'
            ? DRAW_MS
            : Math.max(hasDrop ? DROP_MS : 0, hasThreat ? THREAT_MS : 0);

    let raf = 0;
    let notifiedLift = false;
    const started = performance.now();

    const cellCenter = (i: number, rect: Box, ox: number, oy: number) => {
      const cw = rect.width / SIZE;
      const ch = rect.height / SIZE;
      return {
        x: ox + (colOf(i) + 0.5) * cw,
        y: oy + (rowOf(i) + 0.5) * ch,
        r: Math.min(cw, ch) * 0.44,
        cw,
        ch,
      };
    };

    const drawFrame = (elapsed: number) => {
      // Laid-out sizes, not the ones on screen: the tray leans back and the canvas leans with it.
      const host = { width: canvas.offsetWidth, height: canvas.offsetHeight };
      const rect = { left: 0, top: 0, width: grid.clientWidth, height: grid.clientHeight };
      for (
        let el: HTMLElement | null = grid;
        el && el !== canvas.offsetParent;
        el = el.offsetParent as HTMLElement | null
      ) {
        rect.left += el.offsetLeft + el.clientLeft;
        rect.top += el.offsetTop + el.clientTop;
      }
      if (!host.width || !rect.width) return;

      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const pw = Math.round(host.width * dpr);
      const ph = Math.round(host.height * dpr);
      if (canvas.width !== pw || canvas.height !== ph) {
        canvas.width = pw;
        canvas.height = ph;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, host.width, host.height);

      const pal = readVars(grid);
      const ox = rect.left;
      const oy = rect.top;

      // 1. Threat-of-four cinnabar silk thread (draws once in 280 ms, settles flat).
      if (threats.length > 0 && !outcome) {
        const tp = reduce ? 1 : Math.min(1, elapsed / THREAT_MS);
        for (const line of threats) {
          if (line.length < 2) continue;
          const a = cellCenter(line[0]!, rect, ox, oy);
          const b = cellCenter(line[line.length - 1]!, rect, ox, oy);
          const ex = a.x + (b.x - a.x) * tp;
          const ey = a.y + (b.y - a.y) * tp;
          ctx.save();
          ctx.strokeStyle = pal.accent;
          ctx.lineWidth = Math.max(1.5, a.cw * 0.08);
          ctx.lineCap = 'round';
          ctx.globalAlpha = 0.85;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(ex, ey);
          ctx.stroke();
          ctx.restore();
        }
      }

      // 2. Pearl drop animation along Z (340 ms with 80 ms damped bounce).
      if (hasDrop && lastMove && !reduce && elapsed < DROP_MS) {
        const c = cellCenter(lastMove.to, rect, ox, oy);
        const dropEnd = DROP_MS - 80;
        let lift: number;
        let shadowScale: number;
        if (elapsed < dropEnd) {
          const p = elapsed / dropEnd;
          // Ease-in drop from 1.8x cell height down to 0.
          const eased = p * p;
          lift = (1 - eased) * c.ch * 1.8;
          shadowScale = 1.45 - eased * 0.45;
        } else {
          // 80 ms damped bounce after landing.
          const bp = (elapsed - dropEnd) / 80;
          lift = Math.sin(bp * Math.PI) * c.ch * 0.22 * (1 - bp * 0.6);
          shadowScale = 1 + (lift / c.ch) * 0.25;
        }

        // Expanding / contracting contact shadow beneath the dropping pearl.
        ctx.save();
        ctx.fillStyle = pal.shadow;
        ctx.globalAlpha = 0.34;
        ctx.beginPath();
        ctx.ellipse(
          c.x + lift * 0.14,
          c.y + c.r * 0.18 + lift * 0.12,
          c.r * 0.92 * shadowScale,
          c.r * 0.56 * shadowScale,
          0,
          0,
          Math.PI * 2,
        );
        ctx.fill();
        ctx.restore();

        drawPearl(ctx, c.x, c.y - lift, c.r * (1 + lift / (c.ch * 9)), lastMove.color, pal);
      }

      // 3. Draw outcome: two opposing loose cords laid parallel across the center.
      if (outcome === 'draw') {
        const p = reduce ? 1 : Math.min(1, elapsed / DRAW_MS);
        const eased = 1 - (1 - p) * (1 - p);
        const midX = ox + rect.width / 2;
        const midY = oy + rect.height / 2;
        const half = rect.width * 0.34 * eased;
        const gap = rect.height * 0.045;
        ctx.save();
        ctx.lineWidth = Math.max(2, rect.width * 0.008);
        ctx.lineCap = 'round';
        ctx.strokeStyle = pal.accent;
        ctx.beginPath();
        ctx.moveTo(midX - half, midY - gap);
        ctx.lineTo(midX + half, midY - gap);
        ctx.stroke();

        ctx.strokeStyle = pal.ink;
        ctx.beginPath();
        ctx.moveTo(midX - half, midY + gap);
        ctx.lineTo(midX + half, midY + gap);
        ctx.stroke();
        ctx.restore();
      }

      // 4. Win / Loss outcome: silk cord threads the five pearls, pulls taut, and lifts the strand.
      if ((outcome === 'win' || outcome === 'loss') && winLine && winLine.length >= 5) {
        const totalMs = outcome === 'win' ? WIN_MS : LOSS_MS;
        const threadEnd = Math.min(700, winLine.length * (outcome === 'win' ? 140 : 90));
        const tautEnd = threadEnd + (outcome === 'win' ? 200 : 120);
        const threadP = reduce ? 1 : Math.min(1, elapsed / threadEnd);
        const liftP = reduce
          ? 1
          : elapsed <= tautEnd
            ? 0
            : Math.min(1, (elapsed - tautEnd) / Math.max(1, totalMs - tautEnd));
        const easedLift = 1 - (1 - liftP) * (1 - liftP);

        const pts = winLine.map((i) => cellCenter(i, rect, ox, oy));
        const first = pts[0]!;
        const last = pts[pts.length - 1]!;
        const liftY = easedLift * first.ch * (outcome === 'win' ? 0.95 : 0.45);
        const winColor: Color = grid.dataset.winColor === '-1' ? -1 : 1;

        // Detached shadows left behind on the lacquer surface.
        if (liftP > 0) {
          ctx.save();
          ctx.fillStyle = pal.shadow;
          ctx.globalAlpha = 0.28 + easedLift * 0.14;
          for (const pt of pts) {
            ctx.beginPath();
            ctx.ellipse(
              pt.x + liftY * 0.2,
              pt.y + pt.r * 0.16 + liftY * 0.28,
              pt.r * 0.92,
              pt.r * 0.58,
              0,
              0,
              Math.PI * 2,
            );
            ctx.fill();
          }
          ctx.restore();
        }

        // Lifted pearls on the strand once threading finishes pulling taut.
        if (liftP > 0) {
          if (!notifiedLift) {
            notifiedLift = true;
            liftRef.current?.(true);
          }
          for (const pt of pts) {
            drawPearl(ctx, pt.x, pt.y - liftY, pt.r * (1 + easedLift * 0.08), winColor, pal);
          }
        }

        // Silk cord threading through all winning pearls.
        const endX = first.x + (last.x - first.x) * threadP;
        const endY = first.y + (last.y - first.y) * threadP;
        ctx.save();
        ctx.strokeStyle = pal.accent;
        ctx.lineWidth = Math.max(2.5, first.cw * 0.14);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(first.x, first.y - liftY);
        ctx.lineTo(endX, endY - liftY);
        ctx.stroke();

        // Small knot circles at each threaded pearl midpoint.
        ctx.fillStyle = pal.accent;
        const shown = Math.ceil(threadP * pts.length);
        for (let k = 0; k < Math.min(shown, pts.length); k++) {
          const pt = pts[k]!;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y - liftY, Math.max(2.5, pt.r * 0.22), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    };

    const tick = (now: number) => {
      const elapsed = now - started;
      drawFrame(elapsed);
      if (elapsed >= duration) {
        if (hasDrop && lastMove) doneRef.current?.(lastMove.seq);
        return;
      }
      raf = requestAnimationFrame(tick);
    };

    drawFrame(reduce ? duration : 0);
    if (reduce || duration === 0) {
      if (hasDrop && lastMove) doneRef.current?.(lastMove.seq);
    } else {
      raf = requestAnimationFrame(tick);
    }

    const onResize = () =>
      drawFrame(reduce ? duration : Math.min(duration, performance.now() - started));
    window.addEventListener('resize', onResize);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      if (notifiedLift) liftRef.current?.(false);
    };
  }, [gridRef, outcome, seq]);

  return <canvas ref={canvasRef} className="rnj-canvas" aria-hidden="true" />;
}
