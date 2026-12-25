'use client';

import { useRef, useState, type MouseEvent, type RefObject } from 'react';
import { signed, staked } from '@jackdaw/chips';
import {
  ChipTray,
  flying,
  nameOf,
  NoChips,
  num,
  Purses,
  Table,
  TvTable,
  useChipSize,
  useCountdown,
  useHeld,
} from '@jackdaw/chips/ui';
import {
  toss,
  useChipFlights,
  useMoment,
  VerdictMoment,
  type ChipFlight,
  type GameUi,
  type ScreenPlayer,
} from '@jackdaw/ui';
import {
  playing,
  SIDES,
  type BaccaratTable,
  type BaccaratView,
  type Bets,
  type Coup,
  type Spot,
} from '../rules';
import { Card, dealMs, Hunt, on } from './cards';
import './baccarat.css';

const NAMES: Record<Spot, [string, string]> = {
  player: ['Player', 'even'],
  banker: ['Banker', 'even, half on a 6'],
  tie: ['Tie', '8 to 1'],
  pairP: ['Player pair', '11 to 1'],
  pairB: ['Banker pair', '11 to 1'],
};
const heading = (v: BaccaratTable) =>
  `Hand ${Math.min(v.hand + (v.phase === 'bet' ? 1 : 0), v.hands)} of ${v.hands}`;

const called = (c: Coup): string =>
  c.side === 'tie'
    ? `A tie, ${c.p} each`
    : `${SIDES[c.side]} wins, ${Math.max(c.p, c.b)} to ${Math.min(c.p, c.b)}`;

/** The scorecard: a square for each hand of the game, filled in as they're played. */
function Road({ v, most }: { v: BaccaratTable; most?: number }) {
  const from = most ? Math.max(0, v.road.length - most) : 0;
  return (
    <ol className="bac-road" aria-label="Hands so far" data-line={most ? '' : undefined}>
      {v.road.slice(from).map((r, i) => (
        <li key={from + i} data-side={r.side} aria-label={`${SIDES[r.side]}, ${r.n}`}>
          {SIDES[r.side][0]}
          {!most && <small>{r.n}</small>}
        </li>
      ))}
      {!most &&
        Array.from({ length: Math.max(0, v.hands - v.road.length) }, (_, i) => (
          <li key={`next-${i}`} aria-hidden="true" />
        ))}
    </ol>
  );
}

/**
 * Everyone's bets slide out as the cards start, and once the hand is called the house gathers
 * what lost and pays what won. `held` still shows the last hand while this one is dealt.
 */
function useTableChips(
  v: BaccaratTable,
  held: BaccaratTable,
  me?: string,
): RefObject<HTMLDivElement | null> {
  const root = useRef<HTMLDivElement>(null);
  const each = (f: (id: string, side: 'player' | 'banker' | 'tie', n: number) => ChipFlight[]) =>
    Object.entries(v.last?.bets ?? {}).flatMap(([id, b]) =>
      (['player', 'banker', 'tie'] as const).flatMap((side) =>
        on(b, side) ? f(id, side, on(b, side)) : [],
      ),
    );
  const look = (n: number, id: string) => flying(n, v.bank.chips[id]!, 4);
  useChipFlights(root, v.hand, (a, b) =>
    b > a
      ? each((id, side, n) =>
          id === me ? [] : [{ from: `purse:${id}`, to: `stake:${side}`, chips: look(n, id) }],
        )
      : [],
  );
  useChipFlights(root, held.hand, (a, b) => {
    const c = v.last;
    if (b <= a || !c) return [];
    return each((id, side, n) => {
      const at = `stake:${side}`;
      // A pair can pay on the hand that lost.
      const pair = side !== 'tie' && c.bets[id]?.[side === 'player' ? 'pairP' : 'pairB'];
      const paid = side === c.side || (pair && c.net[id]! > 0);
      if (!paid && c.side !== 'tie') return [{ from: at, to: 'house', chips: look(n, id) }];
      const net = Math.max(0, c.net[id] ?? 0);
      return [
        ...(net ? [{ from: 'house', to: at, chips: look(net, id), after: 250 }] : []),
        { from: at, to: `purse:${id}`, chips: look(n + net, id), after: net ? 1000 : 400 },
      ];
    });
  });
  return root;
}

/** The chip in hand flies from the tray to the spot. */
const throwChip = (e: MouseEvent<HTMLElement>) => {
  const table = e.currentTarget.closest<HTMLElement>('.cps');
  const chip = table?.querySelector<HTMLElement>('.cps-chip[aria-pressed="true"]');
  if (table && chip) toss(table, chip, e.currentTarget);
};

