'use client';

import { useRef, useState, type RefObject } from 'react';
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
import { isLine, POINTS, type Bets, type CrapsView, type Roll, type Spot } from '../rules';
import { Die, Hall, ROLL_MS } from './hall';
import './craps.css';

const WORDS: Record<Exclude<Spot, `p${number}`>, [string, string]> = {
  pass: ['Pass line', 'even'],
  dont: ['Don’t pass', 'even'],
  field: ['Field', '2 3 4 9 10 11 12'],
  seven: ['Any 7', '4 to 1'],
  craps: ['Any craps', '7 to 1'],
};
const PAYS = { 4: '9 to 5', 5: '7 to 5', 6: '7 to 6', 8: '7 to 6', 9: '7 to 5', 10: '9 to 5' };

const heading = (v: CrapsView) =>
  v.roll >= v.rolls ? 'Last round' : `Roll ${Math.min(v.roll + 1, v.rolls)} of ${v.rolls}`;

/** What a roll was called at the table. */
export function called(r: Roll): string {
  switch (r.call) {
    case 'natural':
      return `${r.total}: the pass line wins`;
    case 'craps':
      return `${r.total}: craps, the pass line loses`;
    case 'point':
      return `The point is ${r.total}`;
    case 'made':
      return `${r.total}: point made, the pass line wins`;
    case 'seven-out':
      return 'Seven out: the round is over';
    default:
      return `Rolled ${r.total}`;
  }
}

function RollMoment({
  v,
  me,
  players,
  tv,
}: {
  v: CrapsView;
  me?: string;
  players: ScreenPlayer[];
  tv?: boolean;
}) {
  const [fresh, dismiss] = useMoment(v.roll);
  const r = v.last;
  if (!fresh || !r) return null;
  const net = me === undefined ? undefined : r.net[me];
  // A roll that settles nothing passes without a fuss.
  if (net === undefined && (r.call === 'roll' || r.call === 'point' || !tv)) return null;
  const top = Object.keys(r.net).sort((a, b) => r.net[b]! - r.net[a]!)[0];
  return (
    <VerdictMoment
      key={fresh}
      size={tv ? 'tv' : undefined}
      outcome={net === undefined ? 'reveal' : net > 0 ? 'win' : net < 0 ? 'loss' : 'draw'}
      title={net === undefined ? String(r.total) : net === 0 ? 'Even' : signed(net)}
      detail={
        tv && top && r.net[top]! > 0
          ? `${called(r)}. ${nameOf(players, top)} won ${num(r.net[top]!)}`
          : called(r)
      }
      avatar={me ? players.find((p) => p.id === me)?.avatar : undefined}
      ms={2200}
      onDone={dismiss}
    />
  );
}

/**
 * Chips crossing the table: bets going down as players set them, then the house taking what lost
 * and paying what won. `me` has only their own bets laid out; a shared screen has everyone's.
 */
function useTableChips(v: CrapsView, me?: string): RefObject<HTMLDivElement | null> {
  const root = useRef<HTMLDivElement>(null);
  useChipFlights(root, v, (a, b) => {
    const out: ChipFlight[] = [];
    const look = (n: number, id: string) => flying(n, b.bank.chips[id]!, 4);
    if (b.roll > a.roll && b.last) {
      for (const [id, hits] of Object.entries(b.last.hits))
        for (const [spot, won] of Object.entries(hits)) {
          const at = `spot:${spot}`;
          const shown = !me || id === me;
          if (won < 0 && shown) out.push({ from: at, to: 'house', chips: look(-won, id) });
          if (won <= 0) continue;
          if (!shown) out.push({ from: 'house', to: `purse:${id}`, chips: look(won, id) });
          else
            out.push(
              { from: 'house', to: at, chips: look(won, id), after: 250 },
              { from: at, to: `purse:${id}`, chips: look(won, id), after: 1100 },
            );
        }
      return out;
    }
    for (const id of b.bank.ids) {
      if (id === me) continue;
      for (const [spot, n] of Object.entries(b.table[id] ?? {})) {
        const more = n - (a.table[id]?.[spot as Spot] ?? 0);
        if (more > 0)
          out.push({
            from: `purse:${id}`,
            to: me ? 'house' : `spot:${spot}`,
            chips: look(more, id),
          });
      }
    }
    return out;
  });
  return root;
}

