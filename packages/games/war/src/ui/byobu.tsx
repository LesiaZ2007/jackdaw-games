'use client';

import { useTheme } from '@jackdaw/ui';
import type { CSSProperties } from 'react';
import { face, marks, suit, type Code } from '@jackdaw/cards';
import { TOTAL_CARDS, type ClashSummary } from '../rules';

export const ARMY_COLORS = [
  'var(--wrr-army-0)', // indigo
  'var(--wrr-army-1)', // madder rust
  'var(--wrr-army-2)', // celadon sage
  'var(--wrr-army-3)', // slate plum
] as const;

export const ARMY_CRESTS = ['Diamond', 'Wave', 'Stars', 'Pine'] as const;

export function ArmyMon({ idx, size = 20 }: { idx: number; size?: number }) {
  const m = idx % 4;
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" className="wrr-mon">
      <circle
        cx="12"
        cy="12"
        r="10.5"
        fill={ARMY_COLORS[m]}
        stroke="var(--wrr-ink)"
        strokeWidth="1.8"
      />
      {m === 0 && <polygon points="12,5 19,12 12,19 5,12" fill="var(--wrr-paper)" />}
      {m === 1 && (
        <path
          d="M5 14Q8.5 8 12 14T19 14M5 10Q8.5 5 12 10T19 10"
          fill="none"
          stroke="var(--wrr-paper)"
          strokeWidth="2"
          strokeLinecap="round"
        />
      )}
      {m === 2 && (
        <g fill="var(--wrr-paper)">
          <circle cx="12" cy="8" r="2.6" />
          <circle cx="8" cy="15" r="2.6" />
          <circle cx="16" cy="15" r="2.6" />
        </g>
      )}
      {m === 3 && <path d="M12 5L17 13H14L18 18H6L10 13H7Z" fill="var(--wrr-paper)" />}
    </svg>
  );
}

export interface ByobuProps {
  ids: string[];
  counts: Record<string, number>;
  names: Record<string, string>;
  lastClash: ClashSummary | null;
}

/**
 * A six-panel folding screen of the battle. Each army stands on a share of the ground equal to its
 * share of the cards, measured in percent, so the front line is true at every size and shape.
 */
export function ByobuScreen({ ids, counts, names, lastClash }: ByobuProps) {
  const dark = useTheme() === 'dark';
  const total = Math.max(1, ids.reduce((sum, id) => sum + (counts[id] ?? 0), 0) || TOTAL_CARDS);
  const isWar = Boolean(lastClash && lastClash.warDepth > 0);
  const share = (id: string) => ((counts[id] ?? 0) / total) * 100;

  return (
    <div
      className={`wrr-byobu${isWar ? ' is-war' : ''}`}
      role="img"
      aria-label={`The battle. ${ids.map((id) => `${names[id] ?? 'Army'}: ${counts[id] ?? 0} cards`).join(', ')}.`}
      style={{ backgroundImage: `url(/games/war/screen${dark ? '-dark' : ''}.webp)` }}
    >
      {ids.map((id, i) => {
        const w = share(id);
        const from = ids.slice(0, i).reduce((sum, x) => sum + share(x), 0);
        // Armies left of center march right, and the rest come to meet them.
        const facesLeft = ids.length > 1 && i >= ids.length / 2;
        return (
          <div
            key={id}
            className={`wrr-seg${facesLeft ? ' faces-left' : ''}${w === 0 ? ' is-gone' : ''}`}
            style={
              {
                left: `${from}%`,
                width: `${w}%`,
                '--army': ARMY_COLORS[i % 4],
                '--ranks': `url(/games/war/army-${i % 4}.webp)`,
              } as CSSProperties
            }
          >
            <span className="wrr-ranks is-back" />
            <span className="wrr-ranks" />
            <span className="wrr-seg__base">
              <ArmyMon idx={i} size={18} />
              <b>{counts[id] ?? 0}</b>
            </span>
          </div>
        );
      })}

      {isWar && (
        <>
          <img className="wrr-drum" src="/games/war/drum.webp" alt="" />
          <img className="wrr-drum is-right" src="/games/war/drum.webp" alt="" />
        </>
      )}

      <span className="wrr-folds" />

      <div className={`wrr-clash-overlay${isWar ? ' is-war' : ''}`}>
        {lastClash ? (
          <>
            {isWar && <div className="wrr-war-banner">War for {lastClash.potSize} cards</div>}
            <div className="wrr-clash-cards">
              {ids
                .filter((id) => lastClash.finalCards[id])
                .map((id, idx) => {
                  const code = lastClash.finalCards[id] as Code;
                  const s = suit(code);
                  const red = s === 'h' || s === 'd';
                  const won = lastClash.winnerId === id;
                  const fell = lastClash.deciders ? !lastClash.deciders.includes(id) : false;
                  return (
                    <div
                      key={id}
                      className={`wrr-clash-card${won ? ' is-win' : ''}${fell ? ' is-fallen' : ''}${red ? ' is-red' : ''}`}
                    >
                      <span className="wrr-clash-card__who">
                        <ArmyMon idx={ids.indexOf(id) >= 0 ? ids.indexOf(id) : idx} size={16} />
                        <span>{names[id] ?? 'Army'}</span>
                      </span>
                      <strong className="wrr-clash-card__rank">{face(code)}</strong>
                      <span className="wrr-clash-card__suit">{marks[s]}</span>
                      {won && <span className="wrr-clash-card__won">+{lastClash.potSize}</span>}
                    </div>
                  );
                })}
            </div>
          </>
        ) : (
          <div className="wrr-clash-empty">Ready to march</div>
        )}
      </div>
    </div>
  );
}
