'use client';

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { REEL, type Line, type Symbol } from '../rules';

const art = (s: Symbol) => `/games/slots/s-${s}.webp`;
/** The symbols that pass by, or sit above and below the line, are only for show. */
const passing = (pull: number, reel: number, i: number): Symbol =>
  REEL[(pull * 7 + reel * 11 + i * 5) % REEL.length]!;
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function Symbols({ line, dim }: { line: Line; dim?: boolean }) {
  return (
    <span className="slt-mini" data-dim={dim || undefined} aria-label={line.join(', ')} role="img">
      {line.map((s, i) => (
        <img key={i} src={art(s)} alt="" />
      ))}
    </span>
  );
}

/** How long each drum turns. The last one takes its time when the first two could pay. */
const TURN_MS = [1100, 1500, 1900] as const;
const HOPE_MS = 1300;
const hopeful = (l: Line | null) =>
  !!l && (l[0] === l[1] || l[0] === 'elephant' || l[1] === 'elephant');
export const spinMs = (line: Line | null | undefined) =>
  TURN_MS[2] + (hopeful(line ?? null) ? HOPE_MS : 0) + 80;

/** Ten faces to a drum. Each pull stops half a turn on from the last, plus whole turns. */
const FACES = 10;
const TURNS = [2, 3, 4] as const;

function Drum({ reel, line, last, pull }: { reel: number; line: Line; last: Line; pull: number }) {
  const front = (pull % 2) * 5;
  const slow = reel === 2 && pull > 0 && hopeful(line);
  const face = (i: number): Symbol => {
    // -2..2 from the front is this pull, the far side still shows the one before.
    const off = ((i - front + 15) % FACES) - 5;
    const mine = Math.abs(off) <= 2;
    const p = mine ? pull : pull - 1;
    const at = mine ? off : ((i - front + FACES) % FACES) - 5;
    return at === 0 ? (mine ? line : last)[reel]! : passing(Math.max(0, p), reel, at + 5);
  };
  return (
    <div className="slt-reel">
      <div
        className="slt-drum"
        style={
          {
            transform: `translateZ(calc(var(--rad) * -1)) rotateX(${pull * (180 + 360 * TURNS[reel]!)}deg)`,
            transitionDuration: `${TURN_MS[reel]! + (slow ? HOPE_MS : 0)}ms`,
          } as CSSProperties
        }
      >
        {Array.from({ length: FACES }, (_, i) => (
          <div
            key={i}
            className="slt-face"
            data-line={i === front || undefined}
            style={{ transform: `rotateX(${i * -36}deg) translateZ(var(--rad))` }}
          >
            <img src={art(face(i))} alt="" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** The same cut-out in shadow, again and again behind the real one, which gives it a side. */
function Thick({ src, className, layers }: { src: string; className: string; layers: number }) {
  return (
    <div className={`slt-thick ${className}`}>
      {Array.from({ length: layers }, (_, i) => (
        <img
          key={i}
          src={i < layers - 1 ? src.replace('.webp', '-side.webp') : src}
          alt=""
          style={{ transform: `translateZ(calc(var(--w) * ${((i * 0.1) / layers).toFixed(3)}))` }}
        />
      ))}
    </div>
  );
}

/** Coins from the elephant's trunk. They stay on the floor until the next pull. */
function Coins({ count }: { count: number }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const w = el.clientWidth;
    const still = calm();
    const runs = [...el.children].map((coin, i) => {
      const land = 0.02 + ((i * 37) % 89) / 100;
      const high = 0.2 + ((i * 53) % 40) / 100;
      const floor = 0.015 + ((i * 29) % 5) / 100;
      const at = (x: number, y: number, turn: number) =>
        `translate(${(x * w).toFixed(0)}px, ${(-y * w).toFixed(0)}px) rotateX(${turn}deg)`;
      const x0 = 0.17;
      const y0 = 0.12;
      const top = x0 + (land - x0) * 0.45;
      return coin.animate(
        [
          { transform: at(x0, y0, 0), opacity: 0, easing: 'cubic-bezier(.2,.7,.5,1)' },
          {
            transform: at(x0, y0, 0),
            opacity: 1,
            offset: 0.01,
            easing: 'cubic-bezier(.2,.7,.5,1)',
          },
          {
            transform: at(top, y0 + high, 400),
            offset: 0.42,
            easing: 'cubic-bezier(.5,0,.8,.4)',
          },
          { transform: at(land, floor, 780), offset: 0.8, easing: 'ease-out' },
          { transform: at(land + 0.012, floor + 0.035, 960), offset: 0.89, easing: 'ease-in' },
          { transform: at(land + 0.02, floor, 1140), opacity: 1 },
        ],
        { duration: still ? 1 : 1150, delay: still ? 0 : i * 48, fill: 'both' },
      );
    });
    return () => runs.forEach((r) => r.cancel());
  }, [count]);
  return (
    <div ref={box} className="slt-coins" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <i key={i} />
      ))}
    </div>
  );
}

