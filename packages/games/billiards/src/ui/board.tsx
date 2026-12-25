'use client';

import { useEffect, useRef, type PointerEventHandler, type ReactNode } from 'react';
import { EDGE, FULL_H, FULL_W, Stage, type Colors } from './stage';

const COLORS: (keyof Colors)[] = ['cloth', 'cushion', 'nose', 'shade', 'chalk', 'hole'];

/** The cue, tip at the left: ash with an ebony butt inlaid with brass and pewter. */
const CUE = (
  <svg className="blr-cue__art" viewBox="0 0 1300 30" aria-hidden="true">
    <path className="blr-cue__shaft" d="M18 10 L820 5.5 V24.5 L18 20Z" />
    <path className="blr-cue__butt" d="M780 15 L900 5 L1290 2 Q1300 15 1290 28 L900 25Z" />
    <path className="blr-cue__brass" d="M900 5 h9 v20 h-9z M1210 2.6 h9 v24.8 h-9z" />
    <path
      className="blr-cue__brass"
      d="M940 15 l45 -7 45 7 -45 7z M1040 15 l45 -7 45 7 -45 7z M1140 15 l28 -7 28 7 -28 7z"
    />
    <path className="blr-cue__pewter" d="M973 15 l12 -4 12 4 -12 4z M1073 15 l12 -4 12 4 -12 4z" />
    <path className="blr-cue__ferrule" d="M5 10 H20 V20 H5Z" />
    <path className="blr-cue__tip" d="M0 11 Q0 10 5 10 V20 Q0 20 0 19Z" />
  </svg>
);

/**
 * The table, as big as fits its box: standing up where the box is tall, lying across where it's
 * wide. The frame is a picture; the cloth and balls are one canvas under it.
 */
export function Board({
  look,
  label,
  onStage,
  children,
  ...on
}: {
  look: string;
  label: string;
  onStage: (stage: Stage | null) => void;
  children?: ReactNode;
  onPointerDown?: PointerEventHandler<HTMLDivElement>;
  onPointerMove?: PointerEventHandler<HTMLDivElement>;
  onPointerUp?: PointerEventHandler<HTMLDivElement>;
  onPointerCancel?: PointerEventHandler<HTMLDivElement>;
}) {
  const room = useRef<HTMLDivElement>(null);
  const table = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const cue = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage | null>(null);

  useEffect(() => {
    const s = new Stage(canvas.current!, cue.current!);
    s.quiet = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    stage.current = s;
    const fit = () => {
      // A resize can still be on its way when the screen has just gone.
      if (!room.current || !table.current) return;
      const w = room.current.clientWidth;
      const h = room.current.clientHeight;
      if (!w || !h) return;
      // It doesn't turn over for a line of text more or less.
      const upright = s.upright ? h > w * 0.88 : h > w;
      const ratio = upright ? FULL_H / FULL_W : FULL_W / FULL_H;
      const width = Math.floor(Math.min(w, h * ratio));
      const el = table.current;
      el.style.width = `${width}px`;
      el.style.height = `${width / ratio}px`;
      el.dataset.upright = String(upright);
      // Drawn at the size it's seen: a TV's stage is scaled to its window.
      const seen = room.current.getBoundingClientRect().width / w || 1;
      s.resize(width, upright, Math.min(3, Math.max(1, devicePixelRatio * seen)));
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(room.current!);
    window.addEventListener('resize', fit);
    onStage(s);
    return () => {
      watch.disconnect();
      window.removeEventListener('resize', fit);
      s.destroy();
      stage.current = null;
      onStage(null);
    };
  }, [onStage]);

  // The canvas takes its colors and its numerals from the stylesheet.
  useEffect(() => {
    let live = true;
    const read = () => {
      if (!live || !canvas.current) return;
      const css = getComputedStyle(canvas.current);
      const c = Object.fromEntries(
        COLORS.map((k) => [k, css.getPropertyValue(`--blr-${k}`).trim()]),
      ) as unknown as Colors;
      stage.current?.setColors({ ...c, font: css.fontFamily });
    };
    read();
    void document.fonts?.ready.then(read);
    return () => {
      live = false;
    };
  }, [look]);

  return (
    <div className="blr-room" ref={room} {...on} onContextMenu={(e) => e.preventDefault()}>
      <div className="blr-table" ref={table} style={{ '--edge': EDGE / FULL_W } as object}>
        <canvas ref={canvas} role="img" aria-label={label} />
        <span className="blr-frame" aria-hidden="true" />
        <div className="blr-cue" ref={cue} aria-hidden="true">
          {CUE}
        </div>
        {children}
      </div>
    </div>
  );
}
