'use client';

import { useEffect, useState } from 'react';
import {
  ChipTray,
  nameOf,
  NoChips,
  num,
  Purses,
  Table,
  TvTable,
  useChipSize,
  useHeld,
} from '@jackdaw/chips/ui';
import { useMoment, VerdictMoment, type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import { left, PAYS, potOf, score, SYMBOLS, type Pull, type SlotsView } from '../rules';
import { Machine, SPIN_MS, Symbols } from './machine';
import './slots.css';

const total = (v: SlotsView) => Object.values(v.done).reduce((a, b) => a + b, 0);

function says(p: Pull): string {
  if (p.pot) return `Two elephants take the pot: ${num(p.paid + p.pot)} chips`;
  const { as, alike } = score(p.line);
  if (alike === 3) return `Three ${NAMES[as!]} pay ${num(p.paid)}`;
  if (alike === 2) return `Two ${NAMES[as!]}: your stake back`;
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

function Pays() {
  return (
    <ul className="slt-pays" aria-label="What three alike pay for each chip">
      {SYMBOLS.map((s) => (
        <li key={s}>
          <img src={`/games/slots/s-${s}.webp`} alt={`Three ${NAMES[s]}`} />
          <b>{PAYS[s]}×</b>
        </li>
      ))}
    </ul>
  );
}

const Pot = ({ v }: { v: SlotsView }) => (
  <p className="slt-pot">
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
  const [fresh, dismiss] = useMoment(id ? (tv ? total(v) : v.done[id]!) : 0);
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
  const { held, settled } = useHeld(v, v.done[me] ?? 0, SPIN_MS);
  const chips = held.bank.chips[me] ?? 0;
  const [size, pick] = useChipSize(chips);
  const [busy, setBusy] = useState(false);
  const stake = Math.min(size, chips);
  const pulls = left(held, me);
  const last = held.last[me];
  const leader = [...held.bank.ids].sort((a, b) => held.bank.chips[b]! - held.bank.chips[a]!)[0]!;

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
      round={`${pulls} ${pulls === 1 ? 'pull' : 'pulls'} left`}
      bank={held.bank}
      me={me}
      scene={
        <>
          <Machine
            line={v.last[me]?.line ?? null}
            pull={v.done[me] ?? 0}
            win={settled && !!last && last.paid + last.pot > 0}
          />
          <Pot v={held} />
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
            disabled={busy || !settled || stake < 1}
            onClick={() => void pull()}
          >
            Pull for {num(stake)}
          </button>
        </>
      ) : null}
      <Pays />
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
  if (free && shown !== v) {
    setShown(v);
    if (total(v) !== n) setFree(false);
  }
  useEffect(() => {
    if (free) return;
    const id = window.setTimeout(() => setFree(true), SPIN_MS + 1500);
    return () => window.clearTimeout(id);
  }, [free]);
  return shown;
}

export const TvScreen: GameUi['TvScreen'] = ({ tableView, players }) => {
  const v = useTurns(tableView as SlotsView);
  const { held, settled } = useHeld(v, total(v), SPIN_MS);
  const ps = players as ScreenPlayer[];
  const p = v.latest ? v.last[v.latest] : undefined;
  return (
    <TvTable
      className="slt"
      title="Slots"
      round={`${v.pulls} pulls each`}
      scene={
        <>
          <Machine
            line={p?.line ?? null}
            pull={total(v)}
            win={settled && !!p && p.paid + p.pot > 0}
          />
          <Pot v={held} />
          {v.latest && <p className="slt-who">{nameOf(ps, v.latest)} pulled</p>}
          <WinMoment v={held} id={held.latest} players={ps} tv />
        </>
      }
    >
      <Purses bank={held.bank} players={ps} tv note={(id) => <Row v={held} id={id} />} />
    </TvTable>
  );
};

export const WatchScreen: NonNullable<GameUi['WatchScreen']> = ({ tableView, players }) => {
  const v = useTurns(tableView as SlotsView);
  const { held, settled } = useHeld(v, total(v), SPIN_MS);
  const ps = players as ScreenPlayer[];
  const p = v.latest ? v.last[v.latest] : undefined;
  return (
    <Table
      className="slt"
      round="Watching"
      bank={held.bank}
      me={null}
      scene={
        <>
          <Machine
            line={p?.line ?? null}
            pull={total(v)}
            win={settled && !!p && p.paid + p.pot > 0}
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