/** The falcon's head on its arm. Drag it down, or tap it, to pull. */
function Lever({ pull, onPull }: { pull: number; onPull?: () => void }) {
  const arm = useRef<HTMLSpanElement>(null);
  const from = useRef<number | null>(null);
  const [down, setDown] = useState(0);
  const seen = useRef(pull);
  const swing = (start: number) => {
    if (calm()) return;
    arm.current?.animate(
      [
        { transform: `rotateX(${-start}deg)`, easing: 'ease-in' },
        { transform: 'rotateX(-105deg)', offset: 0.35, easing: 'cubic-bezier(.3,0,.3,1)' },
        { transform: 'rotateX(8deg)', offset: 0.8 },
        { transform: 'rotateX(0deg)' },
      ],
      { duration: 720 },
    );
  };
  // A pull from the button, or someone else's on a shared screen, moves it too.
  const own = useRef(false);
  useEffect(() => {
    if (seen.current === pull) return;
    seen.current = pull;
    if (!own.current) swing(0);
    own.current = false;
  }, [pull]);

  const go = (start: number) => {
    setDown(0);
    if (!onPull) return;
    own.current = true;
    swing(start);
    onPull();
  };
  const move = (e: PointerEvent) => {
    if (from.current === null) return;
    setDown(Math.max(0, Math.min(105, (e.clientY - from.current) * 1.1)));
  };
  const inner = (
    <>
      <span className="slt-hub" />
      <span ref={arm} className="slt-arm" style={{ transform: `rotateX(${-down}deg)` }}>
        <span className="slt-rod" />
        <img src={art('falcon')} alt="" draggable={false} />
      </span>
      <span className="slt-hub is-front" />
    </>
  );
  if (!onPull)
    return (
      <span className="slt-lever" aria-hidden="true">
        {inner}
      </span>
    );
  return (
    <button
      type="button"
      className="slt-lever"
      aria-label="Lever: tap it or drag it down"
      onPointerDown={(e) => {
        from.current = e.clientY;
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={move}
      onPointerCancel={() => {
        from.current = null;
        setDown(0);
      }}
      onPointerUp={() => {
        const at = down;
        from.current = null;
        // A tap, or a drag past halfway. Anything between lets go of it.
        if (at < 6 || at > 50) go(at);
        else setDown(0);
      }}
      onClick={(e) => {
        // Only the keyboard: a pointer has already pulled.
        if (e.detail === 0) go(0);
      }}
    >
      {inner}
    </button>
  );
}

/** The elephant clock with a drum behind each arch. A new `pull` sets them turning. */
export function Machine({
  line,
  pull,
  coins = 0,
  struck,
  onPull,
}: {
  line: Line | null;
  /** Counts pulls; the drums turn when it goes up. */
  pull: number;
  /** The drums have stopped on something that pays: how many coins to pour out. */
  coins?: number;
  /** The clock struck on this pull, which doubles it. */
  struck?: boolean;
  /** Set when the lever can be pulled from here. */
  onPull?: () => void;
}) {
  const now: Line = line ?? ['bird', 'elephant', 'dragon'];
  const [seen, setSeen] = useState({ pull, now, last: now });
  if (seen.pull !== pull) setSeen({ pull, now, last: seen.now });
  const last = seen.pull === pull ? seen.last : seen.now;

  const body = useRef<HTMLDivElement>(null);
  const first = useRef(pull);
  useEffect(() => {
    if (first.current === pull || calm()) return;
    first.current = pull;
    const run = body.current?.animate(
      [
        { transform: 'rotateX(-3deg) rotateY(-10deg)' },
        { transform: 'rotateX(0deg) rotateY(-5deg)', offset: 0.14 },
        { transform: 'rotateX(-4deg) rotateY(-13deg)', offset: 0.36 },
        { transform: 'rotateX(-3deg) rotateY(-9deg)', offset: 0.62 },
        { transform: 'rotateX(-3deg) rotateY(-10deg)' },
      ],
      { duration: 1500, easing: 'ease-in-out' },
    );
    return () => run?.cancel();
  }, [pull]);

  return (
    <div className="slt-machine" data-win={coins > 0 || undefined}>
      <div className="slt-wall" />
      <div className="slt-floor" />
      <div ref={body} className="slt-body">
        <div className="slt-ground" />
        <Thick className="slt-elephant" src="/games/slots/elephant.webp" layers={7} />
        <div
          className="slt-reels"
          role="img"
          aria-label={line ? `Reels: ${line.join(', ')}` : 'Reels'}
        >
          {now.map((_, r) => (
            <Drum key={r} reel={r} line={now} last={last} pull={pull} />
          ))}
        </div>
        <Thick className="slt-tower" src="/games/slots/tower.webp" layers={8} />
        <div className="slt-line" aria-hidden="true" />
        <div key={`b${pull}`} className="slt-bird" data-turn={pull || undefined}>
          <Thick className="" src={art('bird')} layers={4} />
        </div>
        <Lever pull={pull} onPull={onPull} />
      </div>
      {struck && coins > 0 && (
        <p key={`s${pull}`} className="slt-strike">
          <i />
          <b>Double</b>
        </p>
      )}
      {coins > 0 && <Coins key={`c${pull}`} count={coins} />}
    </div>
  );
}
