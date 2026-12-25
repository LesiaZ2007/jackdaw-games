'use client';
import { useLayoutEffect, useRef, useState } from 'react';
import { label, type Code } from '..';
import { Card } from './card';

export function Hand({
  cards,
  legal,
  selected,
  onSelect,
  onPlay,
  from = 'stock',
  label: title = 'Your hand',
}: {
  cards: Code[];
  legal: Code[];
  selected: Code[];
  onSelect: (card: Code) => void;
  /** May return the move's promise: a dropped card then waits for it before sliding home. */
  onPlay: (card: Code, target?: string) => unknown;
  from?: string;
  /** Whose cards these are, for a screen reader. */
  label?: string;
}) {
  const root = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; id: number; moved: boolean } | null>(null);
  const [box, setBox] = useState({ w: 320, h: 200 });
  const [start, setStart] = useState(0);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setBox({ w: entry.contentRect.width, h: entry.contentRect.height });
    });
    observer.observe(root.current!);
    return () => observer.disconnect();
  }, []);
  const wide = box.w >= 720;
  const capacity = Math.max(1, Math.floor((box.w - (wide ? 26 : 0)) / 44));
  const pages = cards.length > capacity * 3;
  const perPage = pages
    ? Math.max(1, Math.floor((box.w - 88) / 44)) * 3
    : Math.max(cards.length, 1);
  const offset = Math.min(start, Math.max(0, cards.length - perPage));
  const shown = cards.slice(offset, offset + perPage);
  const rows = pages ? 3 : Math.max(1, Math.ceil(shown.length / capacity));
  const width = box.w - (pages ? 88 : 0) - (wide ? 26 : 0);
  const height = box.h - (wide ? 58 : 16);
  const longest = Math.max(1, Math.ceil(shown.length / rows));
  const size = Math.max(
    44,
    Math.min(
      wide ? 142 : 86,
      height / (1.4 + (rows - 1) * 1.05),
      (width / longest) * 1.4,
      width - 44 * (longest - 1),
    ),
  );
  return (
    <div className="jdck-hand" data-hand ref={root} aria-label={title}>
      {pages && (
        <button
          disabled={!offset}
          onClick={() => setStart(Math.max(0, offset - perPage))}
          aria-label="Previous cards"
        >
          ‹
        </button>
      )}
      <div className="jdck-rows">
        {Array.from({ length: rows }, (_, row) => {
          const items = shown.slice(
            Math.round((row * shown.length) / rows),
            Math.round(((row + 1) * shown.length) / rows),
          );
          const pitch = Math.min(size + 4, (width - size) / Math.max(1, items.length - 1));
          return (
            <div className="jdck-row" key={row}>
              {items.map((card, i) => {
                const selectedCard = selected.includes(card);
                const pos =
                  wide && rows === 1 && items.length > 1 ? (2 * i) / (items.length - 1) - 1 : 0;
                const enabled = legal.includes(card);
                return (
                  <button
                    key={card}
                    type="button"
                    className="jdck-choice"
                    aria-label={label(card)}
                    aria-pressed={selectedCard}
                    disabled={!enabled}
                    style={{
                      width: size,
                      marginLeft: i ? pitch - size : 0,
                      transform: `translateY(${pos * pos * 16}px) rotate(${pos * 7}deg)`,
                    }}
                    onPointerDown={(e) => {
                      if (!e.isPrimary || e.button !== 0) return;
                      drag.current = { x: e.clientX, y: e.clientY, id: e.pointerId, moved: false };
                      e.currentTarget.setPointerCapture(e.pointerId);
                    }}
                    onPointerMove={(e) => {
                      const d = drag.current;
                      if (!d || e.pointerId !== d.id || !e.currentTarget.hasPointerCapture(d.id))
                        return;
                      const x = e.clientX - d.x,
                        y = e.clientY - d.y;
                      if (Math.hypot(x, y) < 7 && !d.moved) return;
                      d.moved = true;
                      const button = e.currentTarget;
                      button.dataset.drag = 'true';
                      button.style.translate = x + 'px ' + y + 'px';
                    }}
                    onPointerCancel={(e) => {
                      drag.current = null;
                      delete e.currentTarget.dataset.drag;
                      e.currentTarget.style.translate = '';
                    }}
                    onPointerUp={(e) => {
                      const d = drag.current;
                      if (!d || d.id !== e.pointerId) return;
                      const button = e.currentTarget;
                      if (!d.moved) {
                        drag.current = null;
                        return;
                      }
                      const drop = document
                        .elementFromPoint(e.clientX, e.clientY)
                        ?.closest<HTMLElement>('[data-drop]');
                      const played = drop || e.clientY < d.y - 40;
                      const settle = () => {
                        delete button.dataset.drag;
                        button.style.translate = '';
                      };
                      if (!played) return settle();
                      // Hold it where it was dropped until the table takes it. If the table never
                      // does (a suit still to call, a refused move), it slides home.
                      button.dispatchEvent(new CustomEvent('jdck-drop', { bubbles: true }));
                      const sent = onPlay(card, drop?.dataset.drop);
                      setTimeout(() => void Promise.resolve(sent).finally(settle), 600);
                    }}
                    onClick={(e) => {
                      if (e.detail && drag.current?.moved) {
                        drag.current = null;
                        return;
                      }
                      if (selectedCard) onPlay(card);
                      else onSelect(card);
                    }}
                  >
                    <span className="jdck-lift">
                      <Card card={card} from={from} />
                    </span>
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
      {pages && (
        <button
          disabled={offset + perPage >= cards.length}
          onClick={() => setStart(offset + perPage)}
          aria-label="Next cards"
        >
          ›
        </button>
      )}
    </div>
  );
}