function HandMoment({
  v,
  me,
  players,
  tv,
}: {
  v: BaccaratTable;
  me?: string;
  players: ScreenPlayer[];
  tv?: boolean;
}) {
  const [fresh, dismiss] = useMoment(v.hand);
  const c = v.last;
  if (!fresh || !c) return null;
  const net = me === undefined ? undefined : c.net[me];
  const top = Object.keys(c.net).sort((a, b) => c.net[b]! - c.net[a]!)[0];
  return (
    <VerdictMoment
      key={fresh}
      size={tv ? 'tv' : undefined}
      outcome={net === undefined ? 'reveal' : net > 0 ? 'win' : net < 0 ? 'loss' : 'draw'}
      title={net === undefined ? SIDES[c.side] : net === 0 ? 'Even' : signed(net)}
      detail={
        tv && top && c.net[top]! > 0
          ? `${called(c)}. ${nameOf(players, top)} won ${num(c.net[top]!)}`
          : called(c)
      }
      avatar={me ? players.find((p) => p.id === me)?.avatar : undefined}
      ms={2400}
      onDone={dismiss}
    />
  );
}

function Layout({
  bets,
  onAdd,
  locked,
}: {
  bets: Bets;
  onAdd?: (s: Spot) => void;
  locked?: (s: Spot) => boolean;
}) {
  const spot = (s: Spot) => {
    const [name, pays] = NAMES[s];
    const n = bets[s];
    return (
      <button
        key={s}
        type="button"
        className={`cps-spot bac-spot is-${s}`}
        data-bet={n || undefined}
        disabled={!onAdd || locked?.(s)}
        aria-label={`${name}, pays ${pays}${n ? `, ${n} chips on it` : ''}`}
        onClick={(e) => {
          throwChip(e);
          onAdd?.(s);
        }}
      >
        <b>{name}</b>
        <small>{pays}</small>
        {n ? <span className="cps-spot__bet">{num(n)}</span> : null}
      </button>
    );
  };
  return (
    <div className="bac-layout">
      {spot('player')}
      {spot('tie')}
      {spot('banker')}
      {spot('pairP')}
      {spot('pairB')}
    </div>
  );
}

const People = ({
  v,
  players,
  me,
  tv,
  dealt,
}: {
  v: BaccaratTable;
  players: ScreenPlayer[];
  me?: string;
  tv?: boolean;
  /** The cards are coming out, so the bets are no longer news. */
  dealt?: boolean;
}) => (
  <Purses
    bank={v.bank}
    players={players}
    me={me}
    tv={tv}
    net={v.phase === 'show' ? v.last?.net : undefined}
    note={(id) => (!dealt && v.phase === 'bet' && v.ready.includes(id) ? 'Ready' : null)}
  />
);

export const PlayerScreen: GameUi['PlayerScreen'] = ({ view, me, players, sendAction, now }) => {
  const v = view as BaccaratView;
  const ps = players as ScreenPlayer[];
  const { held, settled } = useHeld(v, v.hand, dealMs(v.last));
  const root = useTableChips(v, held, me);
  const seconds = useCountdown(v.phase === 'bet' ? v.until : null, now);
  const chips = held.bank.chips[me] ?? 0;
  const [draft, setDraft] = useState<{ hand: number; bets: Bets }>({ hand: -1, bets: {} });
  const bets = draft.hand === v.hand ? draft.bets : {};
  const free = chips - staked(bets);
  const [size, pick] = useChipSize(chips);
  const [busy, setBusy] = useState(false);

  const betting = v.phase === 'bet' && !v.mine && chips > 0;
  const set = (b: Bets) => setDraft({ hand: v.hand, bets: b });
  const locked = (s: Spot) =>
    busy || free < 1 || (s === 'player' && !!bets.banker) || (s === 'banker' && !!bets.player);
  const again = staked(v.before);
  const send = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await sendAction({ type: 'bet', hand: v.hand, bets });
    } finally {
      setBusy(false);
    }
  };
  const others = playing(v).filter((id) => id !== me && !v.ready.includes(id));
  const status = !settled
    ? 'The cards are coming out'
    : v.phase === 'show' && v.last
      ? called(v.last)
      : betting
        ? 'Which hand comes closer to nine?'
        : chips < 1
          ? 'Watching this hand'
          : others.length
            ? `Waiting for ${others.length === 1 ? nameOf(ps, others[0]!, me) : `${others.length} players`}`
            : 'Dealing';

  return (
    <Table
      className="bac"
      root={root}
      round={heading(v)}
      bank={held.bank}
      me={me}
      seconds={seconds}
      scene={
        <>
          <Hunt
            coup={v.phase === 'show' ? v.last : null}
            hand={v.hand}
            settled={settled}
            bets={v.phase === 'show' ? (v.last?.bets ?? {}) : { [me]: v.mine ?? bets }}
            players={ps}
            me={me}
          />
          <HandMoment v={held} me={me} players={ps} />
        </>
      }
    >
      <p className="cps-status" role="status">
        {status}
      </p>
      <Road v={held} most={14} />
      {betting ? (
        <>
          <Layout
            bets={bets}
            onAdd={(s) => set({ ...bets, [s]: (bets[s] ?? 0) + Math.min(size, free) })}
            locked={locked}
          />
          <ChipTray chips={chips} left={free} size={size} onPick={pick} disabled={busy} />
          <div className="cps-go">
            {staked(bets) || !again || again > chips ? (
              <button
                type="button"
                className="cps-btn"
                disabled={busy || !staked(bets)}
                onClick={() => set({})}
              >
                Clear
              </button>
            ) : (
              <button
                type="button"
                className="cps-btn"
                disabled={busy}
                onClick={() => set(v.before)}
              >
                Same again
              </button>
            )}
            <button
              type="button"
              className="cps-btn is-main bac-deal"
              disabled={busy}
              onClick={() => void send()}
            >
              {staked(bets) ? `Bet ${num(staked(bets))}` : 'Sit this one out'}
            </button>
          </div>
          <div className="bac-wide">
            <Road v={held} />
            <People v={held} players={ps} me={me} dealt={!settled} />
          </div>
        </>
      ) : (
        <>
          {chips < 1 && settled ? (
            <NoChips casino={v.bank.casino} />
          ) : (
            <Layout bets={(v.phase === 'show' ? v.last?.bets[me] : v.mine) ?? {}} />
          )}
          <div className="bac-wide">
            <Road v={held} />
          </div>
          <People v={held} players={ps} me={me} dealt={!settled} />
        </>
      )}
    </Table>
  );
};

