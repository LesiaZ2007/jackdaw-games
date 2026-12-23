'use client';

import { useId, useState } from 'react';
import {
  CASINO_GIFTS,
  CASINO_POOL,
  CASINO_POOLS,
  casinoChips,
  casinoNet,
  type ClientMessage,
  type LobbySnapshot,
} from '@jackdaw/engine';
import { Plaque, range, Token } from '@jackdaw/ui';
import { boxes, unfitReason } from '@/lib/games-lite';
import { games } from '@/lib/registry';
import { Framed } from '../../shelves';
import '../casino.css';

type Send = (m: ClientMessage) => Promise<LobbySnapshot | null>;

const chips = (n: number) => n.toLocaleString('en-US');
const upDown = (n: number) => (n > 0 ? `+${chips(n)}` : n < 0 ? `−${chips(-n)}` : 'even');
const floor = boxes.filter((b) => games[b.meta.id]?.casino);

/** On the shelves: how the host opens the casino. */
export function CasinoDoor({ send }: { send: Send }) {
  return (
    <section className="csn-door" aria-labelledby="csn-door">
      <span className="csn-court" aria-hidden="true" />
      <div>
        <h3 id="csn-door" className="jd-display">
          Casino mode
        </h3>
        <p>
          Everyone gets {chips(CASINO_POOL)} play chips and keeps them from table to table:{' '}
          {floor.map((b) => b.meta.name).join(', ')}. No real money.
        </p>
        <Plaque onClick={() => void send({ type: 'setCasino', pool: CASINO_POOL })}>
          Open the casino
        </Plaque>
      </div>
    </section>
  );
}

