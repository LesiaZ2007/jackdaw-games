'use client';

import { useTheme, type ScreenPlayer } from '@jackdaw/ui';
import { useEffect, useRef } from 'react';
import type { MahjongTableView } from '../rules';
import { tileKind, tileName } from '../tiles';
import { aim, drawGround, drawScene, poseAt, type Art, type Camera, type Look } from './draw';
import { dealMoves, movesBetween, sceneOf, type Move, type Piece } from './scene';

const loaded = new Map<string, Promise<HTMLImageElement>>();
const load = (src: string) => {
  let p = loaded.get(src);
  if (!p) {
    const img = new Image();
    img.src = src;
    p = img.decode().then(() => img);
    loaded.set(src, p);
    p.catch(() => loaded.delete(src));
  }
  return p;
};
const canvasOf = (w: number, h: number) => {
  const el = document.createElement('canvas');
  [el.width, el.height] = [w, h];
  return el;
};

/** The tabletop seen from straight above: old lacquer, or cloud silk in a walnut frame. */
function tabletop(img: HTMLImageElement, look: Look, dark: boolean) {
  const n = 1024;
  const el = canvasOf(n, n);
  const g = el.getContext('2d')!;
  g.drawImage(img, 0, 0, n, n);
  if (dark) {
    // Quiet the leaves under the tiles; the rim stays as it is.
    g.fillStyle = look.frameDeep;
    g.globalAlpha = 0.5;
    g.fillRect(n * 0.075, n * 0.075, n * 0.85, n * 0.85);
    return el;
  }
  const rim = n * 0.034;
  g.strokeStyle = look.frame;
  g.lineWidth = rim * 2;
  g.strokeRect(0, 0, n, n);
  g.strokeStyle = look.inlay;
  g.lineWidth = 2;
  g.strokeRect(rim * 0.45, rim * 0.45, n - rim * 0.9, n - rim * 0.9);
  g.strokeRect(rim + 2, rim + 2, n - rim * 2 - 4, n - rim * 2 - 4);
  return el;
}

function lookOf(el: HTMLElement): Look {
  const css = getComputedStyle(el);
  const get = (name: string) => css.getPropertyValue(name).trim();
  return {
    bone: get('--mj-bone'),
    boneSide: get('--mj-bone-side'),
    boneDeep: get('--mj-bone-edge'),
    jade: get('--mj-bamboo-face'),
    jadeSide: get('--mj-bamboo'),
    jadeDeep: get('--mj-bamboo-edge'),
    line: get('--mj-tile-line'),
    frame: get('--mj-frame'),
    frameDeep: get('--mj-frame-edge'),
    inlay: get('--mj-frame-inlay'),
    seal: get('--mj-seal'),
    text: get('--mj-inlay-text'),
    shadow: get('--mj-shadow'),
    font: css.fontFamily,
  };
}

/**
 * The table, drawn in perspective: everyone's tiles, the wall, what's been thrown away, and the
 * newest tile standing in the middle. Each change of the table is played out: a drawn tile leaves
 * the wall, a thrown one tumbles into the middle, and a taken one flies to its new set. Nothing
 * is redrawn while the table is still.
 */
