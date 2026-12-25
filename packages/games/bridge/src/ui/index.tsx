'use client';
import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import type { GameUi, ScreenPlayer } from '@jackdaw/ui';
import { face, names, sort, suit, winning, type Code, type Suit } from '@jackdaw/cards';
import { Card, Hand, Pip, Table, playerName, seatName } from '@jackdaw/cards/ui';
import { isBid, levelOf, meaning, shape, strainOf, type Call } from '../bidding';
import {
  callText,
  contractText,
  seatOf,
  type Action,
  type Deal,
  type Table as Board,
  type View,
} from '../rules';
import { strains, type Strain } from '../score';
import { helper, lastBid } from './helper';
import './bridge.css';

const red = (s: Strain) => s === 'h' || s === 'd';
function Strained({ strain }: { strain: Strain }) {
  return strain === 'n' ? (
    <b className="brg-nt">NT</b>
  ) : (
    <i className="brg-pip" data-red={red(strain)}>
      <Pip kind={strain} />
    </i>
  );
}
/** A call as it stands in the auction: a slip of paper for a bid, bare words for the rest. */
function Slip({ call }: { call: Call }) {
  if (!isBid(call))
    return (
      <span className="brg-word" data-call={call}>
        {callText(call)}
      </span>
    );
  return (
    <span className="brg-slip">
      {levelOf(call)}
      <Strained strain={strainOf(call)} />
    </span>
  );
}

/** Two posts and a railing over water, for the backs of the cards. */
const back = (
  <g fill="none" stroke="var(--brg-back-ink)" strokeWidth="2.4">
    <path d="M7 7H93V133H7Z" />
    <path d="M7 74Q50 40 93 74M7 88Q50 54 93 88M7 95Q50 61 93 95" />
    <path d="M22 65V79M41 57V71M59 57V71M78 65V79M27 84V122M33 81V122M67 81V122M73 84V122" />
    <path d="M27 104L33 96M67 96L73 104M12 118H88M18 125H82" strokeWidth="1.6" />
    <circle cx="66" cy="29" r="9" fill="var(--brg-back-ink)" stroke="none" />
    <path
      d="M16 12L10 34M29 12L22 40M42 12L34 44M55 12L50 32M82 12L74 44M91 16L85 46"
      strokeWidth="1.1"
    />
  </g>
);

/** Monet's bridge, with a few petals drifting across the pond. */
function Scene() {
  return (
    <>
      <div className="brg-print" />
      <div className="brg-petals" aria-hidden="true">
        {Array.from({ length: 6 }, (_, i) => (
          <i
            key={i}
            style={
              {
                '--y': `${24 + ((i * 23) % 60)}%`,
                '--t': `${34 + ((i * 7) % 17)}s`,
                '--d': `${-i * 9.3}s`,
              } as CSSProperties
            }
          />
        ))}
      </div>
    </>
  );
}

/** Thirteen planks from bank to bank: each side lays one for every trick it takes. */
function Planks({ ours, theirs, post }: { ours: number; theirs: number; post: number | null }) {
  return (
    <div className="brg-planks" aria-hidden="true">
      {Array.from({ length: 13 }, (_, i) => (
        <i key={i} data-by={i < ours ? 'us' : i >= 13 - theirs ? 'them' : undefined} />
      ))}
      {post !== null && <b style={{ '--post': post } as CSSProperties} />}
    </div>
  );
}