/** Choosing the next table: each game stands under its own arch. */
export function CasinoFloor({
  title,
  count,
  selected,
  hostName,
  onChoose,
}: {
  title?: string;
  /** Who would play. Absent when opening a table: people sit down afterwards. */
  count?: number;
  selected: string | null;
  hostName: string;
  onChoose?: (id: string, cover: Element | null) => void;
}) {
  return (
    <section className="csn-floor" aria-labelledby="csn-floor">
      <header>
        <h2 id="csn-floor" className="jd-display">
          {title ?? (onChoose ? 'Pick a table' : 'The tables')}
        </h2>
        {!onChoose && <p>{hostName} chooses the next one.</p>}
      </header>
      <ul role="list">
        {floor.map((b) => {
          const unfit = count === undefined ? null : unfitReason(b.meta, count);
          const inside = (
            <>
              <Framed box={b} />
              <span className="csn-plate">
                <b>{b.meta.name}</b>
                <small>{unfit ?? `${range([b.meta.minPlayers, b.meta.maxPlayers])} players`}</small>
              </span>
            </>
          );
          return (
            <li key={b.meta.id} data-selected={selected === b.meta.id || undefined}>
              {onChoose ? (
                <button
                  type="button"
                  className="csn-arch"
                  data-unfit={unfit ? true : undefined}
                  onClick={(e) => onChoose(b.meta.id, e.currentTarget.querySelector('.cab-box'))}
                >
                  {inside}
                </button>
              ) : (
                <a
                  className="csn-arch"
                  href={`/games/${b.meta.id}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  {inside}
                </a>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const gameName = (id: string) => boxes.find((b) => b.meta.id === id)?.meta.name ?? 'a game';

/** Separate tables: the ones open now, with a seat for you, and an arcade to open another from. */
export function CasinoTables({ snapshot: s, send }: { snapshot: LobbySnapshot; send: Send }) {
  const [busy, setBusy] = useState(false);
  const [closing, setClosing] = useState<string | null>(null);
  const go = async (m: ClientMessage) => {
    if (busy) return;
    setBusy(true);
    const out = await send(m).finally(() => setBusy(false));
    if (out?.tableId) window.scrollTo({ top: 0, behavior: 'instant' });
  };
  const tables = s.tables ?? [];
  return (
    <div className="csn-tables">
      {tables.length > 0 && (
        <section aria-labelledby="csn-open">
          <h2 id="csn-open" className="jd-display">
            Open tables
          </h2>
          <ul role="list">
            {tables.map((t) => {
              const box = boxes.find((b) => b.meta.id === t.gameId);
              const people = t.playerIds.flatMap((id) => s.players.find((p) => p.id === id) ?? []);
              const most = box?.meta.maxPlayers ?? people.length;
              const full = people.length >= most;
              const name = box?.meta.name ?? 'Table';
              return (
                <li key={t.id} className="csn-table">
                  {box && <Framed box={box} />}
                  <div className="csn-table__what">
                    <h3>{name}</h3>
                    <p>
                      {t.status === 'in_game' ? 'Playing now' : 'Not started'}, {people.length} of{' '}
                      {most} seats
                    </p>
                    <ul role="list" className="csn-table__who">
                      {people.map((p) => (
                        <li key={p.id}>
                          <Token avatar={p.avatar} size={28} away={!p.online && !p.bot} />
                          <span>{p.name}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="csn-table__do">
                    <Plaque
                      small
                      disabled={busy || full}
                      aria-label={`Sit down at ${name} with ${people[0]?.name ?? 'nobody'}`}
                      onClick={() => void go({ type: 'sit', tableId: t.id })}
                    >
                      {full ? 'Full' : 'Sit down'}
                    </Plaque>
                    {s.hostId === s.me && (
                      <button
                        type="button"
                        className="lob-tool"
                        disabled={busy}
                        onClick={() => {
                          if (closing !== t.id) return setClosing(t.id);
                          setClosing(null);
                          void go({ type: 'closeTable', tableId: t.id });
                        }}
                      >
                        {closing === t.id ? 'Tap again to close' : 'Close table'}
                      </button>
                    )}
                  </div>
                  {t.status === 'in_game' && !full && (
                    <p className="csn-table__note">You’ll watch until the next game starts.</p>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
      <CasinoFloor
        title={tables.length ? 'Open another' : 'Open a table'}
        selected={null}
        hostName=""
        onChoose={(gameId) => void go({ type: 'openTable', gameId })}
      />
    </div>
  );
}

/** At one of several tables: the way back to the rest of the casino. */
export function LeaveTable({
  snapshot: s,
  send,
  onDone,
}: {
  snapshot: LobbySnapshot;
  send: Send;
  onDone?: () => void;
}) {
  const [busy, setBusy] = useState(false);
  if (!s.tableId) return null;
  const mid = s.status === 'in_game' && s.players.find((p) => p.id === s.me)?.seated;
  if (mid && s.players.some((p) => p.seated && !p.bot && p.id !== s.me))
    return <p>You can get up when this game ends.</p>;
  return (
    <Plaque
      small
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        const out = await send({ type: 'standUp' }).finally(() => setBusy(false));
        if (!out) return;
        window.scrollTo({ top: 0, behavior: 'instant' });
        onDone?.();
      }}
    >
      {mid ? 'Cash out and leave the table' : 'Leave the table'}
    </Plaque>
  );
}

/** Everyone's chips, most first, and how far up or down they are on the night. */
export function CasinoLedger({ snapshot: s }: { snapshot: LobbySnapshot }) {
  const c = s.casino;
  if (!c) return null;
  const rows = [...s.players].sort(
    (a, b) =>
      casinoChips(c, b.id) - casinoChips(c, a.id) || casinoNet(c, b.id) - casinoNet(c, a.id),
  );
  const at = new Map(s.tables?.flatMap((t) => t.playerIds.map((id) => [id, gameName(t.gameId)])));
  return (
    <ol className="csn-ledger" aria-label="Everyone’s chips">
      {rows.map((p) => {
        const net = casinoNet(c, p.id);
        return (
          <li key={p.id} data-me={p.id === s.me || undefined}>
            <Token avatar={p.avatar} size={30} />
            <span className="csn-who">
              {p.name}
              {s.tables && !s.tableId && at.has(p.id) && <small>{at.get(p.id)}</small>}
            </span>
            <span className="csn-net" data-net={net > 0 ? 'up' : net < 0 ? 'down' : undefined}>
              {upDown(net)}
            </span>
            <b>{chips(casinoChips(c, p.id))}</b>
          </li>
        );
      })}
    </ol>
  );
}

/** Give everyone chips, in one tap each. */
export function CasinoGive({ send }: { send: Send }) {
  const [busy, setBusy] = useState(false);
  const id = useId();
  return (
    <div className="csn-give">
      <span id={id}>Give everyone</span>
      <span className="options__choices" role="group" aria-labelledby={id}>
        {CASINO_GIFTS.map((amount) => (
          <button
            key={amount}
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              await send({ type: 'giveChips', amount }).finally(() => setBusy(false));
            }}
          >
            +{chips(amount)}
          </button>
        ))}
      </span>
    </div>
  );
}

/** The casino in the lobby: the scribe's books, and the host's say over them. */
export function CasinoHouse({
  snapshot: s,
  send,
  over,
}: {
  snapshot: LobbySnapshot;
  /** On the results: just the books. */
  over?: boolean;
  /** Only the host's copy can change anything. */
  send?: Send;
}) {
  const [ask, setAsk] = useState<number | 'close' | null>(null);
  const poolId = useId();
  const brokeId = useId();
  const tablesId = useId();
  const c = s.casino;
  if (!c) return null;
  const played = s.players.some((p) => casinoChips(c, p.id) !== c.pool);
  const deal = (pool: number) => {
    setAsk(null);
    void send?.({ type: 'setCasino', pool: pool as 500 | 1000 | 2500 | 5000 });
  };
  return (
    <section className="csn-house" aria-labelledby="csn-house">
      <span className="csn-court" aria-hidden="true" />
      <header>
        <h2 id="csn-house" className="jd-display">
          The casino
        </h2>
        <span>Play chips only</span>
      </header>
      <CasinoLedger snapshot={s} />
      {send ? (
        <>
          <CasinoGive send={send} />
          {!s.tableId && (
            <div className="csn-give">
              <span id={tablesId}>Everyone plays at</span>
              <span className="options__choices" role="radiogroup" aria-labelledby={tablesId}>
                {[false, true].map((on) => (
                  <button
                    key={String(on)}
                    type="button"
                    role="radio"
                    aria-checked={Boolean(s.tables) === on}
                    onClick={() => void send({ type: 'setTables', on })}
                  >
                    {on ? 'Their own tables' : 'One table'}
                  </button>
                ))}
              </span>
              {s.tables && <small>Anyone can open a table, sit down or move to another.</small>}
            </div>
          )}
          <details className="csn-rules">
            <summary>House rules</summary>
            <div className="csn-give">
              <span id={poolId}>Everyone starts with</span>
              <span className="options__choices" role="radiogroup" aria-labelledby={poolId}>
                {CASINO_POOLS.map((n) => (
                  <button
                    key={n}
                    type="button"
                    role="radio"
                    aria-checked={c.pool === n}
                    onClick={() => (played ? setAsk(n) : deal(n))}
                  >
                    {chips(n)}
                  </button>
                ))}
              </span>
            </div>
            <div className="csn-give">
              <span id={brokeId}>If someone runs out</span>
              <span className="options__choices" role="radiogroup" aria-labelledby={brokeId}>
                {[false, true].map((on) => (
                  <button
                    key={String(on)}
                    type="button"
                    role="radio"
                    aria-checked={c.refill === on}
                    onClick={() => void send({ type: 'setCasinoRefill', on })}
                  >
                    {on ? `Give them ${chips(c.pool / 2)}` : 'They watch'}
                  </button>
                ))}
              </span>
              <small>
                {c.refill
                  ? 'They get it when the next game starts.'
                  : 'They sit out until you give everyone more chips.'}
              </small>
            </div>
            <button type="button" className="lob-tool" onClick={() => setAsk('close')}>
              Close the casino
            </button>
            {ask !== null && (
              <div className="csn-ask" role="alert">
                <p>
                  {ask === 'close'
                    ? 'Close the casino? Everyone’s chips are swept away.'
                    : `Start over with ${chips(ask)} chips each? What everyone has now is swept away.`}
                </p>
                <Plaque
                  small
                  onClick={() => {
                    if (ask !== 'close') return deal(ask);
                    setAsk(null);
                    void send({ type: 'setCasino', pool: null });
                  }}
                >
                  {ask === 'close' ? 'Yes, close it' : 'Yes, start over'}
                </Plaque>
                <Plaque small onClick={() => setAsk(null)}>
                  Keep playing
                </Plaque>
              </div>
            )}
          </details>
        </>
      ) : over ? null : (
        <p className="csn-note">
          {c.refill
            ? `Run out and you get ${chips(c.pool / 2)} more when the next game starts.`
            : 'Run out and you watch until the host hands out more.'}
        </p>
      )}
    </section>
  );
}
