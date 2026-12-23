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
  count,
  selected,
  hostName,
  onChoose,
}: {
  count: number;
  selected: string | null;
  hostName: string;
  onChoose?: (id: string, cover: Element | null) => void;
}) {
  return (
    <section className="csn-floor" aria-labelledby="csn-floor">
      <header>
        <h2 id="csn-floor" className="jd-display">
          {onChoose ? 'Pick a table' : 'The tables'}
        </h2>
        {!onChoose && <p>{hostName} chooses the next one.</p>}
      </header>
      <ul role="list">
        {floor.map((b) => {
          const unfit = unfitReason(b.meta, count);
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

/** Everyone's chips, most first, and how far up or down they are on the night. */
export function CasinoLedger({ snapshot: s }: { snapshot: LobbySnapshot }) {
  const c = s.casino;
  if (!c) return null;
  const rows = [...s.players].sort(
    (a, b) =>
      casinoChips(c, b.id) - casinoChips(c, a.id) || casinoNet(c, b.id) - casinoNet(c, a.id),
  );
  return (
    <ol className="csn-ledger" aria-label="Everyone’s chips">
      {rows.map((p) => {
        const net = casinoNet(c, p.id);
        return (
          <li key={p.id} data-me={p.id === s.me || undefined}>
            <Token avatar={p.avatar} size={30} />
            <span className="csn-who">{p.name}</span>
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
