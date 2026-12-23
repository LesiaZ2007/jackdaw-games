'use client';

import { useId } from 'react';
import { face, marks, suit, type Code } from '@jackdaw/cards';
import { TOTAL_CARDS, type ClashSummary } from '../rules';
import { Artwork } from './artwork';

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
  className?: string;
}

/**
 * Six-panel Edo-period Japanese folding screen depicting the moving front line of battle.
 * Each army holds a share of the six panels proportional to its share of the 52 cards.
 * Ink and mineral colors only (grey-green mist, pines, indigo, iron rust, slate). No gold or yellow.
 */
export function ByobuScreen({ ids, counts, names, lastClash, className }: ByobuProps) {
  const uid = useId().replace(/:/g, '');
  const pPaper = `${uid}-paper`;

  const W = 720;
  const H = 360;
  const total = Math.max(1, ids.reduce((sum, id) => sum + (counts[id] ?? 0), 0) || TOTAL_CARDS);
  const isWar = Boolean(lastClash && lastClash.warDepth > 0);

  // Compute each army's horizontal territory slice across the six panels.
  const segments: { id: string; idx: number; x: number; w: number; count: number }[] = [];
  let cursor = 0;
  ids.forEach((id, idx) => {
    const count = counts[id] ?? 0;
    const w = (count / total) * W;
    segments.push({ id, idx, x: cursor, w, count });
    cursor += w;
  });

  return (
    <div
      className={className ? `wrr-byobu-wrap ${className}` : 'wrr-byobu-wrap'}
      role="img"
      aria-label={`Six-panel battle screen. ${ids.map((id) => `${names[id] ?? 'Army'} holds ${counts[id] ?? 0} cards`).join(', ')}.`}
    >
      <svg className="wrr-byobu-svg" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice">
        <defs>
          {/* Faded hemp paper fiber texture (cool grey-green, no yellow/beige) */}
          <pattern id={pPaper} width="48" height="48" patternUnits="userSpaceOnUse">
            <rect width="48" height="48" fill="var(--wrr-paper)" />
            <path
              d="M0 16H48M0 32H48M16 0V48M32 0V48"
              stroke="var(--wrr-fiber)"
              strokeWidth="0.6"
              opacity="0.34"
            />
          </pattern>
        </defs>

        <Artwork slot="screen" width={W} height={H} preserveAspectRatio="xMidYMid slice">
          {/* Paper ground */}
          <rect width={W} height={H} fill={`url(#${pPaper})`} />

          {/* Distant mineral ink mountain silhouettes */}
          <path
            d="M0 230L85 152L175 198L285 128L405 186L515 118L625 174L720 140V360H0Z"
            fill="var(--wrr-mountain)"
            opacity="0.7"
          />
          <path
            d="M0 258L110 212L210 242L340 192L470 236L590 198L720 238V360H0Z"
            fill="var(--wrr-hill)"
            opacity="0.82"
          />

          {/* Grey-green suyari-gasumi mist bands */}
          <path d="M-10 92H210Q240 100 210 108H-10Z" fill="var(--wrr-mist)" opacity="0.72" />
          <path d="M490 76H730V98H510Q475 88 490 76Z" fill="var(--wrr-mist)" opacity="0.68" />
          <path
            d="M230 166H460Q490 176 460 186H230Q205 176 230 166Z"
            fill="var(--wrr-mist)"
            opacity="0.54"
          />

          {/* Edo pine tree silhouettes framing left and right flanks */}
          {[
            { x: 46, y: 214, s: 1.05 },
            { x: 112, y: 224, s: 0.8 },
            { x: 616, y: 218, s: 0.86 },
            { x: 676, y: 210, s: 1.1 },
          ].map((t, i) => (
            <g key={i} transform={`translate(${t.x} ${t.y}) scale(${t.s})`}>
              <path
                d="M-3 36Q2 12 -4 -10Q2 -22 8 -32"
                stroke="var(--wrr-ink)"
                strokeWidth="4"
                fill="none"
              />
              <path
                d="M-26 -14Q-8 -28 16 -22Q32 -14 14 -6Q-12 -2 -26 -14Z"
                fill="var(--wrr-pine)"
              />
              <path
                d="M-18 -30Q2 -42 22 -32Q30 -24 12 -20Q-8 -18 -18 -30Z"
                fill="var(--wrr-pine)"
              />
            </g>
          ))}
        </Artwork>

        {/* Territory bands & marching ashigaru ranks proportional to each army's card share */}
        {segments.map((seg) => {
          if (seg.w <= 1) return null;
          const color = ARMY_COLORS[seg.idx % 4];
          const unitCount = Math.min(8, Math.max(1, Math.round((seg.count / TOTAL_CARDS) * 14)));
          const bannerH = isWar ? 48 : 34;
          return (
            <g key={seg.id} className="wrr-seg">
              {/* Territory wash along the battlefield floor */}
              <rect
                x={seg.x.toFixed(1)}
                y="246"
                width={seg.w.toFixed(1)}
                height="114"
                fill={color}
                opacity="0.32"
              />
              {/* Crisp mineral banner bar along the base */}
              <rect
                x={seg.x.toFixed(1)}
                y="344"
                width={seg.w.toFixed(1)}
                height="16"
                fill={color}
                stroke="var(--wrr-ink)"
                strokeWidth="1.2"
              />
              {/* Front line divider */}
              {seg.x > 1 && (
                <line
                  x1={seg.x.toFixed(1)}
                  y1="140"
                  x2={seg.x.toFixed(1)}
                  y2="360"
                  stroke="var(--wrr-ink)"
                  strokeWidth={isWar ? '3.4' : '2'}
                  strokeDasharray={isWar ? 'none' : '6 5'}
                />
              )}
              {/* Ranks of small ashigaru infantry carrying sashimono banners */}
              {Array.from({ length: unitCount }, (_, k) => {
                const px = seg.x + ((k + 0.5) / unitCount) * seg.w;
                const py = 278 + (k % 2) * 26;
                return (
                  <g key={k} transform={`translate(${px.toFixed(1)} ${py})`}>
                    {/* Sashimono banner pole */}
                    <line
                      x1="5"
                      y1="6"
                      x2="5"
                      y2={-bannerH}
                      stroke="var(--wrr-ink)"
                      strokeWidth="1.6"
                    />
                    <rect
                      x="6"
                      y={-bannerH + 1}
                      width="12"
                      height="22"
                      fill={color}
                      stroke="var(--wrr-ink)"
                      strokeWidth="1.1"
                    />
                    {/* Soldier figure (conical jingasa hat + armor) */}
                    <path d="M-7 -6L0 -13L7 -6Z" fill="var(--wrr-ink)" />
                    <rect
                      x="-5"
                      y="-5"
                      width="10"
                      height="14"
                      fill={color}
                      stroke="var(--wrr-ink)"
                      strokeWidth="1.1"
                    />
                    <path d="M-3 9V16M3 9V16" stroke="var(--wrr-ink)" strokeWidth="2" />
                    {/* Spear */}
                    <line
                      x1="-6"
                      y1="8"
                      x2="-9"
                      y2="-22"
                      stroke="var(--wrr-ink)"
                      strokeWidth="1.4"
                    />
                  </g>
                );
              })}
            </g>
          );
        })}

        {/* Taiko battle drums visible when a War breaks out */}
        {isWar && (
          <g className="wrr-drums" aria-hidden="true">
            {[
              [W / 2 - 148, 290],
              [W / 2 + 148, 290],
            ].map(([dx, dy], i) => (
              <g key={i} transform={`translate(${dx} ${dy})`}>
                <circle r="24" fill="var(--wrr-paper)" stroke="var(--wrr-ink)" strokeWidth="3.5" />
                <circle r="18" fill="none" stroke="var(--wrr-army-1)" strokeWidth="2.4" />
                <circle r="6" fill="var(--wrr-ink)" />
                <path
                  d="M-12 -12L12 12M12 -12L-12 12"
                  stroke="var(--wrr-army-1)"
                  strokeWidth="1.4"
                  opacity="0.5"
                />
              </g>
            ))}
          </g>
        )}

        {/* Five vertical folding-screen hinge creases dividing the 6 panels */}
        {[1, 2, 3, 4, 5].map((panel) => {
          const hx = (panel * W) / 6;
          return (
            <g key={panel} opacity="0.6">
              <line x1={hx} y1="0" x2={hx} y2={H} stroke="var(--wrr-fold-dark)" strokeWidth="2.2" />
              <line
                x1={hx + 2}
                y1="0"
                x2={hx + 2}
                y2={H}
                stroke="var(--wrr-fold-light)"
                strokeWidth="1"
              />
            </g>
          );
        })}

        {/* Lacquered wooden border framing the whole folding screen */}
        <rect
          x="3"
          y="3"
          width={W - 6}
          height={H - 6}
          fill="none"
          stroke="var(--wrr-frame)"
          strokeWidth="6"
        />
      </svg>

      {/* Large center-front clash cards floating cleanly over the folding screen */}
      <div className={`wrr-clash-overlay${isWar ? ' is-war' : ''}`}>
        {lastClash ? (
          <>
            {isWar && (
              <div className="wrr-war-banner">
                War · {lastClash.warDepth}x · {lastClash.potSize} cards
              </div>
            )}
            <div className="wrr-clash-cards">
              {ids
                .filter((id) => lastClash.finalCards[id])
                .map((id, idx) => {
                  const code = lastClash.finalCards[id] as Code;
                  const s = suit(code);
                  const red = s === 'h' || s === 'd';
                  const won = lastClash.winnerId === id;
                  return (
                    <div
                      key={id}
                      className={`wrr-clash-card${won ? ' is-win' : ''}${red ? ' is-red' : ''}`}
                    >
                      <span className="wrr-clash-card__who">
                        <ArmyMon idx={ids.indexOf(id) >= 0 ? ids.indexOf(id) : idx} size={16} />
                        {names[id] ?? 'Army'}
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