export function Table({
  v,
  players,
  bottom,
  own = false,
}: {
  v: MahjongTableView;
  players: readonly ScreenPlayer[];
  /** Whose seat is nearest: yours on your own screen. */
  bottom: number;
  /** Your own hand is under the table, so it isn't drawn on it. */
  own?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const theme = useTheme();
  const show = useRef<(v: MahjongTableView) => void>(null);
  const latest = useRef(v);
  useEffect(() => {
    latest.current = v;
    show.current?.(v);
  }, [v]);

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d')!;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    let art: Art | null = null;
    let look = lookOf(canvas);
    let cam: Camera | null = null;
    let under: HTMLCanvasElement | null = null;
    let table: MahjongTableView | null = null;
    let moves: (Move & { at: number })[] = [];
    let frame = 0;
    let gone = false;

    const paint = (now: number) => {
      frame = 0;
      if (!art || !cam || !under || !table) return;
      const scene = sceneOf(table, bottom, own);
      moves = moves.filter((m) => now < m.at + m.delay + m.ms);
      const flying = new Map(moves.map((m) => [m.piece.id, m]));
      const pieces: Piece[] = scene.pieces.map((p) => {
        const m = flying.get(p.id);
        flying.delete(p.id);
        return m ? { ...p, ...poseAt(m, now - m.at), kind: p.kind, id: p.id } : p;
      });
      for (const m of flying.values())
        pieces.push({ ...m.piece, ...poseAt(m, now - m.at), id: m.piece.id, kind: m.piece.kind });
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(under, 0, 0);
      drawScene(ctx, cam, look, art, pieces, table, bottom, scene.newest);
      if (moves.length) frame = requestAnimationFrame(paint);
    };
    const wake = () => {
      if (!frame) frame = requestAnimationFrame(paint);
    };

    const size = () => {
      const box = canvas.getBoundingClientRect();
      if (!box.width || !art) return;
      const dpr = Math.min(2.5, devicePixelRatio || 1);
      // The TV stage is scaled as a whole, so ask how big it really is on screen.
      const [w, h] = [Math.round(box.width * dpr), Math.round(box.height * dpr)];
      [canvas.width, canvas.height] = [w, h];
      cam = aim(w, h);
      under = canvasOf(w, h);
      drawGround(under.getContext('2d')!, cam, look, art.ground as HTMLCanvasElement);
      wake();
    };

    show.current = (next) => {
      const was = table;
      table = next;
      if (!art) return;
      if (was !== next && !still.matches) {
        const now = performance.now();
        const fresh = was
          ? movesBetween(was, next, bottom, own)
          : next.phase === 'play' &&
              Object.values(next.discards).every((d) => !d.length) &&
              Object.values(next.melds).every((m) => !m.length)
            ? dealMoves(next, bottom, own)
            : [];
        // A tile caught mid-flight carries on from where it is.
        const flying = new Map(moves.map((m) => [m.piece.id, m]));
        for (const m of fresh) {
          const before = flying.get(m.piece.id);
          flying.set(m.piece.id, {
            ...m,
            from: before ? { ...m.from, ...poseAt(before, now - before.at) } : m.from,
            at: now,
          });
        }
        moves = [...flying.values()];
      } else if (still.matches) moves = [];
      wake();
    };

    void Promise.all([
      load('/games/mahjong/tiles.webp'),
      load(`/games/mahjong/${theme === 'dark' ? 'tray' : 'silk'}.webp`),
      document.fonts?.ready,
    ]).then(
      ([tiles, top]) => {
        if (gone) return;
        look = lookOf(canvas);
        const smaller = [2, 4].map((by) => {
          const el = canvasOf(1080 / by, 640 / by);
          const g = el.getContext('2d')!;
          g.imageSmoothingQuality = 'high';
          g.drawImage(tiles, 0, 0, el.width, el.height);
          return el;
        });
        art = { tiles: [tiles, ...smaller], ground: tabletop(top, look, theme === 'dark') };
        size();
        show.current?.(latest.current);
      },
      () => {},
    );
    const watch = new ResizeObserver(size);
    watch.observe(canvas);
    return () => {
      gone = true;
      watch.disconnect();
      cancelAnimationFrame(frame);
      show.current = null;
    };
  }, [bottom, own, theme]);

  const newest = v.lastDiscard;
  const by = newest && (players.find((p) => p.id === newest.by)?.name ?? 'Player');
  const label = `${v.wallLeft} tiles left. ${newest ? `${by} threw away the ${tileName(tileKind(newest.tile))}.` : 'Nothing thrown away yet.'}`;
  return <canvas ref={ref} className="mjong-t" role="img" aria-label={label} />;
}
