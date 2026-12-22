'use client';

import type { CSSProperties } from 'react';
import { Token, type ScreenPlayer } from '@jackdaw/ui';
import type { HandResultSummary, MahjongTableView } from '../rules';
import {
  isDragon,
  isWind,
  tileCorner,
  tileKind,
  tileName,
  tileSpriteCell,
  TOTAL_TILES,
  WIND_NAMES,
  WIND_SHORT,
  type MeldData,
  type TileId,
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
  fresh,
  justDrawn,
  dim,
  ariaLabel,
  onClick,
  disabled,
}: {
  kind: TileKind;
  showCorner?: boolean;
  size?: TileSize;
  selected?: boolean;
  suggested?: boolean;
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

/**
 * Compute how many of the 17 double-stacks remain on each of the 4 walls.
 * Total 136 tiles = 68 stacks (17 per side: 0=bottom, 1=right, 2=top, 3=left).
 * Front draws consume clockwise starting from side 0; tail draws consume the opposite end.
 */
function wallSideStacks(frontDrawn: number, tailDrawn: number): [number, number, number, number] {
  const perSide = 17;
  const totalStacks = TOTAL_TILES / 2; // 68
  const frontStacks = Math.floor(frontDrawn / 2);
  const tailStacks = Math.floor(tailDrawn / 2);
  const start = frontStacks; // inclusive
  const end = totalStacks - tailStacks; // exclusive
  const out: [number, number, number, number] = [0, 0, 0, 0];
  for (let s = 0; s < 4; s++) {
    const lo = Math.max(start, s * perSide);
    const hi = Math.min(end, (s + 1) * perSide);
    out[s] = Math.max(0, hi - lo);
  }
  return out;
}

/** A single side of the shrinking wall. */
function WallStrip({
  side,
  stacks,
  showStartOffset,
}: {
  side: 'bottom' | 'right' | 'top' | 'left';
  stacks: number;
  showStartOffset: number;
}) {
  const total = 17;
  return (
    <div className={`mjong-wall mjong-wall--${side}`} aria-hidden="true">
      {Array.from({ length: total }, (_, i) => {
        const present = i >= showStartOffset && i < showStartOffset + stacks;
        return <span key={i} className={`mjong-wall__stack${present ? '' : ' is-gone'}`} />;
      })}
    </div>
  );
}

/**
 * Return the per-side missing offset from index 0 so the wall visually shrinks from both ends.
 */
function wallSideBounds(
  frontDrawn: number,
  tailDrawn: number,
): { offset: number; stacks: number }[] {
  const perSide = 17;
  const totalStacks = TOTAL_TILES / 2;
  const start = Math.floor(frontDrawn / 2);
  const end = totalStacks - Math.floor(tailDrawn / 2);
  return [0, 1, 2, 3].map((s) => {
    const sStart = s * perSide;
    const sEnd = sStart + perSide;
    const lo = Math.max(start, sStart);
    const hi = Math.min(end, sEnd);
    const stacks = Math.max(0, hi - lo);
    return { offset: stacks > 0 ? lo - sStart : 0, stacks };
  });
}

/**
 * The central inlaid lacquer table:
 * - Four shrinking walls form the square around the center.
 * - Each seat's discards lie in neat 6-tile rows on their side inside the square,
 *   with the very newest discard raised.
 * - Center medallion displays the round wind, hand number, remaining wall count,
 *   and a neutral claim indicator when a claim window is open (never reveals who).
 */
export function SquareTable({
  v,
  players,
  bottomSeat,
  showCorner,
  compact = false,
  tv = false,
}: {
  v: MahjongTableView;
  players: readonly ScreenPlayer[];
  bottomSeat: number;
  showCorner: boolean;
  compact?: boolean;
  tv?: boolean;
}) {
  // Seat order relative to viewer (counter-clockwise: bottom -> right -> top -> left)
  const seatAt = (rel: 0 | 1 | 2 | 3) => (bottomSeat + rel) % 4;
  const idAt = (rel: 0 | 1 | 2 | 3) => v.ids[seatAt(rel)]!;
  const sides = wallSideBounds(v.wallFrontDrawn, v.wallTailDrawn);
  // Keep helper referenced for exact count invariants
  void wallSideStacks;

  const tileSize: TileSize = tv ? 'tv' : compact ? 'xs' : 'discard';
  const newestId = v.lastDiscard?.by ?? null;
  const newestTile = v.lastDiscard?.tile ?? null;

  const renderDiscards = (rel: 0 | 1 | 2 | 3, cls: string) => {
    const id = idAt(rel);
    const list = v.discards[id] ?? [];
    // Show up to 18 tiles neatly; older tiles stay visible in 6-wide rows.
    return (
      <div className={`mjong-discards ${cls}`} aria-label={`${nameOf(players, id)} discards`}>
        {list.map((t: TileId, i: number) => {
          const isFresh = newestId === id && newestTile === t && i === list.length - 1;
          return (
            <MjTile
              key={t}
              kind={tileKind(t)}
              showCorner={showCorner && !compact}
              size={tileSize}
              fresh={isFresh}
              ariaLabel={`${tileName(tileKind(t))}${isFresh ? ' (just discarded)' : ''}`}
            />
          );
        })}
      </div>
    );
  };

  return (
    <div className={`mjong-table${compact ? ' is-compact' : ''}${tv ? ' is-tv' : ''}`}>
      <div className="mjong-well">
        <WallStrip side="top" stacks={sides[2]!.stacks} showStartOffset={sides[2]!.offset} />
        <WallStrip side="right" stacks={sides[1]!.stacks} showStartOffset={sides[1]!.offset} />
        <WallStrip side="bottom" stacks={sides[0]!.stacks} showStartOffset={sides[0]!.offset} />
        <WallStrip side="left" stacks={sides[3]!.stacks} showStartOffset={sides[3]!.offset} />

        <div className="mjong-field">
          {renderDiscards(2, 'mjong-discards--top')}
          {renderDiscards(3, 'mjong-discards--left')}
          <div className="mjong-center">
            <div className="mjong-center__wind">
              {WIND_NAMES[v.roundWind]} {v.handNumber}
            </div>
            <div className="mjong-center__wall">
              <strong>{v.wallLeft}</strong> left
            </div>
            {v.phase === 'claim' && v.claim ? (
              <div className="mjong-center__claim">
                {v.claim.kind === 'rob' ? 'Claim check' : 'Claim open'}
              </div>
            ) : (
              <div className="mjong-center__turn">
                {WIND_SHORT[(v.ids.indexOf(v.turn) - v.dealerSeat + 4) % 4]}
              </div>
            )}
          </div>
          {renderDiscards(1, 'mjong-discards--right')}
          {renderDiscards(0, 'mjong-discards--bottom')}
        </div>
      </div>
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

  return (
    <div className={`mjong-summary${compact ? ' is-compact' : ''}`}>
      <div className="mjong-summary__head">
        <span className="mjong-summary__title">
          {hand.draw
            ? 'Draw — the wall ran out'
            : `${winnerName} wins (${hand.points} point${hand.points === 1 ? '' : 's'})`}
        </span>
        <span className="mjong-summary__sub">{hand.reason}</span>
      </div>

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
          {hand.lines.map((line, i) => (
            <li key={i} className="mjong-points__row">
              <span className="mjong-points__label">
                {line.label}
                {line.note && !compact && <span className="mjong-points__note">{line.note}</span>}
              </span>
              <strong className="mjong-points__val">
                {line.points === 0 ? '0' : `+${line.points}`}
              </strong>
            </li>
          ))}
          <li className="mjong-points__total">
            <span>
              Total{hand.capped ? ' (capped)' : ''} · base {hand.base}
            </span>
            <strong>{hand.points} pt</strong>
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
              <strong className="mjong-deltas__tot">{signed(hand.scoresAfter[id] ?? 0)}</strong>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
