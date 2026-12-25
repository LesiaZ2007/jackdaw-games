'use client';

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type RefObject,
} from 'react';
import {
  asChips,
  toss,
  useChipFlights,
  Token,
  useMoment,
  useTheme,
  Moment,
  type GameUi,
  type ScreenPlayer,
} from '@jackdaw/ui';
import {
  mergeBets,
  pocketColor,
  WHEEL_ORDER,
  spotLabel,
  spotOdds,
  spotWins,
  type BetItem,
  type BetSpot,
  type RouletteAction,
  type RoulettePlayerView,
  type RouletteReveal,
  type RouletteTableView,
} from '../rules';
import { FortuneWheel } from './wheel';
import { PocketResult, type Fate } from './pocket';
import './roulette.css';

/** Chip sizes that suit how much there is to bet: a casino purse can run to thousands. */
const chipValues = (chips: number): readonly number[] =>
  chips >= 4000 ? [25, 100, 500, 1000] : chips >= 400 ? [5, 25, 100, 250] : [1, 5, 10, 25];

const nameOf = (players: ScreenPlayer[], id: string, me?: string): string =>
  id === me ? 'You' : (players.find((p) => p.id === id)?.name ?? 'Someone');

function useCountdown(deadline: number | null, nowFn: () => number): number | null {
  const [tickNow, setTickNow] = useState<number>(() => nowFn());
  useEffect(() => {
    if (deadline === null) return;
    const id = window.setInterval(() => setTickNow(nowFn()), 400);
    return () => window.clearInterval(id);
  }, [deadline, nowFn]);
  if (deadline === null) return null;
  return Math.max(0, Math.ceil((deadline - tickNow) / 1000));
}

/** How far up the table this player's chips put them; null alone, or while everyone is level. */
function standingFrac(ids: string[], chips: (id: string) => number, me: string): number | null {
  const all = ids.map(chips);
  if (!ids.includes(me) || Math.max(...all) === Math.min(...all)) return null;
  return all.filter((c) => c < chips(me)).length / (ids.length - 1);
}

function SpinMoment({
  v,
  players,
  me,
  tv,
}: {
  v: RouletteTableView;
  players: ScreenPlayer[];
  me?: string;
  tv?: boolean;
}) {
  const shown = useLanded(v.settledCount);
  const [fresh, dismiss] = useMoment(shown);
  if (!fresh || !v.lastOutcome || shown !== v.settledCount) return null;
  const lo = v.lastOutcome;
  const mine = me ? lo.entries.find((e) => e.playerId === me) : undefined;
  const top = [...lo.entries].sort((a, b) => b.net - a.net)[0];
  const best = top && top.net > 0 ? top : undefined;
  const id = me ?? best?.playerId;
  const chips = (n: number) => `${n.toLocaleString('en-US')} ${n === 1 ? 'chip' : 'chips'}`;
  const fate: Fate = !me
    ? best
      ? 'win'
      : 'reveal'
    : !mine || mine.staked === 0
      ? 'reveal'
      : mine.net > 0
        ? 'win'
        : mine.net < 0
          ? 'loss'
          : 'draw';
  const line = !me
    ? best
      ? `${nameOf(players, best.playerId)} won ${chips(best.net)}`
      : 'The house wins'
    : fate === 'win'
      ? `You won ${chips(mine!.net)}`
      : fate === 'loss'
        ? `You lost ${chips(-mine!.net)}`
        : fate === 'draw'
          ? 'You broke even'
          : mine
            ? 'You sat this one out'
            : 'You’re watching';

  return (
    <Moment
      key={fresh}
      size={tv ? 'tv' : undefined}
      ms={3600}
      about={String(fresh)}
      onDone={dismiss}
    >
      <PocketResult
        pocket={lo.pocket}
        fate={fate}
        line={line}
        note={mine?.loaned ? 'Out of chips, so the house lends you 10.' : undefined}
        player={players.find((p) => p.id === id)}
        tv={tv}
      />
    </Moment>
  );
}

