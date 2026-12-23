import type { Card } from '../rules';

/** Codenames' own marks, in the house line style (rounded 3–3.5px strokes in currentColor). */
const line = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 3.2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

/** An agent: a brimmed hat over a turned-up collar. */
function Agent() {
  return (
    <g {...line}>
      <path d="M14 27h36" />
      <path d="M20 27c0-8 4-13 12-13s12 5 12 13" />
      <path d="M22 22h20" strokeWidth="2.4" />
      <path d="M24 33c2 5 5 7 8 7s6-2 8-7" />
      <path d="M12 56c1-8 6-13 14-14l6 7 6-7c8 1 13 6 14 14" />
      <path d="M26 42l-3 7M38 42l3 7" strokeWidth="2.4" />
    </g>
  );
}

/** A bystander: a plain figure under an umbrella. */
function Bystander() {
  return (
    <g {...line}>
      <path d="M12 26c3-9 11-14 20-14s17 5 20 14c-3-2-6-2-9 0-3-2-7-2-11 0-4-2-8-2-11 0-3-2-6-2-9 0z" />
      <path d="M32 26v20c0 3-2 5-5 5" />
      <circle cx="24" cy="38" r="4" strokeWidth="2.6" />
      <path d="M17 56c1-5 4-8 7-8s6 3 7 8" strokeWidth="2.6" />
    </g>
  );
}

/** The assassin: crosshairs. */
function Assassin() {
  return (
    <g {...line}>
      <circle cx="32" cy="32" r="17" />
      <circle cx="32" cy="32" r="6" strokeWidth="2.6" />
      <path d="M32 7v12M32 45v12M7 32h12M45 32h12" />
    </g>
  );
}

/** The mark stamped on a revealed card (or drawn small on a spymaster's key). */
export function CardMark({ card, size = 40 }: { card: Card; size?: number | string }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true">
      {card === 'assassin' ? <Assassin /> : card === 'bystander' ? <Bystander /> : <Agent />}
    </svg>
  );
}

/** A spymaster's magnifying glass, for their slot in the lobby and their badge in play. */
export function Lens({ size = 22 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <circle cx="10" cy="10" r="6" fill="none" stroke="currentColor" strokeWidth="2.2" />
      <path d="M14.5 14.5L20 20" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

/** What a seal carries: a crown for Red, a drop for Blue, a dot for a bystander, a cross for the assassin. */
function Device({ card }: { card: Card }) {
  switch (card) {
    case 'red':
      return <path d="M-8 7V-6L-4 0 0-8 4 0 8-6V7Z" fill="currentColor" />;
    case 'blue':
      return <path d="M0-10C8-2 8 4 0 9-8 4-8-2 0-10Z" fill="currentColor" />;
    case 'assassin':
      return <path d="M-6-6L6 6M6-6L-6 6" stroke="currentColor" strokeWidth="4.5" />;
    default:
      return <circle r="4.5" fill="currentColor" />;
  }
}

/** The mark on a spymaster's key, without the wax. */
export function KeyMark({ card }: { card: Card }) {
  return (
    <svg viewBox="-11 -11 22 22" aria-hidden="true">
      <Device card={card} />
    </svg>
  );
}

/** Wax pressed over a letter's flap. */
export function Seal({ card }: { card: Card }) {
  return (
    <svg className={`cn-seal--${card}`} viewBox="-25 -25 50 50" aria-hidden="true">
      <path
        className="cn-seal__edge"
        d="M20 2Q23 9 16 13 13 21 5 19-2 24-9 19-19 19-18 9-24 2-19-6-19-16-9-17-2-23 6-18 16-18 17-8 23-4 20 2Z"
        fill="var(--wax)"
      />
      <circle r="13.5" fill="none" stroke="var(--cut)" strokeWidth="2" />
      <g color="var(--cut)" transform="scale(.9)">
        <Device card={card} />
      </g>
    </svg>
  );
}

/** The fold lines of a letter's flap, stretched to the card. */
export function Flap() {
  return (
    <svg
      className="cn-card__flap"
      viewBox="0 0 100 50"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path d="M0 0L50 49L100 0Z" />
    </svg>
  );
}
