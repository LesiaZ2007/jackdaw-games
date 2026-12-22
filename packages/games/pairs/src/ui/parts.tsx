import { useEffect, useState, type CSSProperties } from 'react';
import type { Reaction } from '@jackdaw/engine';
import { PlayerReaction, Token, type ScreenPlayer } from '@jackdaw/ui';
import { matching, names, time, tries, type PairsView } from '../rules';

const portrait = (face: number) => `url(/games/pairs/${face}.webp)`;

export function Clock({ v, now }: { v: PairsView; now: () => number }) {
  const [stamp, setStamp] = useState(now);
  useEffect(() => {
    if (v.started === null || v.done) return;
    const timer = setInterval(() => setStamp(now()), 500);
    return () => clearInterval(timer);
  }, [now, v.started, v.done]);
  const n = tries(v);
  return (
    <span className="cncbs-clock">
      {n} {n === 1 ? 'try' : 'tries'} ·{' '}
      {time(v.started === null ? 0 : (v.done ? v.last : stamp) - v.started)}
    </span>
  );
}

export function Collection({
  v,
  players,
  me,
  reactions = [],
  tv,
  final,
}: {
  v: PairsView;
  players: ScreenPlayer[];
  me?: string;
  reactions?: Reaction[];
  tv?: boolean;
  final?: boolean;
}) {
  const solo = v.ids.length === 1;
  return (
    <div className="cncbs-rows" data-many={v.ids.length > 4} data-solo={solo}>
      {v.ids.map((id) => {
        const p = players.find((item) => item.id === id);
        const won = v.captures.filter(
          (c) => c.by === id && (final || !matching(v) || c.attempt !== tries(v)),
        );
        return (
          <div key={id} className="cncbs-seat" data-active={!final && v.turn === id}>
            <div className="cncbs-token">
              {p && <Token avatar={p.avatar} size={tv ? 40 : 24} away={!p.online} />}
              <PlayerReaction reactions={reactions} playerId={id} />
            </div>
            <span className="cncbs-name">{id === me ? 'You' : p?.name}</span>
            <div className="cncbs-haul">
              {won.map((c) => (
                <i
                  key={c.face}
                  role="img"
                  aria-label={`${names[c.face]} pair`}
                  style={{ backgroundImage: portrait(c.face) }}
                />
              ))}
            </div>
            <b>{won.length}</b>
          </div>
        );
      })}
    </div>
  );
}

export function Board({ v, flip }: { v: PairsView; flip?: (at: number) => void }) {
  const n = v.cards.length;
  const hit = matching(v);
  const missed = v.until !== null && !hit;
  return (
    <div className="cncbs-field">
      <div
        role="group"
        aria-label="Bestiary cards"
        className="cncbs-grid"
        data-count={n}
        style={
          {
            '--tall-cols': n === 32 ? 6 : 4,
            '--tall-lines': n === 32 ? 6 : n / 4,
          } as CSSProperties
        }
      >
        {v.cards.map((card, i) => {
          const faceUp = typeof card === 'number';
          const state = faceUp ? 'up' : card;
          const verdict = faceUp && hit ? 'match' : faceUp && missed ? 'miss' : undefined;
          return (
            <button
              key={i}
              type="button"
              className="cncbs-card"
              data-state={state}
              data-verdict={verdict}
              disabled={!flip || card !== 'down'}
              aria-hidden={card === 'gone'}
              aria-label={`Card ${i + 1}, ${faceUp ? names[card] : card === 'down' ? 'face down' : 'collected'}`}
              onClick={() => flip?.(i)}
            >
              <span className="cncbs-flip">
                <i className="cncbs-back" />
                <i
                  className="cncbs-face"
                  style={faceUp ? { backgroundImage: portrait(card) } : undefined}
                />
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function Gallery({ v }: { v: PairsView }) {
  return (
    <div className="cncbs-gallery" role="list" aria-label="Collected bestiary pairs">
      {v.captures.map((c) => (
        <figure key={c.face} role="listitem" className="cncbs-plate">
          <i role="img" aria-label={names[c.face]} style={{ backgroundImage: portrait(c.face) }} />
          <figcaption>{names[c.face]}</figcaption>
        </figure>
      ))}
    </div>
  );
}