const SPIN_MS = 2500;

/** Follows the settled spin, but only once the wheel on this screen has come to rest. */
function useLanded(settled: number): number {
  const [shown, setShown] = useState(settled);
  useEffect(() => {
    if (shown === settled) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const id = window.setTimeout(() => setShown(settled), still ? 0 : SPIN_MS);
    return () => window.clearTimeout(id);
  }, [settled, shown]);
  return shown;
}

/** A player's chips, held at their old count until the wheel stops. */
function chipsShown(v: RouletteTableView, id: string, landed: boolean): number {
  const now = v.chips[id] ?? 0;
  const e = landed ? undefined : v.lastOutcome?.entries.find((x) => x.playerId === id);
  return e ? now - (e.loaned ? 10 : 0) - e.net : now;
}

/** Everyone, most chips first, in the old order until the wheel stops. */
const rankedBy = (v: RouletteTableView, landed: boolean): string[] =>
  [...v.ids].sort((a, b) => chipsShown(v, b, landed) - chipsShown(v, a, landed));

const groundArt = (dark: boolean) =>
  ({ '--rlt-ground': `url(/games/roulette/ground${dark ? '-dark' : ''}.webp)` }) as CSSProperties;

function HistoryStrip({ history }: { history: number[] }) {
  const recent = history.slice(-10).reverse();
  if (recent.length === 0) return null;
  return (
    <div className="rlt-history" aria-label="Recent numbers">
      {recent.map((n, i) => (
        <span key={`${history.length}-${i}`} className={`rlt-bead is-${pocketColor(n)}`}>
          {n}
        </span>
      ))}
    </div>
  );
}

/** The pockets a set of bets would win on. */
const coverOf = (spots: BetSpot[]): ReadonlySet<number> =>
  new Set(WHEEL_ORDER.filter((n) => spots.some((s) => spotWins(s, n))));

const pays = (spot: BetSpot) => `${spotOdds(spot)} to 1`;

/** The chip in hand flies from the rack to the spot. */
const throwChip = (e: MouseEvent<HTMLElement>) => {
  const table = e.currentTarget.closest<HTMLElement>('.rlt');
  const chip = table?.querySelector<HTMLElement>('.rlt-chip.is-on');
  if (table && chip) toss(table, chip, e.currentTarget);
};

/**
 * Everyone's chips slide out as they bet, and once the ball is down the house pays the winners.
 * A screen without the board has the wheel to put them by.
 */
function useTableChips(
  v: RouletteTableView,
  landed: boolean,
  me?: string,
): RefObject<HTMLDivElement | null> {
  const root = useRef<HTMLDivElement>(null);
  const look = (n: number, id: string, most = 4) =>
    asChips(n, chipValues(v.chips[id] ?? 0), most).map((i) => `rlt-chip rlt-fly is-${i}`);
  useChipFlights(root, v.placed, (a, b) =>
    Object.entries(b ?? {}).flatMap(([id, bets]) =>
      id === me || a?.[id]?.length || !bets.length
        ? []
        : [
            ...bets.slice(0, 5).map((x, i) => ({
              from: `purse:${id}`,
              to: `spot:${x.spot}`,
              chips: look(x.chips, id, 2),
              after: i * 120,
            })),
            {
              from: `purse:${id}`,
              to: `bets:${id}`,
              hold: true,
              chips: look(
                bets.reduce((n, x) => n + x.chips, 0),
                id,
              ),
            },
          ],
    ),
  );
  useChipFlights(root, landed ? v.settledCount : v.settledCount - 1, (a, b) =>
    b <= a
      ? []
      : (v.lastOutcome?.entries ?? [])
          .filter((e) => e.net !== 0)
          .map((e) =>
            e.net > 0
              ? {
                  from: 'house',
                  to: `purse:${e.playerId}`,
                  chips: look(e.net, e.playerId, 6),
                  after: 500,
                }
              : { from: `bets:${e.playerId}`, to: 'house', chips: look(-e.net, e.playerId) },
          ),
  );
  return root;
}