export const TvScreen: GameUi['TvScreen'] = ({ tableView, players, now }) => {
  const v = tableView as BaccaratTable;
  const { held, settled } = useHeld(v, v.hand, dealMs(v.last));
  const root = useTableChips(v, held);
  const ps = players as ScreenPlayer[];
  const seconds = useCountdown(v.phase === 'bet' ? v.until : null, now);
  return (
    <TvTable
      className="bac"
      root={root}
      title="Baccarat"
      round={settled && v.phase === 'show' && v.last ? called(v.last) : heading(v)}
      seconds={seconds}
      scene={
        <>
          <Hunt
            coup={v.phase === 'show' ? v.last : null}
            hand={v.hand}
            settled={settled}
            bets={(v.phase === 'show' && v.last?.bets) || {}}
            players={ps}
          />
          <HandMoment v={held} players={ps} tv />
        </>
      }
    >
      <Road v={held} />
      <People v={held} players={ps} tv dealt={!settled} />
    </TvTable>
  );
};

export const WatchScreen: NonNullable<GameUi['WatchScreen']> = ({ tableView, players }) => {
  const v = tableView as BaccaratTable;
  const { held, settled } = useHeld(v, v.hand, dealMs(v.last));
  const root = useTableChips(v, held);
  const ps = players as ScreenPlayer[];
  return (
    <Table
      className="bac"
      root={root}
      round={`${heading(v)} · Watching`}
      bank={held.bank}
      me={null}
      scene={
        <Hunt
          coup={v.phase === 'show' ? v.last : null}
          hand={v.hand}
          settled={settled}
          bets={(v.phase === 'show' && v.last?.bets) || {}}
          players={ps}
        />
      }
    >
      <p className="cps-status" role="status">
        {settled && v.last
          ? called(v.last)
          : settled
            ? 'Bets are going down'
            : 'The cards are coming out'}
      </p>
      <Road v={held} most={14} />
      <div className="bac-wide">
        <Road v={held} />
      </div>
      <People v={held} players={ps} dealt={!settled} />
    </Table>
  );
};

/** The last hand, and the whole shoe. */
export const Reveal: NonNullable<GameUi['Reveal']> = ({ result }) => {
  const v = result.reveal as BaccaratTable;
  return (
    <div className="bac bac-reveal">
      {v.last && (
        <>
          <div className="bac-reveal__cards">
            {(['player', 'banker'] as const).map((side) => (
              <div key={side}>
                <p>
                  {SIDES[side]} <strong>{side === 'player' ? v.last!.p : v.last!.b}</strong>
                </p>
                <div className="bac-hand">
                  {v.last![side].map((c, i) => (
                    <Card key={i} c={c} />
                  ))}
                </div>
              </div>
            ))}
          </div>
          <p>Last hand: {called(v.last)}</p>
        </>
      )}
      <Road v={v} />
    </div>
  );
};