function Sides({ t, players, me }: { t: Board; players: ScreenPlayer[]; me?: string }) {
  const top = useSettle(!!t.contract);
  const mine = me ? seatOf(t, me) % 2 : 0;
  // A trick counts once it has been picked up, so the plank drops as the cards leave.
  const lying = t.collecting && t.trick.length === 4 ? seatOf(t, t.taker) % 2 : -1;
  const won = (side: number) => t.won[side]! - Number(side === lying);
  const c = t.contract;
  const need = c ? 6 + c.level : 0;
  const by = c ? seatOf(t, c.by) % 2 : 0;
  const goal = (side: number) => (side === by ? need : 14 - need);
  const pair = (side: number) => (
    <div className="brg-side" data-them={side !== mine}>
      <span>
        {[0, 2].map((i) => seatName(players, t.ids[side + i]!, me)).join(' & ')}
        {c && t.vulnerable[side] && <em>Vulnerable</em>}
      </span>
      <b>{t.scores[t.ids[side]!]}</b>
      {(c || t.rubber || !t.laid) && (
        <small>
          {c
            ? `${won(side)} won${t.laid ? '' : `, needs ${goal(side)}`}`
            : !t.rubber
              ? t.vulnerable[side]
                ? 'Vulnerable'
                : 'Not vulnerable'
              : `${t.rubber!.games[side]} ${t.rubber!.games[side] === 1 ? 'game' : 'games'}, ${t.rubber!.below[side]} of 100`}
        </small>
      )}
    </div>
  );
  return (
    <div className="brg-top" ref={top}>
      <div className="brg-sides">
        {pair(mine)}
        {c ? (
          <div className="brg-contract" aria-label={`Contract: ${contractText(c)}`}>
            <Slip call={`${c.level}${c.strain}`} />
            <em>{seatName(players, c.by, me)}</em>
            {c.times > 1 && <em>{c.times === 2 ? 'Doubled' : 'Redoubled'}</em>}
          </div>
        ) : (
          <div className="brg-contract" data-open="true">
            <em>Contract</em>
          </div>
        )}
        {pair(1 - mine)}
      </div>
      <Planks
        ours={won(mine)}
        theirs={won(1 - mine)}
        post={c ? (by === mine ? need : 13 - need) : null}
      />
    </div>
  );
}

/** The seats in the order they're drawn: left, across, right, then you. */
const around = (t: Board, me?: string) => {
  const at = me ? seatOf(t, me) : 0;
  return [1, 2, 3, 0].map((i) => t.ids[(at + i) % 4]!);
};

const places = ['w', 'n', 'e', 's'];
/** The auction as it's bid at a table: each player's cards in a row in front of their seat. */
function Auction({ t, players, me }: { t: Board; players: ScreenPlayer[]; me?: string }) {
  const calls = t.calls.map((c, i) => ({ ...c, i }));
  const high = lastBid(t);
  return (
    <div className="brg-auction">
      {around(t, me).map((id, at) => {
        const own = calls.filter((c) => t.ids[c.seat] === id);
        return (
          <section key={id} data-at={places[at]}>
            <span className="brg-plate" data-piece={id} data-active={t.waiting.includes(id)}>
              {seatName(players, id, me)}
            </span>
            <ol aria-label={`Calls by ${playerName(players, id, me)}`}>
              {own.slice(-5).map(({ call, i }) => (
                <li
                  key={i}
                  data-call={isBid(call) ? 'bid' : call}
                  data-high={i === high}
                  aria-label={callText(call)}
                >
                  {isBid(call) ? (
                    <>
                      <b>{levelOf(call)}</b>
                      <Strained strain={strainOf(call)} />
                    </>
                  ) : (
                    <b>{call === 'pass' ? 'Pass' : call.toUpperCase()}</b>
                  )}
                </li>
              ))}
            </ol>
          </section>
        );
      })}
    </div>
  );
}