/** What everyone has on the table, for a screen without the board. */
function TableBets({
  v,
  players,
  landed,
  tv,
}: {
  v: RouletteTableView;
  players: ScreenPlayer[];
  landed: boolean;
  tv?: boolean;
}) {
  if (v.phase === 'over' || (v.phase === 'result' && landed)) return null;
  return (
    <ul className="rlt-table-bets" aria-label="Chips on the table">
      {players.map((p) => {
        const n = (v.placed?.[p.id] ?? []).reduce((sum, b) => sum + b.chips, 0);
        if (!n) return null;
        const kind = asChips(n, chipValues((v.chips[p.id] ?? 0) + n))[0]!;
        return (
          <li key={p.id} data-chips={`bets:${p.id}`}>
            <span className={`rlt-chip is-${kind}`}>
              <span>{n}</span>
            </span>
            <Token avatar={p.avatar} size={tv ? 48 : 26} />
          </li>
        );
      })}
    </ul>
  );
}

const FIGURES: Partial<Record<BetSpot, string>> = { low: 'fall', high: 'climb' };

/** The layout. Once the ball is down, `won` pays the piles that called it and sweeps the rest. */
function BettingBoard({
  draft,
  chipSize,
  onPickChip,
  onAddSpot,
  disabled,
  maxChips,
  tab = 'outside',
  onTab,
  won,
  others = [],
}: {
  draft: Map<BetSpot, number>;
  chipSize?: number;
  onPickChip?: (n: number) => void;
  /** Left out once the bets are in: the board only shows them. */
  onAddSpot?: (spot: BetSpot) => void;
  disabled?: boolean;
  maxChips: number;
  tab?: 'outside' | 'numbers';
  onTab?: (t: 'outside' | 'numbers') => void;
  won?: number;
  /** Everyone else's chips on the table. */
  others?: { player: ScreenPlayer; bets: readonly BetItem[] }[];
}) {
  const [over, setOver] = useState<BetSpot | null>(null);
  const lit = coverOf(over && onAddSpot ? [over] : [...draft.keys()]);
  const left = maxChips - [...draft.values()].reduce((s, n) => s + n, 0);
  const sizes = chipValues(maxChips);
  const spotCell = (
    spot: BetSpot,
    label: string,
    cls = '',
    { note, style }: { note?: string; style?: CSSProperties } = {},
  ) => {
    const amt = draft.get(spot) ?? 0;
    // The pile wears the color of the largest chip it holds, and grows as chips are added.
    const kind = Math.max(0, sizes.filter((n) => n <= amt).length - 1);
    const n = spot[0] === 'n' ? Number(spot.slice(1)) : null;
    const theirs = others.flatMap(({ player, bets }) => {
      const chips = bets.reduce((sum, b) => sum + (b.spot === spot ? b.chips : 0), 0);
      return chips ? [{ player, chips }] : [];
    });
    const fate = won === undefined ? '' : spotWins(spot, won) ? ' is-paid' : ' is-swept';
    return (
      <button
        key={spot}
        type="button"
        data-chips={`spot:${spot}`}
        className={`rlt-spot${cls ? ` ${cls}` : ''}${amt > 0 ? ' is-bet' : ''}${n !== null && (won === undefined ? lit.has(n) : won === n) ? ' is-lit' : ''}`}
        style={style}
        disabled={disabled || !onAddSpot || left <= 0}
        onPointerEnter={(e) => e.pointerType === 'mouse' && setOver(spot)}
        onPointerLeave={() => setOver(null)}
        onClick={(e) => {
          throwChip(e);
          onAddSpot?.(spot);
        }}
        aria-label={[
          label,
          amt > 0 && `${amt} play chips staked`,
          ...theirs.map((t) => `${t.player.name} has ${t.chips}`),
        ]
          .filter(Boolean)
          .join(', ')}
      >
        {FIGURES[spot] && (
          <img src={`/games/roulette/${FIGURES[spot]}.webp`} alt="" draggable={false} />
        )}
        <span className="rlt-spot__label">{label}</span>
        {note && <small>{note}</small>}
        {theirs.length > 0 && (
          <span className={`rlt-theirs${fate}`} aria-hidden="true">
            {theirs.slice(0, theirs.length > 3 ? 2 : 3).map(({ player, chips }) => (
              <span key={player.id} className="rlt-theirs__chip" title={`${player.name}: ${chips}`}>
                <Token avatar={player.avatar} size={18} />
              </span>
            ))}
            {theirs.length > 3 && <b>+{theirs.length - 2}</b>}
          </span>
        )}
        {amt > 0 && (
          <span
            key={amt}
            className={`rlt-pile is-${kind}${fate}`}
            style={{ '--tall': Math.min(4, Math.ceil(amt / sizes[kind]!)) } as CSSProperties}
          >
            {amt}
          </span>
        )}
      </button>
    );
  };
  const evens = (
    <>
      {spotCell('low', '1 to 18')}
      {spotCell('even', 'Even')}
      {spotCell('red', 'Red', 'is-red is-dyed')}
      {spotCell('black', 'Black', 'is-black is-dyed')}
      {spotCell('odd', 'Odd')}
      {spotCell('high', '19 to 36')}
    </>
  );
  const DOZENS = ['d1', 'd2', 'd3'] as const;
  const COLUMNS = ['c1', 'c2', 'c3'] as const;

  return (
    <div className="rlt-board" aria-label="Betting board">
      <div className={`rlt-cloth rlt-nums${tab === 'numbers' ? ' is-active' : ''}`}>
        {spotCell('n0', '0', 'is-zero', { note: pays('n0') })}
        {Array.from({ length: 36 }, (_, i) => {
          const n = i + 1;
          // Sixes on a phone, two rows to a dozen; threes on a laptop, a real table stood on end.
          const style = {
            '--row': Math.ceil(n / 6),
            '--col': 2 + (i % 6),
            '--wide-row': 2 + Math.floor(i / 3),
            '--wide-col': 2 + (i % 3),
          } as CSSProperties;
          return spotCell(`n${n}` as BetSpot, `${n}`, `is-num is-${pocketColor(n)}`, { style });
        })}
        {DOZENS.map((d, i) =>
          spotCell(d, spotLabel(d), 'is-dozen', {
            note: pays(d),
            style: { '--row': i * 2 + 1, '--wide-row': i * 4 + 2 } as CSSProperties,
          }),
        )}
        {COLUMNS.map((c, i) =>
          spotCell(c, spotLabel(c), 'is-column', {
            style: { '--wide-col': i + 2 } as CSSProperties,
          }),
        )}
      </div>

      <div className={`rlt-cloth rlt-groups${tab === 'outside' ? ' is-active' : ''}`}>
        {evens}
        {DOZENS.map((d) => spotCell(d, spotLabel(d), 'is-third', { note: pays(d) }))}
        {COLUMNS.map((c, i) =>
          spotCell(c, `Column ${i + 1}`, 'is-third', { note: `${i + 1}, ${i + 4}, ${i + 7}…` }),
        )}
      </div>

      <div className={`rlt-board-top${onAddSpot ? '' : ' is-kept'}`}>
        <div className="rlt-chips" hidden={!onAddSpot} role="group" aria-label="Play chip size">
          {sizes.map((val, i) => (
            <button
              key={val}
              type="button"
              className={`rlt-chip is-${i}${chipSize === val ? ' is-on' : ''}`}
              aria-pressed={chipSize === val}
              disabled={disabled || val > left}
              onClick={() => onPickChip?.(val)}
            >
              <span>{val}</span>
            </button>
          ))}
        </div>
        <div className="rlt-tabs" role="tablist" aria-label="Bet types">
          {(['outside', 'numbers'] as const).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              className={tab === t ? 'is-on' : ''}
              onClick={() => onTab?.(t)}
            >
              {t === 'outside' ? 'Groups' : 'Numbers'}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export const PlayerScreen: GameUi['PlayerScreen'] = ({
  view,
  me,
  sendAction,
  now: clockNow,
  ...props
}) => {
  const v = view as RoulettePlayerView;
  const landed = useLanded(v.settledCount) === v.settledCount;
  const root = useTableChips(v, landed, me);
  const ground = groundArt(useTheme() === 'dark');
  const players = props.players as ScreenPlayer[];
  const countdown = useCountdown(v.deadline, clockNow);

  // Every step of the bet being laid, so the last chip can be taken back.
  const [steps, setSteps] = useState<Map<BetSpot, number>[]>(() => [new Map()]);
  const draft = steps[steps.length - 1]!;
  const [picked, setChipSize] = useState<number>(5);
  const [tab, setTab] = useState<'outside' | 'numbers'>('outside');
  const [busy, setBusy] = useState(false);

  // Reset draft whenever a new spin starts.
  const spinKey = `${v.spin}:${v.phase}`;
  const [seenKey, setSeenKey] = useState(spinKey);
  if (seenKey !== spinKey) {
    setSeenKey(spinKey);
    if (v.phase === 'bet') {
      setSteps([new Map()]);
    }
  }

  const others = players
    .filter((p) => p.id !== me && v.placed?.[p.id]?.length)
    .map((player) => ({ player, bets: v.placed[player.id]! }));
  const myChips = v.chips[me] ?? 0;
  const sizes = chipValues(myChips);
  const chipSize = sizes.includes(picked) ? picked : sizes[1]!;
  const isOut = Boolean(v.out[me]);
  const locked = v.myBets !== null;
  const betting = v.phase === 'bet' && !isOut && !locked;

  const draftTotal = useMemo(() => [...draft.values()].reduce((sum, n) => sum + n, 0), [draft]);
  const draftItems = useMemo<BetItem[]>(
    () => [...draft.entries()].map(([spot, chips]) => ({ spot, chips })),
    [draft],
  );

  const lastTotal = v.myLastBets.reduce((s, b) => s + b.chips, 0);
  const canSameAgain = betting && v.myLastBets.length > 0 && lastTotal <= myChips;

  const send = async (action: RouletteAction) => {
    if (busy) return;
    setBusy(true);
    try {
      await sendAction(action);
    } finally {
      setBusy(false);
    }
  };

  const addSpot = (spot: BetSpot) => {
    if (!betting) return;
    setSteps((past) => {
      const prev = past[past.length - 1]!;
      const remaining = myChips - [...prev.values()].reduce((s, n) => s + n, 0);
      if (remaining <= 0) return past;
      const add = Math.min(chipSize, remaining);
      return [...past, new Map(prev).set(spot, (prev.get(spot) ?? 0) + add)];
    });
  };

  const applySameAgain = () => {
    if (!canSameAgain) return;
    const next = new Map<BetSpot, number>();
    for (const b of mergeBets(v.myLastBets)) {
      next.set(b.spot, b.chips);
    }
    setSteps((past) => [...past, next]);
  };

  const covered = useMemo(
    () => (v.phase === 'bet' ? coverOf(v.myBets?.map((b) => b.spot) ?? [...draft.keys()]) : null),
    [v.phase, v.myBets, draft],
  );

  const activeIds = v.ids.filter((id) => !v.out[id] && (v.chips[id] ?? 0) > 0);
  const lastSpin = v.spin >= v.totalSpins || activeIds.length === 0;

  const ranked = rankedBy(v, landed);
  const myStanding = standingFrac(v.ids, (id) => chipsShown(v, id, landed), me);

  const statusText =
    v.phase === 'over'
      ? 'Final spin complete.'
      : v.phase === 'result' && !landed
        ? 'The wheel is turning.'
        : v.phase === 'result' && v.lastOutcome
          ? `Landed on ${v.lastOutcome.pocket} (${v.lastOutcome.color === 'green' ? 'zero' : v.lastOutcome.color}).`
          : isOut
            ? v.casino
              ? 'Out of chips until the host gives more.'
              : 'Out of play chips. Watching.'
            : locked
              ? `Bets placed. Waiting for ${activeIds.filter((id) => !v.submittedIds.includes(id)).length} more.`
              : draftTotal > 0
                ? `${draftTotal} of ${myChips} chips on ${covered?.size ?? 0} of 37 numbers.`
                : 'Tap spots to bet play chips, or pass.';

  return (
    <div
      className={`rlt rlt--play${v.phase === 'result' ? ' is-result' : ''}`}
      style={ground}
      ref={root}
    >
      <header className="rlt-head">
        <div className="rlt-head__left">
          <strong>
            Spin {Math.min(v.spin, v.totalSpins)} of {v.totalSpins}
          </strong>
          <span className="rlt-head__tag">Play chips only</span>
        </div>
        <div className="rlt-head__right">
          <span className="rlt-purse" data-chips={`purse:${me}`}>
            {chipsShown(v, me, landed)} chips
          </span>
          {v.phase === 'bet' && countdown !== null && (
            <span className="rlt-timer">{countdown}s</span>
          )}
        </div>
      </header>

      <section className="rlt-stage" data-chips="house" aria-label="Wheel of Fortune">
        <FortuneWheel
          pocket={v.lastOutcome?.pocket ?? null}
          settledCount={v.settledCount}
          spinning={v.phase === 'result'}
          landed={landed}
          myStanding={myStanding}
          covered={covered ?? undefined}
        />
        <HistoryStrip history={landed ? v.wheelHistory : v.wheelHistory.slice(0, -1)} />
      </section>

      <aside className="rlt-panel" aria-label="Betting and standings">
        <p className="rlt-status" role="status" aria-live="polite">
          {statusText}
        </p>

        {v.phase === 'bet' && betting && (
          <>
            <BettingBoard
              draft={draft}
              chipSize={chipSize}
              onPickChip={setChipSize}
              onAddSpot={addSpot}
              disabled={!betting || busy}
              maxChips={myChips}
              tab={tab}
              onTab={setTab}
              others={others}
            />
            <div className="rlt-actions">
              <button
                type="button"
                className="rlt-btn"
                disabled={!canSameAgain || busy}
                onClick={applySameAgain}
              >
                Same again
              </button>
              <button
                type="button"
                className="rlt-btn"
                disabled={steps.length < 2 || busy}
                onClick={() => setSteps((past) => past.slice(0, -1))}
              >
                Undo
              </button>
              <button
                type="button"
                className="rlt-btn"
                disabled={draftTotal === 0 || busy}
                onClick={() => setSteps((past) => [...past, new Map()])}
              >
                Clear
              </button>
              <button
                type="button"
                className="rlt-btn is-main"
                disabled={busy}
                onClick={() => void send({ type: 'bet', spin: v.spin, bets: draftItems })}
              >
                {draftTotal > 0 ? `Place bets (${draftTotal})` : 'Pass'}
              </button>
            </div>
          </>
        )}

        {!betting && v.phase !== 'over' && (
          <div className="rlt-kept">
            <BettingBoard
              draft={
                new Map(
                  mergeBets(v.phase === 'bet' ? (v.myBets ?? []) : v.myLastBets).map((b) => [
                    b.spot,
                    b.chips,
                  ]),
                )
              }
              maxChips={chipsShown(v, me, landed)}
              tab={tab}
              onTab={setTab}
              others={others}
              won={v.phase === 'result' && landed ? v.lastOutcome?.pocket : undefined}
            />
          </div>
        )}

        {v.phase === 'result' && landed && v.lastOutcome && (
          <div className="rlt-result">
            <div className={`rlt-outcome-banner is-${v.lastOutcome.color}`}>
              <strong>{v.lastOutcome.pocket}</strong>
              <span>
                {v.lastOutcome.color === 'green'
                  ? 'Green zero'
                  : v.lastOutcome.color === 'red'
                    ? 'Red'
                    : 'Black'}
              </span>
            </div>
            {v.ids.includes(me) && (
              <button
                type="button"
                className="rlt-btn is-main rlt-next"
                disabled={busy}
                onClick={() => void send({ type: 'next', spin: v.spin })}
              >
                {lastSpin ? 'See the final chips' : 'Next spin'}
              </button>
            )}
          </div>
        )}

        <ul className="rlt-players" aria-label="Play chip standings">
          {ranked.map((id) => {
            const p = players.find((x) => x.id === id);
            const ready = v.phase === 'bet' && v.submittedIds.includes(id);
            const res =
              v.phase === 'result' && landed
                ? v.lastOutcome?.entries.find((e) => e.playerId === id)
                : undefined;
            return (
              <li key={id} className={`rlt-player${v.out[id] ? ' is-out' : ''}`}>
                {p && <Token avatar={p.avatar} size={22} away={p.online === false} />}
                <span className="rlt-player__name">{nameOf(players, id, me)}</span>
                {v.out[id] ? (
                  <span className="rlt-badge">Watching</span>
                ) : v.loaned[id] ? (
                  <span className="rlt-badge is-loan">Loan</span>
                ) : ready ? (
                  <span className="rlt-badge">Ready</span>
                ) : null}
                {res && res.staked > 0 && (
                  <span
                    className={`rlt-delta${res.net > 0 ? ' is-pos' : res.net < 0 ? ' is-neg' : ''}`}
                  >
                    {res.net > 0 ? `+${res.net}` : res.net}
                  </span>
                )}
                <strong className="rlt-player__chips" data-chips={`purse:${id}`}>
                  {chipsShown(v, id, landed)}
                </strong>
              </li>
            );
          })}
        </ul>
      </aside>

      <SpinMoment v={v} players={players} me={me} />
    </div>
  );
};

export const TvScreen: GameUi['TvScreen'] = ({ tableView, now: clockNow, ...props }) => {
  const v = tableView as RouletteTableView;
  const landed = useLanded(v.settledCount) === v.settledCount;
  const root = useTableChips(v, landed);
  const ground = groundArt(useTheme() === 'dark');
  const players = props.players as ScreenPlayer[];
  const countdown = useCountdown(v.deadline, clockNow);
  const ranked = rankedBy(v, landed);

  return (
    <div className="rlt rlt-tv" style={ground} ref={root}>
      <div className="rlt-tv__stage" data-chips="house">
        <TableBets v={v} players={players} landed={landed} tv />
        <FortuneWheel
          pocket={v.lastOutcome?.pocket ?? null}
          settledCount={v.settledCount}
          spinning={v.phase === 'result'}
          landed={landed}
        />
      </div>
      <aside className="rlt-tv__side">
        <h2>Roulette</h2>
        <p className="rlt-tv__meta">
          Spin {Math.min(v.spin, v.totalSpins)} of {v.totalSpins} · Play chips only
        </p>
        {v.phase === 'bet' && countdown !== null && (
          <div className="rlt-tv__timer">{countdown}s left</div>
        )}
        <HistoryStrip history={landed ? v.wheelHistory : v.wheelHistory.slice(0, -1)} />
        <ul className="rlt-tv__scores">
          {ranked.map((id) => {
            const p = players.find((x) => x.id === id);
            const ready = v.phase === 'bet' && v.submittedIds.includes(id);
            return (
              <li key={id} className={v.out[id] ? 'is-out' : ''}>
                {p && <Token avatar={p.avatar} size={42} />}
                <span className="rlt-tv__name">{nameOf(players, id)}</span>
                {v.out[id] ? (
                  <span className="rlt-tv__tag">Watching</span>
                ) : v.loaned[id] ? (
                  <span className="rlt-tv__tag">Loan</span>
                ) : ready ? (
                  <span className="rlt-tv__tag">Ready</span>
                ) : null}
                <strong className="rlt-tv__chips" data-chips={`purse:${id}`}>
                  {chipsShown(v, id, landed)}
                </strong>
              </li>
            );
          })}
        </ul>
      </aside>
      <SpinMoment v={v} players={players} tv />
    </div>
  );
};

export const WatchScreen: NonNullable<GameUi['WatchScreen']> = ({ tableView, players }) => {
  const v = tableView as RouletteTableView;
  const landed = useLanded(v.settledCount) === v.settledCount;
  const root = useTableChips(v, landed);
  const ground = groundArt(useTheme() === 'dark');
  const ps = players as ScreenPlayer[];
  const ranked = rankedBy(v, landed);
  return (
    <div className="rlt rlt-watch" style={ground} ref={root}>
      <header className="rlt-head">
        <div className="rlt-head__left">
          <strong>
            Spin {Math.min(v.spin, v.totalSpins)} of {v.totalSpins}
          </strong>
          <span className="rlt-head__tag">Watching · Play chips</span>
        </div>
      </header>
      <div className="rlt-watch__stage" data-chips="house">
        <TableBets v={v} players={players as ScreenPlayer[]} landed={landed} />
        <FortuneWheel
          pocket={v.lastOutcome?.pocket ?? null}
          settledCount={v.settledCount}
          spinning={v.phase === 'result'}
          landed={landed}
        />
        <HistoryStrip history={landed ? v.wheelHistory : v.wheelHistory.slice(0, -1)} />
      </div>
      <ul className="rlt-watch__list">
        {ranked.map((id) => {
          const p = ps.find((x) => x.id === id);
          return (
            <li key={id} className="rlt-player">
              {p && <Token avatar={p.avatar} size={22} />}
              <span className="rlt-player__name">{nameOf(ps, id)}</span>
              {v.loaned[id] && <span className="rlt-badge is-loan">Loan</span>}
              <strong className="rlt-player__chips" data-chips={`purse:${id}`}>
                {chipsShown(v, id, landed)}
              </strong>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

function ChipsReveal({
  rv,
  players,
  tv,
}: {
  rv: RouletteReveal;
  players: ScreenPlayer[];
  tv?: boolean;
}) {
  const ranked = [...rv.ids].sort((a, b) => (rv.chips[b] ?? 0) - (rv.chips[a] ?? 0));
  return (
    <div className={`rlt rlt-reveal${tv ? ' rlt-reveal--tv' : ''}`}>
      <HistoryStrip history={rv.wheelHistory} />
      <ul className="rlt-reveal__list">
        {ranked.map((id) => {
          const p = players.find((x) => x.id === id);
          return (
            <li key={id}>
              {p && <Token avatar={p.avatar} size={tv ? 42 : 24} />}
              <span>{p?.name ?? 'Someone'}</span>
              {rv.loaned[id] && <span className="rlt-badge is-loan">Loan</span>}
              <strong>{rv.chips[id] ?? 0} play chips</strong>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export const Reveal: NonNullable<GameUi['Reveal']> = ({ result, players }) => (
  <ChipsReveal rv={result.reveal as RouletteReveal} players={players} />
);

export const TvReveal: NonNullable<GameUi['TvReveal']> = ({ result, players }) => (
  <ChipsReveal rv={result.reveal as RouletteReveal} players={players} tv />
);
