'use client';

import { useEffect, useRef, useState } from 'react';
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
  useHeld,
} from '@jackdaw/chips/ui';
import {
  useChipFlights,
  useMoment,
  VerdictMoment,
  type GameUi,
  type ScreenPlayer,
} from '@jackdaw/ui';
import { left, PAYS, potOf, score, SYMBOLS, type Pull, type SlotsView } from '../rules';
import { Machine, spinMs, Symbols } from './machine';
import './slots.css';

const total = (v: SlotsView) => Object.values(v.done).reduce((a, b) => a + b, 0);

function says(p: Pull): string {
  if (p.pot) return `Two elephants take the pot: ${num(p.paid + p.pot)} chips`;
  const { as, alike } = score(p.line);
  const twice = p.struck ? 'The clock strikes! ' : '';
  if (alike === 3) return `${twice}Three ${NAMES[as!]} pay ${num(p.paid)}`;
  if (alike === 2)
    return p.struck
      ? `${twice}Two ${NAMES[as!]} pay ${num(p.paid)}`
      : `Two ${NAMES[as!]}: your stake back`;
  return 'Nothing this time';
}
const NAMES = {
  elephant: 'elephants',
  dragon: 'dragons',
  bird: 'birds',
  falcon: 'falcons',
  lotus: 'lotuses',
  fruit: 'fruit bowls',
  tassel: 'tassels',
} as const;

/** What each three pays, with the line that just came up picked out. */
function Pays({ won }: { won?: Pull }) {
  const got = won && score(won.line);
  return (
    <ul className="slt-pays" aria-label="What three alike pay for each chip">
      {SYMBOLS.map((s) => (
        <li key={s} data-won={(got?.alike === 3 && got.as === s) || undefined}>
          <img src={`/games/slots/s-${s}.webp`} alt={`Three ${NAMES[s]}`} />
          <img src={`/games/slots/s-${s}.webp`} alt="" />
          <img src={`/games/slots/s-${s}.webp`} alt="" />
          <b>{PAYS[s]}×</b>
        </li>
      ))}
    </ul>
  );
}

/** More coins for a better win, and a good heap for the pot. */
const coinsFor = (p: Pull | undefined) =>
  p && p.paid + p.pot > 0
    ? Math.min(30, p.pot ? 30 : p.paid > p.stake ? 6 + Math.round((p.paid / p.stake) * 1.5) : 3)
    : 0;

const Gain = ({ p, tick }: { p: Pull | undefined; tick: number }) =>
  p && p.paid + p.pot > 0 ? (
    <p key={tick} className="slt-gain">
      +{num(p.paid + p.pot)}
    </p>
  ) : null;

/** The stake drops into the machine as the reels start, and a win is carried to its owner. */
function useCoins(v: SlotsView, id: string | null, pulls: number, settled: boolean) {
  const root = useRef<HTMLDivElement>(null);
  const p = id ? v.last[id] : undefined;
  const look = (n: number, most: number) => flying(n, v.bank.chips[id!]!, most);
  useChipFlights(root, pulls, (a, b) =>
    b > a && p ? [{ from: `purse:${id}`, to: 'machine', chips: look(p.stake, 3) }] : [],
  );
  useChipFlights(root, settled ? pulls : pulls - 1, (a, b) =>
    b > a && p && p.paid + p.pot > 0
      ? [{ from: 'machine', to: `purse:${id}`, chips: look(p.paid + p.pot, 6), after: 500 }]
      : [],
  );
  return root;
}

const Pot = ({ v }: { v: SlotsView }) => (
  <p className="slt-pot" data-chips="machine">
    Pot <strong>{num(potOf(v))}</strong>
  </p>
);

function WinMoment({
  v,
  id,
  players,
  me,
  tv,
}: {
  v: SlotsView;
  id: string | null;
  players: ScreenPlayer[];
  me?: string;
  tv?: boolean;
}) {
  const p = id ? v.last[id] : undefined;
  const big = p && (p.pot > 0 || p.paid >= p.stake * PAYS.falcon);
  // Let the coins pour first.
  const count = id ? (tv ? total(v) : v.done[id]!) : 0;
  const [n, setN] = useState(count);
  useEffect(() => {
    const t = window.setTimeout(() => setN(count), 1300);
    return () => window.clearTimeout(t);
  }, [count]);
  const [fresh, dismiss] = useMoment(n);
  if (!fresh || !p || !big) return null;
  return (
    <VerdictMoment
      key={fresh}
      size={tv ? 'tv' : undefined}
      outcome={tv ? 'reveal' : 'win'}
      title={`+${num(p.paid + p.pot)}`}
      detail={tv ? `${nameOf(players, id!, me)}: ${says(p).replace(': your', ', their')}` : says(p)}
      avatar={players.find((x) => x.id === id)?.avatar}
      ms={2600}
      onDone={dismiss}
    />
  );
}

