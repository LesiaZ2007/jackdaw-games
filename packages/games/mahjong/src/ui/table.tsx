import type { ScreenPlayer } from '@jackdaw/ui';
import type { MahjongTableView } from '../rules';
import {
  tileKind,
  tileName,
  tileSpriteCell,
  TOTAL_TILES,
  WIND_NAMES,
  WIND_SHORT,
  type MeldData,
  type TileKind,
} from '../tiles';

/**
 * The whole table as one drawing, so it scales to any screen without anything overlapping: a
 * fretwork frame, everyone's hand face down along their edge with their open sets beside it, the
 * wall two tiles high (shrinking from both ends), four rows of discards, and the newest discard
 * large in the middle.
 */
const W = 480;
const T = { w: 20, h: 27, dx: 21, dy: 28.5 };
/** Stacks to a side of the wall. */
const SIDE = 17;

function Face({
  kind,
  x,
  y,
  w,
  h,
}: {
  kind: TileKind;
  x: number;
  y: number;
  w: number;
  h: number;
}) {
  const { col, row } = tileSpriteCell(kind);
  return (
    <g>
      <rect className="mjong-t__back" x={x + w * 0.05} y={y + h * 0.09} width={w} height={h} />
      <rect className="mjong-t__bone" x={x} y={y} width={w} height={h} />
      {kind === 33 ? (
        <rect
          className="mjong-t__white"
          x={x + w * 0.2}
          y={y + h * 0.16}
          width={w * 0.6}
          height={h * 0.68}
          strokeWidth={w * 0.07}
        />
      ) : (
        <svg
          x={x + w * 0.04}
          y={y + h * 0.03}
          width={w * 0.92}
          height={h * 0.94}
          viewBox={`${col * 120} ${row * 160} 120 160`}
        >
          <image href="/games/mahjong/tiles.webp" width={1080} height={640} />
        </svg>
      )}
    </g>
  );
}

/** One stack of the wall seen from a little above: two tiles, each jade over bone. */
function Stack({
  x,
  y,
  w,
  h,
  front,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  front: boolean;
}) {
  if (!front)
    return (
      <g>
        <rect className="mjong-t__bone" x={x} y={y} width={w} height={h} />
        <rect className="mjong-t__jade" x={x} y={y} width={w - 4} height={h} />
      </g>
    );
  return (
    <g>
      <rect className="mjong-t__jade" x={x} y={y} width={w} height={h - 8} />
      <rect className="mjong-t__bone" x={x} y={y + h - 8} width={w} height={3} />
      <rect className="mjong-t__jade" x={x} y={y + h - 5} width={w} height={2} />
      <rect className="mjong-t__bone" x={x} y={y + h - 3} width={w} height={3} />
    </g>
  );
}

function Wall({ front, tail }: { front: number; tail: number }) {
  const first = Math.floor(front / 2);
  const end = TOTAL_TILES / 2 - Math.floor(tail / 2);
  const across = 356 / SIDE;
  const down = 256 / SIDE;
  return (
    <g aria-hidden="true">
      <rect className="mjong-t__shade" x={47} y={49} width={390} height={293} />
      <rect className="mjong-t__silk" x={64} y={64} width={352} height={258} />
      {Array.from({ length: 4 * SIDE }, (_, n) => {
        if (n < first || n >= end) return null;
        const side = Math.floor(n / SIDE);
        const i = n % SIDE;
        if (side === 0)
          return <Stack key={n} front x={62 + i * across} y={322} w={across} h={18} />;
        if (side === 1)
          return (
            <Stack key={n} front={false} x={418} y={64 + (SIDE - 1 - i) * down} w={16} h={down} />
          );
        if (side === 2)
          return <Stack key={n} front x={62 + (SIDE - 1 - i) * across} y={46} w={across} h={18} />;
        return <Stack key={n} front={false} x={46} y={64 + i * down} w={16} h={down} />;
      })}
    </g>
  );
}

