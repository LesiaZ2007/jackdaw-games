'use client';

import type { CSSProperties } from 'react';
import { Token, type ScreenPlayer } from '@jackdaw/ui';
import type { HandResultSummary } from '../rules';
import { pointsText, wonPoints } from '../scoring';
import {
  isDragon,
  isWind,
  tileCorner,
  tileKind,
  tileName,
  tileSpriteCell,
  wildKind,
  type MeldData,
  type TileKind,
} from '../tiles';

/** Helper to look up a player's display name. */
export function nameOf(players: readonly ScreenPlayer[], id: string, me?: string): string {
  if (me && id === me) return 'You';
  return players.find((p) => p.id === id)?.name ?? 'Player';
}

export function signed(n: number): string {
  return n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0';
}

export type TileSize = 'xs' | 'sm' | 'discard' | 'meld' | 'hand' | 'reveal' | 'tv';

/**
 * Physical carved Mahjong tile using the public-domain sprite sheet at
 * /games/mahjong/tiles.webp (9 columns × 4 rows).
 * Bone front face with a jade-grey bamboo back edge showing below and right.
 * White dragon (kind 33) draws a thin blue frame inside the bone face.
 */
export function MjTile({
  kind,
  showCorner = true,
  size = 'hand',
  selected,
  suggested,
  wild,
  fresh,
  justDrawn,
  dim,
  ariaLabel,
  onClick,
  disabled,
  tile,
}: {
  kind: TileKind;
  /** Which of the 136 it is, so its moves can be followed. */
  tile?: number;
  showCorner?: boolean;
  size?: TileSize;
  selected?: boolean;
  suggested?: boolean;
  wild?: boolean;
  fresh?: boolean;
  justDrawn?: boolean;
  dim?: boolean;
  ariaLabel?: string;
  onClick?: () => void;
  disabled?: boolean;
}) {
  const { col, row } = tileSpriteCell(kind);
  const isWhiteDragon = kind === 33;
  const corner = tileCorner(kind);
  const cornerTone = isDragon(kind)
    ? kind === 31
      ? 'is-red'
      : kind === 32
        ? 'is-green'
        : 'is-blue'
    : isWind(kind)
      ? 'is-ink'
      : kind < 9
        ? 'is-red'
        : kind < 18
          ? 'is-blue'
          : 'is-green';

  const spriteStyle: CSSProperties = {
    backgroundPosition: `${(col / 8) * 100}% ${(row / 3) * 100}%`,
  };

  const cls = [
    'mjong-tile',
    `mjong-tile--${size}`,
    selected && 'is-selected',
    suggested && 'is-suggested',
    fresh && 'is-fresh',
    justDrawn && 'is-drawn',
    dim && 'is-dim',
  ]
    .filter(Boolean)
    .join(' ');

  const inner = (
    <>
      <span className="mjong-tile__face" aria-hidden="true">
        {isWhiteDragon ? (
          <span className="mjong-tile__white-frame" />
        ) : (
          <span className="mjong-tile__sprite" style={spriteStyle} />
        )}
        {showCorner && corner && (
          <span className={`mjong-tile__corner ${cornerTone}`}>{corner}</span>
        )}
      </span>
      {wild && (
        <span className="mjong-tile__wild" aria-hidden="true">
          Wild
        </span>
      )}
      {suggested && (
        <span className="mjong-tile__mark" aria-hidden="true">
          Try
        </span>
      )}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        className={cls}
        data-tile={tile}
        aria-label={ariaLabel ?? tileName(kind)}
        aria-pressed={selected}
        disabled={disabled}
        onClick={onClick}
      >
        {inner}
      </button>
    );
  }

  return (
    <span className={cls} role="img" aria-label={ariaLabel ?? tileName(kind)}>
      {inner}
    </span>
  );
}

export function WildGuide({ indicator, showCorner }: { indicator?: number; showCorner: boolean }) {
  const wild = wildKind(indicator);
  if (indicator === undefined || wild === undefined) return null;
  return (
    <div className="mjong-wild">
      <span>Turned</span>
      <MjTile size="xs" kind={tileKind(indicator)} showCorner={showCorner} />
      <span aria-hidden="true">→</span>
      <strong>Wild</strong>
      <MjTile size="xs" kind={wild} showCorner={showCorner} />
      <span>Fills a hidden set or pair.</span>
    </div>
  );
}

/** Face-down jade-bamboo backed tile (used for concealed kongs and TV opponent hands). */
export function MjTileBack({
  size = 'sm',
  vertical = true,
}: {
  size?: TileSize;
  vertical?: boolean;
}) {
  return (
    <span
      className={`mjong-back mjong-back--${size}${vertical ? '' : ' is-horiz'}`}
      aria-hidden="true"
    />
  );
}

/** Display a row of melds (face up, or face down for hidden kongs belonging to others). */
export function MeldRow({
  melds,
  showCorner,
  size = 'meld',
  revealConcealed = false,
}: {
  melds: readonly MeldData[];
  showCorner: boolean;
  size?: TileSize;
  revealConcealed?: boolean;
}) {
  if (melds.length === 0) return null;
  return (
    <div className="mjong-melds">
      {melds.map((m, idx) => (
        <span
          key={idx}
          className="mjong-meld"
          aria-label={m.kind === 'kong-concealed' ? 'Hidden four of a kind' : m.kind}
        >
          {m.kind === 'kong-concealed' && (!revealConcealed || m.kinds.length === 0) ? (
            <>
              <MjTileBack size={size} />
              <MjTileBack size={size} />
              <MjTileBack size={size} />
              <MjTileBack size={size} />
            </>
          ) : (
            m.kinds.map((k, i) => (
              <MjTile
                key={i}
                kind={k}
                showCorner={showCorner}
                size={size}
                dim={m.kind === 'kong-concealed' && (i === 0 || i === 3)}
              />
            ))
          )}
        </span>
      ))}
    </div>
  );
}