export const PlayerScreen: GameUi['PlayerScreen'] = ({ view, me, players, sendAction }) => {
  const v = view as SlotsView;
  const ps = players as ScreenPlayer[];
  const { held, settled } = useHeld(v, v.done[me] ?? 0, spinMs(v.last[me]?.line));
  const root = useCoins(v, me, v.done[me] ?? 0, settled);
  const chips = held.bank.chips[me] ?? 0;
  const [size, pick] = useChipSize(chips);
  const [busy, setBusy] = useState(false);
  const stake = Math.min(size, chips);
  const pulls = left(held, me);
  const last = held.last[me];
  const leader = [...held.bank.ids].sort((a, b) => held.bank.chips[b]! - held.bank.chips[a]!)[0]!;

  const canPull = !busy && settled && stake >= 1 && pulls > 0;

  const pull = async () => {
    if (busy || !settled) return;
    setBusy(true);
    try {
      await sendAction({ type: 'pull', pull: v.done[me]!, stake });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Table
      className="slt"
      root={root}
      round={`${pulls} ${pulls === 1 ? 'pull' : 'pulls'} left`}
      bank={held.bank}
      me={me}
      scene={
        <>
          <Machine
            line={v.last[me]?.line ?? null}
            pull={v.done[me] ?? 0}
            coins={settled ? coinsFor(last) : 0}
            struck={settled && !!last?.struck}
            onPull={canPull ? () => void pull() : undefined}
          />
          <Pot v={held} />
          {settled && <Gain p={last} tick={v.done[me] ?? 0} />}
          <WinMoment v={held} id={me} players={ps} me={me} />
        </>
      }
    >
      <p className="cps-status" role="status">
        {!settled
          ? 'The reels are turning'
          : pulls < 1 && chips > 0
            ? 'All your pulls are done'
            : last
              ? says(last)
              : held.bank.ids.length > 1 && held.bank.chips[leader]! > chips
                ? `${nameOf(ps, leader, me)} leads with ${num(held.bank.chips[leader]!)}`
                : 'Pick a stake and pull'}
      </p>
      {chips < 1 && settled ? (
        <NoChips casino={v.bank.casino} />
      ) : pulls > 0 || !settled ? (
        <>
          <ChipTray chips={chips} left={chips} size={size} onPick={pick} disabled={!settled} />
          <button
            type="button"
            className="cps-btn is-main slt-pull"
            disabled={!canPull}
            onClick={() => void pull()}
          >
            Pull for {num(stake)}
          </button>
        </>
      ) : null}
      <Pays won={settled ? last : undefined} />
      {held.bank.ids.length > 1 && (
        <Purses bank={held.bank} players={ps} me={me} note={(id) => <Row v={held} id={id} />} />
      )}
    </Table>
  );
};

const Row = ({ v, id }: { v: SlotsView; id: string }) =>
  v.last[id] ? (
    <Symbols line={v.last[id].line} dim={v.last[id].paid + v.last[id].pot === 0} />
  ) : null;

/**
 * The table as shared screens show it: one pull is seen through before the next, however many
 * have come in meanwhile.
 */
function useTurns(v: SlotsView): SlotsView {
  const [shown, setShown] = useState(v);
  const [free, setFree] = useState(true);
  const n = total(shown);
  const ms = spinMs(shown.latest ? shown.last[shown.latest]?.line : null);
  if (free && shown !== v) {
    setShown(v);
    if (total(v) !== n) setFree(false);
  }
  useEffect(() => {
    if (free) return;
    const id = window.setTimeout(() => setFree(true), ms + 1500);
    return () => window.clearTimeout(id);
  }, [free, ms]);
  return shown;
}

export const TvScreen: GameUi['TvScreen'] = ({ tableView, players }) => {
  const v = useTurns(tableView as SlotsView);
  const { held, settled } = useHeld(v, total(v), spinMs(v.latest ? v.last[v.latest]?.line : null));
  const root = useCoins(v, v.latest, total(v), settled);
  const ps = players as ScreenPlayer[];
  const p = v.latest ? v.last[v.latest] : undefined;
  return (
    <TvTable
      className="slt"
      root={root}
      title="Slots"
      round={`${v.pulls} pulls each`}
      scene={
        <>
          <Machine
            line={p?.line ?? null}
            pull={total(v)}
            coins={settled ? coinsFor(p) : 0}
            struck={settled && !!p?.struck}
          />
          <Pot v={held} />
          {settled && <Gain p={p} tick={total(v)} />}
          {v.latest && <p className="slt-who">{nameOf(ps, v.latest)} pulled</p>}
          <WinMoment v={held} id={held.latest} players={ps} tv />
        </>
      }
    >
      <Pays won={settled ? p : undefined} />
      <Purses bank={held.bank} players={ps} tv note={(id) => <Row v={held} id={id} />} />
    </TvTable>
  );
};

export const WatchScreen: NonNullable<GameUi['WatchScreen']> = ({ tableView, players }) => {
  const v = useTurns(tableView as SlotsView);
  const { held, settled } = useHeld(v, total(v), spinMs(v.latest ? v.last[v.latest]?.line : null));
  const root = useCoins(v, v.latest, total(v), settled);
  const ps = players as ScreenPlayer[];
  const p = v.latest ? v.last[v.latest] : undefined;
  return (
    <Table
      className="slt"
      root={root}
      round="Watching"
      bank={held.bank}
      me={null}
      scene={
        <>
          <Machine
            line={p?.line ?? null}
            pull={total(v)}
            coins={settled ? coinsFor(p) : 0}
            struck={settled && !!p?.struck}
          />
          <Pot v={held} />
        </>
      }
    >
      <p className="cps-status" role="status">
        {v.latest ? `${nameOf(ps, v.latest)} pulled` : 'Waiting for the first pull'}
      </p>
      <Purses bank={held.bank} players={ps} note={(id) => <Row v={held} id={id} />} />
    </Table>
  );
};

/** Everyone's last line, over their chips. */
export const Reveal: NonNullable<GameUi['Reveal']> = ({ result, players, me }) => {
  const v = result.reveal as SlotsView;
  return (
    <div className="slt slt-reveal">
      <Purses
        bank={v.bank}
        players={players as ScreenPlayer[]}
        me={me}
        note={(id) => <Row v={v} id={id} />}
      />
    </div>
  );
};