/** A player's edge: their hidden hand, then the sets they've shown. */
function Edge({ count, melds, length }: { count: number; melds: MeldData[]; length: number }) {
  const w = 15;
  const sizes = melds.map((m) => (m.kinds.length || 4) * w + 5);
  const total = count * w + sizes.reduce((a, b) => a + b, 0);
  const hand = (length - total) / 2;
  return (
    <g>
      {Array.from({ length: count }, (_, i) => (
        <g key={i}>
          <rect className="mjong-t__bone" x={hand + i * w} y={16} width={w - 1} height={7} />
          <rect className="mjong-t__jade" x={hand + i * w} y={2} width={w - 1} height={15} />
        </g>
      ))}
      {melds.map((m, i) => {
        const hidden = m.kinds.length === 0;
        const kinds = hidden ? [0, 0, 0, 0] : m.kinds;
        const start = hand + count * w + 5 + sizes.slice(0, i).reduce((a, b) => a + b, 0);
        return (
          <g key={i}>
            {kinds.map((k, j) =>
              hidden ? (
                <rect
                  key={j}
                  className="mjong-t__jade"
                  x={start + j * w}
                  y={3}
                  width={w - 1}
                  height={20}
                />
              ) : (
                <Face key={j} kind={k} x={start + j * w} y={3} w={w - 1} h={20} />
              ),
            )}
          </g>
        );
      })}
    </g>
  );
}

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
  /** Your own hand is under the table, so its edge isn't drawn. */
  own?: boolean;
}) {
  const H = own ? 358 : 384;
  const seat = (rel: number) => (bottom + rel) % 4;
  const id = (rel: number) => v.ids[seat(rel)]!;
  const name = (pid: string) => players.find((p) => p.id === pid)?.name ?? 'Player';
  const wind = (rel: number) => WIND_SHORT[(seat(rel) - v.dealerSeat + 4) % 4];
  const newest = v.lastDiscard;
  const turn = v.phase === 'play' ? v.ids.indexOf(v.turn) : -1;
  const label = `${v.wallLeft} tiles left. ${newest ? `${name(newest.by)} threw away the ${tileName(tileKind(newest.tile))}.` : 'Nothing thrown away yet.'}`;

  const discards = (rel: number, x: number, y: number, cols: number) =>
    (v.discards[id(rel)] ?? []).map((t, i, all) => {
      const last = newest?.tile === t && i === all.length - 1;
      const cx = x + (i % cols) * T.dx;
      const cy = y + Math.floor(i / cols) * T.dy - (last ? 2 : 0);
      return (
        <g key={t}>
          <Face kind={tileKind(t)} x={cx} y={cy} w={T.w} h={T.h} />
          {last && (
            <rect className="mjong-t__new" x={cx - 1} y={cy - 1} width={T.w + 2} height={T.h + 2} />
          )}
        </g>
      );
    });

  return (
    <svg className="mjong-t" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      <defs>
        <pattern id="mjong-fret" width="24" height="12" patternUnits="userSpaceOnUse">
          <path className="mjong-t__fret" d="M0 10h20V2H6v5h9M24 10h-4" />
        </pattern>
        <pattern id="mjong-brocade" width="56" height="56" patternUnits="userSpaceOnUse">
          <path
            className="mjong-t__weave"
            d="M28 0 56 28 28 56 0 28zM28 8 48 28 28 48 8 28zM22 31c-5 0-6-6-1-7 0-6 8-7 10-2 5-2 8 4 4 7-2 3-10 2-13 2zM24 27c1-3 5-3 5 0M0 0l5 5M56 0l-5 5M0 56l5-5M56 56l-5-5"
          />
        </pattern>
      </defs>
      <rect className="mjong-t__frame" width={W} height={H} />
      <rect width={W} height={12} fill="url(#mjong-fret)" />
      <rect width={W} height={12} fill="url(#mjong-fret)" transform={`translate(0 ${H - 12})`} />
      <rect
        width={H}
        height={12}
        fill="url(#mjong-fret)"
        transform={`translate(12 0) rotate(90)`}
      />
      <rect
        width={H}
        height={12}
        fill="url(#mjong-fret)"
        transform={`translate(${W} 0) rotate(90)`}
      />
      <rect className="mjong-t__silk" x={12} y={12} width={W - 24} height={H - 24} />
      <rect
        x={12}
        y={12}
        width={W - 24}
        height={H - 24}
        fill="url(#mjong-brocade)"
        className="mjong-t__line"
      />

      {/* whose turn: their edge of the frame is inlaid */}
      {[0, 1, 2, 3].map((rel) =>
        seat(rel) !== turn ? null : (
          <rect
            key={rel}
            className="mjong-t__turn"
            x={rel === 1 ? W - 12 : rel === 3 ? 0 : 120}
            y={rel === 0 ? H - 12 : rel === 2 ? 0 : 90}
            width={rel % 2 ? 12 : 240}
            height={rel % 2 ? 200 : 12}
          />
        ),
      )}

      <Wall front={v.wallFrontDrawn} tail={v.wallTailDrawn} />
      <rect x={64} y={64} width={352} height={258} fill="url(#mjong-brocade)" />

      <g aria-hidden="true">
        <g transform={`translate(${W - 14} 16) rotate(180) translate(0 -26)`}>
          <Edge count={v.handCounts[id(2)] ?? 0} melds={v.melds[id(2)] ?? []} length={W - 28} />
        </g>
        <g transform="translate(40 14) rotate(90)">
          <Edge count={v.handCounts[id(3)] ?? 0} melds={v.melds[id(3)] ?? []} length={330} />
        </g>
        <g transform="translate(440 344) rotate(-90)">
          <Edge count={v.handCounts[id(1)] ?? 0} melds={v.melds[id(1)] ?? []} length={330} />
        </g>
        {!own && (
          <g transform="translate(14 345)">
            <Edge count={v.handCounts[id(0)] ?? 0} melds={v.melds[id(0)] ?? []} length={W - 28} />
          </g>
        )}
      </g>

      {discards(2, 114, 69, 12)}
      {discards(3, 68, 136, 6)}
      {discards(1, 287, 136, 6)}
      {discards(0, 114, 262, 12)}

      <g className={`mjong-t__mid${v.claim ? ' is-open' : ''}`}>
        <rect className="mjong-t__plate" x={200} y={132} width={80} height={120} />
        <rect className="mjong-t__inlay" x={203.5} y={135.5} width={73} height={113} />
        {newest ? (
          <Face kind={tileKind(newest.tile)} x={217} y={142} w={45} h={60} />
        ) : (
          <text className="mjong-t__wind" x={240} y={184}>
            {WIND_NAMES[v.roundWind]}
          </text>
        )}
        <text className="mjong-t__left" x={240} y={226}>
          {v.wallLeft}
        </text>
        <text className="mjong-t__small" x={240} y={242}>
          tiles left
        </text>
      </g>
      {[0, 1, 2, 3].map((rel) => {
        const [x, y] = [
          [240, 256],
          [284, 192],
          [240, 128],
          [196, 192],
        ][rel]!;
        return (
          <g key={rel} className={seat(rel) === turn ? 'mjong-t__seat is-turn' : 'mjong-t__seat'}>
            <rect x={x! - 8} y={y! - 8} width={16} height={16} />
            <text x={x!} y={y! + 4.6}>
              {wind(rel)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