/** When the auction ends, the last bid goes up to the plaque and the other cards are cleared. */
function useSettle(contract: boolean) {
  const top = useRef<HTMLDivElement>(null);
  const lying = useRef<{ node: HTMLElement; box: DOMRect; high: boolean }[]>([]);
  useLayoutEffect(() => {
    const el = top.current!.closest<HTMLElement>('.jdck')!;
    const was = lying.current;
    lying.current = [];
    if (!contract) {
      const note = () => {
        lying.current = [...el.querySelectorAll<HTMLElement>('.brg-auction li')].map((node) => ({
          node,
          box: node.getBoundingClientRect(),
          high: node.dataset.high === 'true',
        }));
      };
      note();
      // Again once the newest card has landed.
      const later = setTimeout(note, 520);
      return () => clearTimeout(later);
    }
    if (!was.length || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const plaque = el.querySelector<HTMLElement>('.brg-contract')!;
    const to = plaque.getBoundingClientRect();
    const base = el.getBoundingClientRect();
    const scale = base.width / el.offsetWidth || 1;
    for (const { node, box, high } of was) {
      const copy = node.cloneNode(true) as HTMLElement;
      copy.className = 'brg-left';
      Object.assign(copy.style, {
        left: (box.x - base.x) / scale + 'px',
        top: (box.y - base.y) / scale + 'px',
        width: box.width / scale + 'px',
        height: box.height / scale + 'px',
      });
      copy.style.setProperty('--b', box.height / scale + 'px');
      el.append(copy);
      const x = (to.x + to.width / 2 - box.x - box.width / 2) / scale;
      const y = (to.y + to.height / 2 - box.y - box.height / 2) / scale;
      const flight = copy.animate(
        high
          ? [
              { transform: 'none', easing: 'cubic-bezier(.3,0,.2,1)' },
              { transform: 'translateY(-14px) scale(1.35)', offset: 0.35, easing: 'ease-in-out' },
              { transform: `translate(${x}px,${y}px) scale(1.1)`, opacity: 1, offset: 0.95 },
              { transform: `translate(${x}px,${y}px) scale(1.1)`, opacity: 0 },
            ]
          : [
              { transform: 'none', opacity: 1 },
              { transform: 'translateY(26px) rotate(9deg) scale(.8)', opacity: 0 },
            ],
        { duration: high ? 900 : 340, easing: 'ease-in', fill: 'forwards' },
      );
      flight.onfinish = flight.oncancel = () => copy.remove();
    }
    plaque.animate(
      [
        { transform: 'scale(.9)', opacity: 0 },
        { transform: 'scale(1.16)', opacity: 1, offset: 0.4 },
        { transform: 'none', opacity: 1 },
      ],
      { duration: 380, delay: 820, fill: 'backwards', easing: 'ease-out' },
    );
  });
  return top;
}

interface BoxState {
  level: number | null;
  strain: Strain | null;
}

/** The trick as it lies between the four seats, the winning card so far ringed. */
function Compass({ t, players, me }: { t: Board; players: ScreenPlayer[]; me?: string }) {
  const trump = t.contract!.strain;
  const best = t.trick.length ? winning(t.trick, trump === 'n' ? undefined : trump).by : '';
  return (
    <div className="brg-compass" data-over={t.collecting}>
      <div>
        {around(t, me).map((id, i) => {
          const n = t.trick.findIndex((p) => p.by === id);
          return (
            <div
              key={id}
              className="brg-at"
              data-at={places[i]}
              data-best={best === id}
              style={{ zIndex: n + 1 }}
            >
              <span
                className="brg-plate"
                data-piece={id}
                data-active={t.turn === id && !t.collecting}
              >
                {seatName(players, id, me)}
                {t.dummy?.id === id && <small>Dummy</small>}
              </span>
              <span className="brg-spot">
                {n >= 0 && <Card card={t.trick[n]!.card} from={id} />}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const order: Suit[] = ['s', 'h', 'd', 'c'];
/** A hand laid out to look at, a row for each suit with trumps first. */
function Spread({ cards, from, trump }: { cards: Code[]; from: string; trump?: Suit }) {
  const suits = trump ? [trump, ...order.filter((s) => s !== trump)] : order;
  return (
    <div className="brg-spread" data-hand>
      {suits.map((s) => (
        <div key={s}>
          {sort(
            cards.filter((c) => suit(c) === s),
            trump,
          )
            .reverse()
            .map((c) => (
              <span key={c}>
                <Card card={c} from={from} />
              </span>
            ))}
        </div>
      ))}
    </div>
  );
}
/** All four hands as they were dealt, to talk over once a deal is done. */
function Laid({ t, players, me }: { t: Board; players: ScreenPlayer[]; me?: string }) {
  return (
    <div className="brg-laid">
      {around(t, me).map((id, i) => (
        <section key={id} data-at={places[i]}>
          <b data-piece={id}>{seatName(players, id, me)}</b>
          {order.map((s) => (
            <p key={s}>
              <Strained strain={s} />
              {t
                .laid![id]!.filter((c) => suit(c) === s)
                .reverse()
                .map(face)
                .join(' ') || '–'}
            </p>
          ))}
        </section>
      ))}
      <DealMark deal={t.deals.at(-1)!} t={t} me={me} />
    </div>
  );
}
function DealMark({ deal, t, me }: { deal: Deal; t: Board; me?: string }) {
  // On the TV there is no "us", so it shows what the deal was worth.
  const points = !me ? Math.abs(deal.points) : seatOf(t, me) % 2 ? -deal.points : deal.points;
  return (
    <strong className="brg-mark" data-down={!!me && points < 0}>
      {points > 0 ? '+' : points < 0 ? '−' : ''}
      {Math.abs(points)}
    </strong>
  );
}

function Screen({
  t,
  players,
  me,
  v,
  send,
}: {
  t: Board;
  me?: string;
  players: ScreenPlayer[];
  v?: View;
  send?: (a: Action) => Promise<boolean>;
}) {
  const [selected, set] = useState<Code[]>([]);
  const [box, setBox] = useState<BoxState>({ level: null, strain: null });
  const [at, move] = useState(t.calls.length);
  if (at !== t.calls.length) {
    move(t.calls.length);
    setBox({ level: null, strain: null });
  }
  // One move at a time, so a second tap on a slow phone isn't sent and refused.
  const busy = useRef(false);
  const act = async (a: Action) => {
    if (busy.current) return;
    busy.current = true;
    await send?.(a);
    busy.current = false;
  };
  const trump = t.contract && t.contract.strain !== 'n' ? t.contract.strain : undefined;
  const bidding = !t.contract;
  const calls = v?.calls ?? [];
  const open = calls.filter(isBid);
  const lowest = open.length ? levelOf(open[0]!) : 1;
  const level =
    box.level ??
    (box.strain ? levelOf(open.find((c) => strainOf(c) === box.strain) ?? '7n') : lowest);
  const wanted = box.strain && open.find((c) => c === `${level}${box.strain}`);
  const seat = me ? seatOf(t, me) : 0;
  const last = lastBid(t);
  const said = last < 0 ? null : t.calls[last]!;
  const saying =
    t.options.hints && said
      ? `${said.seat === seat && me ? 'Your' : `{${t.ids[said.seat]}}’s`} ${callText(said.call)}: ${meaning(t.calls.slice(0, last), said.seat, said.call).text}.`
      : '';
  const points =
    v && t.options.hints && calls.length ? `You have ${shape(v.hand).points} points. ` : '';
  const event =
    !bidding || t.collecting
      ? t.event
      : wanted && t.options.hints
        ? `${callText(wanted)} says: ${meaning(t.calls, seat, wanted).text}.`
        : points + saying || t.event;

  const top =
    t.dummy && t.dummy.id !== me
      ? { id: t.dummy.id, cards: t.dummy.hand }
      : v?.partner && t.contract
        ? { id: t.contract.by, cards: v.partner }
        : null;
  const legal = v?.legal ?? [];
  const seatAt = top && places[around(t, me).indexOf(top.id)];
  // The cards of the hand across are played from here; a hand at the side is only looked at.
  const playable = seatAt === 'n' || seatAt === 's';
  const chosen = selected.filter((c) => legal.includes(c));
  const hand = (cards: Code[], from: string, label?: string) => (
    <Hand
      label={label}
      cards={sort(cards, trump)}
      legal={legal}
      selected={chosen}
      onSelect={(c) => set([c])}
      onPlay={(c) => act({ type: 'play', card: c })}
      from={from}
    />
  );
  const deal = t.deals.at(-1);
  const plus = !deal?.points ? [] : t.ids.filter((_, i) => i % 2 === Number(deal.points < 0));
  const made = deal?.contract && deal.tricks >= 6 + deal.contract.level;
  const name = (id: string) => playerName(players, id, me);
  return (
    <Table
      theme={'brg' + (bidding ? ' brg-bidding' : '') + (legal.length ? ' brg-mine' : '')}
      skin={{ back }}
      scene={<Scene />}
      tv={!me}
      me={me}
      players={players}
      revision={JSON.stringify([
        t.deals.length,
        t.passedOut,
        t.trick,
        !!t.contract,
        !!t.dummy,
        t.tricks.length,
        !!t.laid,
      ])}
      lively={{
        deal: bidding && t.calls.length < 3 ? `${t.deals.length}/${t.passedOut}` : undefined,
        dealer: t.ids[t.dealer]!,
        seats: around(t, me),
      }}
      collect={!t.trick.length ? t.taker : undefined}
      header={
        <>
          <strong>Bridge</strong>
          <span>
            {t.rubber
              ? `Rubber, deal ${t.deals.length + Number(!t.laid)}`
              : `Deal ${t.deals.length + Number(!t.laid)} of ${t.length}`}
          </span>
        </>
      }
      seats={<Sides t={t} players={players} me={me} />}
      event={event}
      moment={{
        count: t.deals.length,
        winners: plus,
        title: deal?.contract
          ? `${contractText(deal.contract)} ${made ? 'made' : `went ${6 + deal.contract.level - deal.tricks} down`}`
          : '',
        detail: plus.length
          ? `${plus.map(name).join(' and ')} score${plus.length > 1 ? '' : 's'} ${Math.abs(deal!.points)}`
          : '',
      }}
      actions={
        bidding && v ? (
          <div className="brg-box" data-live={calls.length > 0}>
            <div role="group" aria-label="How many">
              {[1, 2, 3, 4, 5, 6, 7].map((l) => (
                <button
                  key={l}
                  className="brg-tab"
                  aria-pressed={calls.length > 0 && l === level}
                  disabled={!open.some((c) => levelOf(c) === l)}
                  onClick={() => setBox({ level: l, strain: box.strain })}
                >
                  {l}
                </button>
              ))}
            </div>
            <div role="group" aria-label="Which suit">
              {strains.map((s) => (
                <button
                  key={s}
                  className="brg-tab"
                  aria-label={s === 'n' ? 'No trumps' : names[s]}
                  aria-pressed={box.strain === s && !!wanted}
                  disabled={
                    box.level === null
                      ? !open.some((c) => strainOf(c) === s)
                      : !open.includes(`${level}${s}`)
                  }
                  onClick={() => setBox({ level: box.level, strain: s })}
                >
                  <Strained strain={s} />
                </button>
              ))}
            </div>
            <div className="brg-say">
              <button
                className="brg-quiet"
                disabled={!calls.length}
                onClick={() => void act({ type: 'call', call: 'pass' })}
              >
                Pass
              </button>
              {(['x', 'xx'] as const).map(
                (c) =>
                  calls.includes(c) && (
                    <button
                      key={c}
                      className="brg-quiet"
                      onClick={() => void act({ type: 'call', call: c })}
                    >
                      {callText(c)}
                    </button>
                  ),
              )}
              <button
                disabled={!wanted}
                onClick={() => wanted && void act({ type: 'call', call: wanted })}
              >
                {wanted
                  ? `Bid ${callText(wanted)}`
                  : calls.length
                    ? 'Bid'
                    : `${name(t.turn)} to call`}
              </button>
            </div>
          </div>
        ) : null
      }
      hand={v && !t.laid && hand(v.hand, t.ids[t.dealer]!)}
    >
      {t.laid ? (
        <Laid t={t} players={players} me={me} />
      ) : bidding ? (
        <Auction t={t} players={players} me={me} />
      ) : (
        <>
          {top && (
            <div className="brg-dummy" data-at={seatAt}>
              {playable ? (
                hand(top.cards, top.id, `${name(top.id)}’s cards`)
              ) : (
                <Spread cards={top.cards} from={top.id} trump={trump} />
              )}
            </div>
          )}
          <Compass t={t} players={players} me={me} />
        </>
      )}
    </Table>
  );
}

interface Revealed {
  ids: string[];
  deals: Deal[];
}
function Sheet({
  result,
  players,
  me,
  tv,
}: {
  result: { reveal?: unknown };
  players: ScreenPlayer[];
  me?: string | null;
  tv?: boolean;
}) {
  const { ids, deals } = result.reveal as Revealed;
  const mine = me ? ids.indexOf(me) % 2 : 0;
  const pair = (side: number) =>
    [0, 2].map((i) => seatName(players, ids[side + i]!, me ?? undefined)).join(' & ');
  return (
    <div className={'brg-reveal' + (tv ? ' brg-reveal--tv' : '')}>
      <table>
        <thead>
          <tr>
            <th>Contract</th>
            <th>{pair(mine)}</th>
            <th>{pair(1 - mine)}</th>
          </tr>
        </thead>
        <tbody>
          {deals.map((d, i) => {
            const c = d.contract!;
            const over = d.tricks - 6 - c.level;
            const points = mine ? -d.points : d.points;
            return (
              <tr key={i}>
                <td>
                  <Slip call={`${c.level}${c.strain}`} />
                  <span>
                    {seatName(players, c.by, me ?? undefined)}
                    {', '}
                    {over < 0 ? `${-over} down` : over ? `made, ${over} over` : 'made'}
                    {c.times > 1 ? (c.times === 2 ? ', doubled' : ', redoubled') : ''}
                  </span>
                </td>
                <td>{points > 0 ? points : ''}</td>
                <td>{points < 0 ? -points : ''}</td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <td>Total</td>
            {[mine, 1 - mine].map((side) => (
              <td key={side}>
                {deals.reduce((n, d) => n + Math.max(0, side ? -d.points : d.points), 0)}
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

export const bridgeUi: GameUi = {
  art: { field: 'wavy', glyph: 'bridge', band: 'azure' },
  fit: true,
  upright: true,
  edge: true,
  PlayerScreen: ({ view, tableView, me, players, sendAction }) => (
    <Screen t={tableView} me={me} players={players} v={view} send={sendAction} />
  ),
  TvScreen: ({ tableView, players }) => <Screen t={tableView} players={players} />,
  Reveal: ({ result, players, me }) => <Sheet result={result} players={players} me={me} />,
  TvReveal: ({ result, players }) => <Sheet result={result} players={players} tv />,
  about: {
    description:
      'The classic partnership card game. Bid with your partner for how many tricks you’ll take, then play the hand and take them.',
    pictures: [
      {
        src: '/games/bridge/phone.webp',
        alt: 'Bridge on a phone: a trick over Monet’s footbridge, your partner’s hand laid out above and yours below.',
      },
      {
        src: '/games/bridge/desktop.webp',
        alt: 'Bridge on a laptop: a trick over Monet’s footbridge, your partner’s hand laid out above and yours below.',
        desktop: true,
      },
    ],
    steps: [
      'Partners sit across from each other. Everyone gets 13 cards.',
      'Take turns to bid. A bid is a number and a suit: 2♠ promises 8 tricks (6 plus the number) with spades as trumps. NT means no trumps. Each bid must be higher than the last.',
      'Three passes in a row end the auction, and the last bid is the contract. Whoever first named that suit for the winning side is the declarer.',
      'The player on declarer’s left leads. Declarer’s partner lays their cards face up, and declarer plays both hands.',
      'Follow suit if you can. The highest card of the suit led takes the trick, or the highest trump.',
      'Make the contract to score it, with extra for game (100 points of tricks) and for slams (12 or 13 tricks). Fall short and the other side scores.',
    ],
  },
  helper,
  optionHelp: {
    match: 'Play a set number of deals, or a rubber: first pair to win two games.',
    hints: 'Counts your points and says in plain words what each bid means.',
  },
};
