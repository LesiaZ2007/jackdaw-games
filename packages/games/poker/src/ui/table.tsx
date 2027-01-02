'use client';

import { useRef, type CSSProperties } from 'react';
import type { Reaction } from '@jackdaw/engine';
import {
  OutcomeChip,
  PlayerReaction,
  Shuffle,
  Token,
  useChipFlights,
  type ChipFlight,
  type ScreenPlayer,
} from '@jackdaw/ui';
import type { ActionLine, PokerTableView } from '../rules';
import { ChipStack, chipLooks, chips, PlayingCard, PotPile } from './pieces';

const ACTION_LABEL: Record<string, string> = {
  fold: 'Fold',
  check: 'Check',
  call: 'Call',
  bet: 'Bet',
  raise: 'Raise',
  allIn: 'All in',
  blind: 'Blind',
};

/** What a player last did this betting round, if anything. */
function lastMove(t: PokerTableView, id: string): ActionLine | undefined {
  const street = t.phase === 'done' || t.phase === 'over' ? null : t.phase;
  for (let i = t.log.length - 1; i >= 0; i--) {
    const l = t.log[i]!;
    if (l.street !== street) break;
    if (l.player === id) return l;
  }
  return undefined;
}

const ended = (t: PokerTableView) => t.phase === 'done' || t.phase === 'over';

/**
 * What the chips did between two looks at the table: seats push bets out, each round's bets are
 * swept into the pot, and the pot goes to whoever won it.
 */
function moves(a: PokerTableView, b: PokerTableView): ChipFlight[] {
  if (a.hand !== b.hand)
    return ended(b)
      ? []
      : b.players
          .filter((id) => b.bets[id])
          .map((id) => ({
            from: `seat:${id}`,
            to: `bet:${id}`,
            chips: chipLooks(b.bets[id]!),
            hold: true,
          }));
  if (ended(a)) return [];
  if (a.phase === b.phase)
    return b.players
      .map((id) => ({ id, put: (b.bets[id] ?? 0) - (a.bets[id] ?? 0) }))
      .filter((x) => x.put > 0)
      .map(({ id, put }) => ({
        from: `seat:${id}`,
        to: `bet:${id}`,
        chips: chipLooks(put),
        hold: !a.bets[id],
      }));
  const over = ended(b) ? b.last : null;
  const won = (id: string) =>
    over?.pots.reduce(
      (n, p) => n + (p.winners.includes(id) ? Math.floor(p.amount / p.winners.length) : 0),
      0,
    ) ?? 0;
  const out: ChipFlight[] = [];
  for (const id of b.players) {
    // The last call of a round arrives with the next card, so it goes straight in.
    const put = (a.stacks[id] ?? 0) + won(id) - (b.stacks[id] ?? 0);
    if (put > (over?.pots.length ?? 0))
      out.push({ from: `seat:${id}`, to: 'pot', chips: chipLooks(put) });
    if (a.bets[id])
      out.push({ from: `bet:${id}`, to: 'pot', chips: chipLooks(a.bets[id]!), after: 140 });
    if (won(id))
      out.push({ from: 'pot', to: `seat:${id}`, chips: chipLooks(won(id), 9), after: 1000 });
  }
  return out;
}

/** Seven or more on a short phone: columns down the sides, the rest across the top. In percent. */
function tightSeat(k: number, n: number): { x: number; y: number } {
  if (k === 0) return { x: 50, y: 91 };
  const others = n - 1;
  const side = others > 6 ? 3 : 2;
  const top = others - side * 2;
  const row = (i: number) => 91 - (i + (side === 2 ? 1 : 0)) * 27;
  if (k <= side) return { x: 13, y: row(k - 1) };
  if (k > others - side) return { x: 87, y: row(others - k) };
  return { x: 50 + (k - side - (top + 1) / 2) * (top === 2 ? 40 : 36), y: 9 };
}

/**
 * The card table seen from above: a green baize oval on a dark rail, the five shared cards and
 * the pot in the middle, and everyone's seat around the rail with their stack, their bet pushed
 * toward the middle, and the button. Whoever is looking sits at the bottom. Shared by the phone
 * and the TV, which only differ in shape and size.
 */