/** The bets, laid out in three rows. With `total` it only shows what's down (the TV). */
function Layout({
  bets,
  point,
  onAdd,
  locked,
}: {
  bets: Bets;
  point: number | null;
  onAdd?: (s: Spot) => void;
  /** Spots that can't take a chip right now. */
  locked?: (s: Spot) => boolean;
}) {
  const spot = (s: Spot, name: string, pays: string, cls = '') => {
    const n = bets[s];
    const inside = (
      <>
        <b>{name}</b>
        <small>{pays}</small>
        {n ? (
          <span key={n} className="cps-spot__bet">
            {num(n)}
          </span>
        ) : null}
      </>
    );
    return onAdd ? (
      <button
        key={s}
        type="button"
        className={`cps-spot ${cls}`}
        data-bet={n || undefined}
        data-chips={`spot:${s}`}
        disabled={locked?.(s)}
        aria-label={`${name}, pays ${pays}${n ? `, ${n} chips on it` : ''}`}
        onClick={(e) => {
          const table = e.currentTarget.closest<HTMLElement>('.cps');
          const chip = table?.querySelector<HTMLElement>('.cps-chip[aria-pressed="true"]');
          if (table && chip) toss(table, chip, e.currentTarget);
          onAdd(s);
        }}
      >
        {inside}
      </button>
    ) : (
      <div key={s} className={`cps-spot ${cls}`} data-bet={n || undefined} data-chips={`spot:${s}`}>
        {inside}
      </div>
    );
  };
  const word = (s: keyof typeof WORDS, cls?: string) => spot(s, ...WORDS[s], cls);
  return (
    <div className="crp-layout">
      <div className="crp-numbers">
        {POINTS.map((p) =>
          spot(`p${p}`, String(p), PAYS[p], `crp-number${point === p ? ' is-point' : ''}`),
        )}
      </div>
      <div className="crp-lines">
        {word('pass', 'crp-pass')}
        {word('dont')}
      </div>
      <div className="crp-once">
        {word('field')}
        {word('seven')}
        {word('craps')}
      </div>
    </div>
  );
}

export const PlayerScreen: GameUi['PlayerScreen'] = ({ view, me, players, sendAction, now }) => {
  const v = view as CrapsView;
  const ps = players as ScreenPlayer[];
  const { held, settled } = useHeld(v, v.roll, ROLL_MS);
  const root = useTableChips(held, me);
  const seconds = useCountdown(v.phase === 'bet' ? v.until : null, now);
  const chips = held.bank.chips[me] ?? 0;
  const down = v.table[me] ?? {};
  // Bets being built for this roll start from what's still on the table.
  const [draft, setDraft] = useState<{ roll: number; bets: Bets }>({ roll: -1, bets: {} });
  const bets = draft.roll === v.roll ? draft.bets : down;
  const free = chips - staked(bets);
  const [size, pick] = useChipSize(chips);
  const [busy, setBusy] = useState(false);

  const betting = v.phase === 'bet' && !v.ready.includes(me) && chips > 0;
  const shooter = v.shooter === me;
  const waiting = v.bank.ids.filter((id) => v.bank.chips[id]! > 0 && !v.ready.includes(id));
  const locked = (s: Spot) =>
    free < 1 ||
    busy ||
    (isLine(s) && v.point !== null) ||
    (s === 'pass' && !!bets.dont) ||
    (s === 'dont' && !!bets.pass);
  const add = (s: Spot) =>
    setDraft({ roll: v.roll, bets: { ...bets, [s]: (bets[s] ?? 0) + Math.min(size, free) } });
  /** Take back everything that may still be taken back. */
  const clear = () =>
    setDraft({
      roll: v.roll,
      bets: v.point
        ? {
            ...(bets.pass ? { pass: bets.pass } : {}),
            ...(bets.dont ? { dont: bets.dont } : {}),
          }
        : {},
    });
  const send = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await sendAction({ type: 'bet', roll: v.roll, bets });
    } finally {
      setBusy(false);
    }
  };

  const others = waiting.filter((id) => id !== me);
  const status = !settled
    ? 'The dice are out'
    : v.phase === 'show' && v.last
      ? called(v.last)
      : betting
        ? shooter
          ? 'Your dice. Set your bets, then throw'
          : `${nameOf(ps, v.shooter, me)} has the dice. Set your bets`
        : chips < 1
          ? `${nameOf(ps, v.shooter, me)} has the dice`
          : others.length
            ? `Waiting for ${others.length === 1 ? nameOf(ps, others[0]!, me) : `${others.length} players`}`
            : 'Here come the dice';

  return (
    <Table
      className="crp"
      root={root}
      round={heading(held)}
      bank={held.bank}
      me={me}
      seconds={seconds}
      scene={
        <>
          <Hall dice={v.last?.dice ?? null} roll={v.roll} point={held.point} settled={settled} />
          <RollMoment v={held} me={me} players={ps} />
        </>
      }
    >
      <p className="cps-status" role="status">
        {status}
      </p>
      {betting && settled ? (
        <>
          <Layout bets={bets} point={v.point} onAdd={add} locked={locked} />
          <ChipTray chips={chips} left={free} size={size} onPick={pick} disabled={busy} />
          <div className="cps-go">
            <button
              type="button"
              className="cps-btn"
              disabled={busy || !staked(bets)}
              onClick={clear}
            >
              Take back
            </button>
            <button
              type="button"
              className="cps-btn is-main crp-throw"
              disabled={busy}
              onClick={() => void send()}
            >
              {shooter ? 'Throw the dice' : staked(bets) ? 'Bets are set' : 'No bet'}
            </button>
          </div>
        </>
      ) : (
        <>
          {chips < 1 && settled ? (
            <NoChips casino={v.bank.casino} />
          ) : (
            <Layout bets={held.table[me] ?? {}} point={held.point} />
          )}
          <People v={held} players={ps} me={me} />
        </>
      )}
      {betting && settled && (
        <div className="crp-wide">
          <People v={held} players={ps} me={me} />
        </div>
      )}
    </Table>
  );
};