/** End-of-hand breakdown: lays out the winning hand in sets + explains points line by line. */
export function HandSummaryPanel({
  hand,
  players,
  me,
  showCorner,
  compact = false,
}: {
  hand: HandResultSummary;
  players: readonly ScreenPlayer[];
  me?: string;
  showCorner: boolean;
  compact?: boolean;
}) {
  const winTileKind = hand.winningTile !== null ? tileKind(hand.winningTile) : null;
  const winnerName = hand.winner ? nameOf(players, hand.winner, me) : '';
  const double = hand.base * 2;
  const payNote = !hand.from
    ? `The winning tile was drawn, so everyone pays double: ${double}.`
    : hand.from === me
      ? `Everyone pays that. You gave up the winning tile, so you pay double: ${double}.`
      : `Everyone pays that. ${nameOf(players, hand.from, me)} gave up the winning tile, so they pay double: ${double}.`;

  return (
    <div className={`mjong-summary${compact ? ' is-compact' : ''}`}>
      <div className="mjong-summary__head">
        <span className="mjong-summary__title">
          {hand.draw
            ? 'Nobody wins'
            : `${winnerName} ${hand.winner === me ? 'win' : 'wins'} ${pointsText(wonPoints(hand))}`}
        </span>
        <span className="mjong-summary__sub">{hand.reason}</span>
      </div>

      <WildGuide indicator={hand.indicator} showCorner={showCorner} />
      {!hand.draw && hand.winner && hand.decomposition && (
        <div className="mjong-summary__hand" aria-label="Winning hand laid out in sets">
          {hand.decomposition.form === 'thirteen-orphans' ? (
            <div className="mjong-summary__set">
              <span className="mjong-summary__set-label">Thirteen orphans</span>
              <div className="mjong-summary__tiles">
                {(hand.hands[hand.winner] ?? []).map((t) => (
                  <MjTile
                    key={t}
                    kind={tileKind(t)}
                    showCorner={showCorner}
                    size={compact ? 'xs' : 'meld'}
                    fresh={winTileKind !== null && t === hand.winningTile}
                  />
                ))}
              </div>
            </div>
          ) : (
            <>
              {hand.decomposition.sets.map((s, idx) => (
                <div key={idx} className="mjong-summary__set">
                  <span className="mjong-summary__set-label">
                    {hand.decomposition!.form === 'seven-pairs'
                      ? 'Pair'
                      : s.kind === 'chow'
                        ? 'Run'
                        : s.kind === 'kong'
                          ? 'Four'
                          : 'Three'}
                  </span>
                  <div className="mjong-summary__tiles">
                    {s.kinds.map((k, i) => (
                      <MjTile
                        key={i}
                        kind={k}
                        showCorner={showCorner}
                        size={compact ? 'xs' : 'meld'}
                      />
                    ))}
                  </div>
                </div>
              ))}
              {hand.decomposition.pair !== null && (
                <div className="mjong-summary__set">
                  <span className="mjong-summary__set-label">Pair</span>
                  <div className="mjong-summary__tiles">
                    <MjTile
                      kind={hand.decomposition.pair}
                      showCorner={showCorner}
                      size={compact ? 'xs' : 'meld'}
                    />
                    <MjTile
                      kind={hand.decomposition.pair}
                      showCorner={showCorner}
                      size={compact ? 'xs' : 'meld'}
                    />
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {!hand.draw && hand.lines.length > 0 && (
        <ul className="mjong-points" aria-label="Points explained line by line">
          {hand.lines[0]!.points > 0 && (
            <li className="mjong-points__row">
              <span className="mjong-points__label">Any winning hand</span>
              <strong className="mjong-points__val">1</strong>
            </li>
          )}
          {hand.lines.map((line, i) => (
            <li key={i} className="mjong-points__row">
              <span className="mjong-points__label">
                {line.label}
                {line.note && !compact && <span className="mjong-points__note">{line.note}</span>}
              </span>
              <strong className="mjong-points__val">
                {line.points === 0 ? '1' : `×${2 ** line.points}`}
              </strong>
            </li>
          ))}
          <li className="mjong-points__total">
            <span>
              This hand is worth{hand.capped ? ' (the most it can be)' : ''}
              <span className="mjong-points__note">{payNote}</span>
            </span>
            <strong>{hand.base}</strong>
          </li>
        </ul>
      )}

      <ul className="mjong-deltas" aria-label="Score changes">
        {Object.entries(hand.deltas).map(([id, delta]) => {
          const p = players.find((x) => x.id === id);
          return (
            <li key={id} className="mjong-deltas__row">
              {p && <Token avatar={p.avatar} size={22} away={p.online === false} />}
              <span className="mjong-deltas__name">{nameOf(players, id, me)}</span>
              <span
                className={`mjong-deltas__val${delta > 0 ? ' is-pos' : delta < 0 ? ' is-neg' : ''}`}
              >
                {signed(delta)}
              </span>
              {hand.handNumber > 1 && (
                <strong className="mjong-deltas__tot">
                  {signed(hand.scoresAfter[id] ?? 0)} total
                </strong>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