export function PokerTable({
  t,
  players,
  me,
  reactions,
  tv = false,
}: {
  t: PokerTableView;
  players: ScreenPlayer[];
  me?: string;
  reactions?: Reaction[];
  tv?: boolean;
}) {
  const byId = new Map(players.map((p) => [p.id, p]));
  const name = (id: string) => byId.get(id)?.name ?? 'Someone';
  const n = t.players.length;
  const start = me && t.players.includes(me) ? t.players.indexOf(me) : 0;
  const order = t.players.map((_, k) => t.players[(start + k) % n]!);
  const done = ended(t);
  const last = done ? t.last : null;
  const winners = new Set(last?.pots.flatMap((p) => p.winners) ?? []);
  const best = new Set(Object.values(last?.best ?? {}).flat());

  const root = useRef<HTMLDivElement>(null);
  useChipFlights(root, t, moves);

  return (
    <div ref={root} className={tv ? 'pk-table pk-table--tv' : 'pk-table'} data-count={n}>
      <div className="pk-rail" aria-hidden="true" />
      <div className="pk-felt">
        <div className="pk-board" aria-label="Shared cards">
          {Array.from({ length: 5 }, (_, i) => {
            const c = t.board[i];
            return c ? (
              <PlayingCard
                key={`${t.hand}-${i}`}
                card={c}
                className="pk-deal"
                lift={Boolean(last?.showdown) && best.has(c)}
                dim={Boolean(last?.showdown) && !best.has(c)}
                style={{ animationDelay: `${(i < 3 ? i : 0) * 90}ms` }}
              />
            ) : (
              <span key={i} className="pk-slot" aria-hidden="true" />
            );
          })}
        </div>
        <p className="pk-pot" data-chips="pot">
          {last ? (
            <>
              {last.pots.map((p, i) => (
                <span key={i} className="pk-pot__line">
                  {p.winners.map(name).join(' and ')} {p.winners.length > 1 ? 'split' : 'wins'}{' '}
                  {chips(p.amount)}
                  <small>{p.hand}</small>
                </span>
              ))}
            </>
          ) : (
            <>
              <PotPile amount={t.pot} />
              <span className="jd-label">Pot</span> <b>{chips(t.pot)}</b>
            </>
          )}
        </p>
        {!last && !t.board.length && t.log.every((l) => l.kind === 'blind') && (
          <Shuffle key={t.hand} on middle card={<PlayingCard down w="var(--shuffle)" />} />
        )}
      </div>

      {order.map((id, k) => {
        const angle = Math.PI + (k / n) * Math.PI * 2;
        const x = 50 + 46 * Math.sin(angle);
        const y = 50 - 45 * Math.cos(angle);
        // On the TV the cards and pot lie in one row, so bets stay out by the border.
        const bx = 50 + (tv ? 36 : 27) * Math.sin(angle);
        const by = 50 - (tv ? (Math.cos(angle) > 0 ? 19 : 24) : 25) * Math.cos(angle);
        const tight = tightSeat(k, n);
        const spot = {
          '--x': `${x}%`,
          '--y': `${y}%`,
          '--bx': `${bx}%`,
          '--by': `${by}%`,
          '--tx': `${tight.x}%`,
          '--ty': `${tight.y}%`,
          '--tby': `${tight.y + (tight.y > 80 ? -12 : 12)}%`,
        } as CSSProperties;
        const p = byId.get(id);
        const out = !t.inHand.includes(id);
        const folded = t.folded.includes(id);
        const move = lastMove(t, id);
        const bet = t.bets[id] ?? 0;
        const shown = last?.shown[id];
        const net = last?.net[id];
        const classes = [
          'pk-seat',
          id === me && 'pk-seat--me',
          t.toAct === id && 'pk-seat--turn',
          (folded || out) && 'pk-seat--out',
          winners.has(id) && 'pk-seat--won',
        ]
          .filter(Boolean)
          .join(' ');
        return (
          <div key={id} style={{ display: 'contents', ...spot }}>
            <div
              className={classes}
              aria-label={`${name(id)}${id === me ? ' (you)' : ''}, ${chips(t.stacks[id] ?? 0)} chips${folded ? ', folded' : ''}${t.toAct === id ? ', to act' : ''}`}
            >
              <span className="pk-seat__tok">
                {p && <Token avatar={p.avatar} away={!p.online} />}
                {t.dealer === id && (
                  <span className="pk-button" title="Dealer button">
                    D
                  </span>
                )}
                <PlayerReaction reactions={reactions} playerId={id} name={name(id)} />
                {shown && shown.length > 0 && (
                  <span className="pk-seat__shown">
                    {shown.map((c) => (
                      <PlayingCard key={c} card={c} lift={best.has(c)} dim={!best.has(c)} />
                    ))}
                  </span>
                )}
                {!shown && !done && !out && !folded && id !== me && (
                  <span className="pk-seat__hidden" aria-hidden="true">
                    <PlayingCard down />
                    <PlayingCard down />
                  </span>
                )}
              </span>
              <span className="pk-seat__name" title={name(id)}>
                {id === me ? 'You' : name(id)}
              </span>
              <span className="pk-seat__stack" data-chips={`seat:${id}`}>
                {out && (t.stacks[id] ?? 0) === 0 ? 'Out' : chips(t.stacks[id] ?? 0)}
              </span>
              {done && net !== undefined && net !== 0 && (
                <OutcomeChip outcome={net > 0 ? 'win' : 'loss'}>
                  {net > 0 ? `+${chips(net)}` : `−${chips(-net)}`}
                </OutcomeChip>
              )}
              {!done && (folded || move || t.allIn.includes(id)) && (
                <span className={`pk-tag${folded ? ' pk-tag--fold' : ''}`}>
                  {folded ? 'Folded' : t.allIn.includes(id) ? 'All in' : ACTION_LABEL[move!.kind]}
                </span>
              )}
            </div>
            {bet > 0 && !done && <ChipStack at={`bet:${id}`} amount={bet} className="pk-bet" />}
          </div>
        );
      })}
    </div>
  );
}