const People = ({
  v,
  players,
  me,
  tv,
}: {
  v: CrapsView;
  players: ScreenPlayer[];
  me?: string;
  tv?: boolean;
}) => (
  <Purses
    bank={v.bank}
    players={players}
    me={me}
    tv={tv}
    mark={v.shooter}
    net={v.phase === 'show' ? v.last?.net : undefined}
    note={(id) =>
      id === v.shooter ? 'Dice' : v.phase === 'bet' && v.ready.includes(id) ? 'Ready' : null
    }
  />
);

/** Everyone's bets added together, for the TV's layout. */
const allBets = (v: CrapsView): Bets => {
  const sum: Bets = {};
  for (const b of Object.values(v.table))
    for (const [s, n] of Object.entries(b)) sum[s as Spot] = (sum[s as Spot] ?? 0) + (n ?? 0);
  return sum;
};

export const TvScreen: GameUi['TvScreen'] = ({ tableView, players, now }) => {
  const v = tableView as CrapsView;
  const { held, settled } = useHeld(v, v.roll, ROLL_MS);
  const ps = players as ScreenPlayer[];
  const root = useTableChips(held);
  const seconds = useCountdown(v.phase === 'bet' ? v.until : null, now);
  return (
    <TvTable
      className="crp"
      root={root}
      title="Craps"
      round={
        !settled || !v.last || v.phase === 'bet'
          ? `${heading(held)} · ${nameOf(ps, held.shooter)} has the dice`
          : called(v.last)
      }
      seconds={seconds}
      scene={
        <>
          <Hall dice={v.last?.dice ?? null} roll={v.roll} point={held.point} settled={settled} />
          <RollMoment v={held} players={ps} tv />
        </>
      }
    >
      <Layout bets={allBets(held)} point={held.point} />
      <People v={held} players={ps} tv />
    </TvTable>
  );
};

export const WatchScreen: NonNullable<GameUi['WatchScreen']> = ({ tableView, players }) => {
  const v = tableView as CrapsView;
  const { held, settled } = useHeld(v, v.roll, ROLL_MS);
  const root = useTableChips(held);
  const ps = players as ScreenPlayer[];
  return (
    <Table
      className="crp"
      root={root}
      round={`${heading(held)} · Watching`}
      bank={held.bank}
      me={null}
      scene={
        <Hall dice={v.last?.dice ?? null} roll={v.roll} point={held.point} settled={settled} />
      }
    >
      <p className="cps-status" role="status">
        {settled && v.phase === 'show' && v.last
          ? called(v.last)
          : `${nameOf(ps, held.shooter)} has the dice`}
      </p>
      <Layout bets={allBets(held)} point={held.point} />
      <People v={held} players={ps} />
    </Table>
  );
};

/** How often each total came up, against the dice's own odds. */
export const Reveal: NonNullable<GameUi['Reveal']> = ({ result }) => {
  const v = result.reveal as CrapsView;
  const count = (t: number) => v.totals.filter((x) => x === t).length;
  const most = Math.max(1, ...Array.from({ length: 11 }, (_, i) => count(i + 2)));
  return (
    <div className="crp crp-reveal">
      {v.last && (
        <div className="crp-reveal__dice">
          <Die n={v.last.dice[0]} />
          <Die n={v.last.dice[1]} />
          <span>{called(v.last)}</span>
        </div>
      )}
      <ol className="crp-totals" aria-label="How often each total was rolled">
        {Array.from({ length: 11 }, (_, i) => i + 2).map((t) => (
          <li key={t}>
            <small>{count(t) || ''}</small>
            <i
              style={{ height: `${(count(t) / most) * 64}px` }}
              data-seven={t === 7 || undefined}
            />
            <b>{t}</b>
          </li>
        ))}
      </ol>
    </div>
  );
};
