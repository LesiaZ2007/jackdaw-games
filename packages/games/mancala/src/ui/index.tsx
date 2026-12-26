'use client';
import { helper } from './helper';
import { useState, type CSSProperties } from 'react';
import { Table, active, screens, style, type Screen } from '@jackdaw/boards/ui';
import { SolidBoard, Switches, useFlat } from '@jackdaw/boards/solid';
import { usePrefersReducedMotion, useTheme, type GameUi } from '@jackdaw/ui';
import { options, pitsOf, sow, storeOf } from '../sow';
import type { Mancala } from '../rules';
import { DEEP, count, hollow, openTray, sizeOf } from './scene';
import './tray.css';

/** Hollow centers on the carved tray, as shares of its length and width. */
const ALONG = [0.199, 0.323, 0.448, 0.572, 0.696, 0.819];
function place(i: number) {
  if (i === 6) return [0.933, 0.503] as const;
  if (i === 13) return [0.077, 0.503] as const;
  return i < 6 ? ([ALONG[i]!, 0.719] as const) : ([ALONG[12 - i]!, 0.279] as const);
}
/** Seed k's resting place in a hollow, from its center, as a share of the hollow. */
function rest(k: number, store: boolean): CSSProperties {
  const far = Math.sqrt((k + 0.45) / (store ? 34 : 13)),
    turn = k * 2.39996 + 0.7,
    reach = Math.min(far, 0.98) * 34;
  return style({
    '--x': 50 + Math.cos(turn) * reach + '%',
    '--y': 50 + Math.sin(turn) * reach + '%',
    '--spin': ((k * 47) % 180) + 'deg',
  });
}
const STEP = 115;
const label = (i: number, n: number) =>
  (i % 7 === 6 ? 'Store' : 'Pit ' + ((i % 7) + 1)) +
  (i < 7 ? ', South, ' : ', North, ') +
  n +
  (n === 1 ? ' seed' : ' seeds');

function Tray({
  p,
  revision,
  near,
  picked,
  tap,
}: {
  p: Mancala;
  revision: number;
  near: number;
  picked?: number;
  tap?: (i: number) => void;
}) {
  // Seeds only drop in for a move seen on this screen, not when it opens or an undo lands.
  const [seen, setSeen] = useState(revision),
    [fresh, setFresh] = useState(false);
  if (seen !== revision) {
    setSeen(revision);
    setFresh(revision > seen);
  }
  const ghost = picked === undefined ? undefined : sow(p.cells, p.turn, picked);
  const landing = ghost?.path.at(-1);
  return (
    <div className="mnctray" role="group" aria-label="Board">
      <span className="mnctray-wood" />
      {p.cells.map((n, i) => {
        const store = i % 7 === 6,
          [u, v] = place(near === 1 ? i : (i + 7) % 14),
          own = pitsOf(p.turn).includes(i),
          open = !!tap && own && n > 0,
          drops = p.path.flatMap((at, k) => (at === i ? [k] : [])),
          haul = p.took && i === storeOf(-p.turn) ? p.took : 0;
        const row = near === 1 ? i < 6 : i > 6;
        return (
          <button
            key={i}
            type="button"
            className="mnctray-pit"
            data-store={store}
            data-row={row ? 'near' : 'far'}
            data-open={open}
            data-picked={i === picked}
            data-land={i === landing}
            data-last={picked === undefined && i === p.last?.to}
            disabled={!open}
            aria-label={label(i, n)}
            style={style({ '--u': u, '--v': v })}
            onClick={() => tap?.(i)}
          >
            <span className="mnctray-bowl">
              {Array.from({ length: n }, (_, k) => {
                // The newest seeds sit on top: sown ones first, then anything captured.
                const back = n - 1 - k,
                  late = back < haul,
                  order = late ? undefined : drops[drops.length - 1 - (back - haul)];
                const wait = late ? p.path.length + 1 : order;
                return (
                  <i
                    key={k}
                    data-tone={k % 3}
                    className={fresh && wait !== undefined ? 'mnctray-drop' : undefined}
                    style={{
                      ...rest(k, store),
                      ...(wait === undefined ? {} : { animationDelay: wait * STEP + 'ms' }),
                    }}
                  />
                );
              })}
            </span>
            <b>{n}</b>
          </button>
        );
      })}
    </div>
  );
}
const Seed = ({ hollow }: { hollow?: boolean }) => (
  <svg viewBox="0 0 40 40" aria-hidden="true">
    <ellipse
      cx="20"
      cy="20"
      rx="16"
      ry="11"
      transform="rotate(-32 20 20)"
      fill={hollow ? 'none' : 'currentColor'}
      stroke="currentColor"
      strokeWidth="3"
    />
    <path
      d="M11 26Q20 21 28 13"
      fill="none"
      stroke={hollow ? 'currentColor' : 'var(--ground)'}
      strokeWidth="2.4"
      strokeLinecap="round"
    />
  </svg>
);

function Game(screen: Screen<Mancala>) {
  const { tableView: t, sendAction, me } = screen,
    p = t.p,
    mine = active(screen);
  const [pick, set] = useState<number>(),
    [seen, setSeen] = useState(t.ply);
  if (seen !== t.ply) {
    setSeen(t.ply);
    set(undefined);
  }
  // The pit stays picked until the move is in, and nothing else can be sown meanwhile.
  const [sending, setSending] = useState(false);
  const can = options(p.cells, p.turn);
  const ghost = mine && pick !== undefined ? sow(p.cells, p.turn, pick) : undefined;
  const send = async () => {
    if (pick === undefined || !sendAction || sending) return;
    setSending(true);
    await sendAction({ type: 'move', to: pick });
    setSending(false);
  };
  const calm = usePrefersReducedMotion(),
    flat = useFlat('mancala'),
    dark = useTheme() === 'dark',
    [fails, failed] = useState(0),
    [ground, setGround] = useState<HTMLElement | null>(null);
  const canTurn = !calm && fails < 3,
    solid = canTurn && flat === false,
    over = !!t.pauseUntil || !!screen.result,
    near = me === t.ids[1] ? -1 : 1;
  const tap =
    mine && !sending
      ? (i: number) => (i === pick ? void send() : can.includes(i) ? set(i) : undefined)
      : undefined;
  return (
    <Table
      screen={screen}
      world="mncmat"
      shape={1}
      art={solid && <div className="solid-ground" ref={setGround} aria-hidden="true" />}
      sides={[
        { name: 'South', mark: <Seed />, score: p.cells[6] },
        { name: 'North', mark: <Seed hollow />, score: p.cells[13] },
      ]}
      latest={
        ghost
          ? ghost.took
            ? 'Captures ' + ghost.took
            : ghost.again
              ? 'Ends in your store: go again'
              : ghost.over
                ? 'Ends the game'
                : 'Sows ' + ghost.path.length
          : undefined
      }
      extra={
        <>
          {t.pauseUntil && t.rounds.at(-1)?.reason.includes('seeds to') && (
            <p className="mncmat-margin">
              By <b>{Math.abs(p.cells[6]! - p.cells[13]!)}</b>
            </p>
          )}
          {!screen.result && flat !== null && (
            <Switches game="mancala" flat={!solid} canTurn={canTurn} />
          )}
        </>
      }
      controls={
        mine && (
          <button disabled={pick === undefined || sending} onClick={() => void send()}>
            Sow {pick !== undefined && p.cells[pick]}
          </button>
        )
      }
    >
      {solid ? (
        <SolidBoard
          key={fails}
          ground={ground}
          open={openTray}
          deep={DEEP}
          input={{
            cells: p.cells,
            by: p.again ? p.turn : -p.turn,
            from: p.last?.from,
            last: p.last?.to,
            pick: mine ? pick : undefined,
            land: ghost?.path.at(-1),
            open: mine ? can : [],
            revision:
              t.ply +
              1000 * (t.rounds.length - (over && t.rounds.length ? 1 : 0)) +
              (over ? 0.5 : 0),
            dark,
            flip: near < 0,
          }}
          spots={p.cells.map((n, i) => {
            const [r, d] = sizeOf(i);
            return { ...hollow(i), r, d, label: label(i, n) };
          })}
          last={p.last?.to}
          tap={tap}
          onFail={() => failed((n) => n + 1)}
        >
          {p.cells.map((n, i) => {
            const { x, z } = count(i, near);
            return (
              <b
                key={i}
                className="mnctray-count"
                data-store={i % 7 === 6}
                aria-hidden="true"
                style={{
                  left: 50 + ((x * near) / 8) * 100 + '%',
                  top: 50 + ((z * near) / (2 * DEEP)) * 100 + '%',
                }}
              >
                {n}
              </b>
            );
          })}
        </SolidBoard>
      ) : flat === null ? null : (
        <Tray p={p} revision={t.ply} near={near} picked={mine ? pick : undefined} tap={tap} />
      )}
    </Table>
  );
}

export const mancalaUi: GameUi = {
  helper,
  ...screens(Game),
  art: { band: 'gules', field: 'semee', glyph: 'pits' },
  optionHelp: {
    seeds: 'Three is quick; five makes for long laps.',
  },
  about: {
    description:
      'Two rows of hollows and a store at each end. Scoop up one of your pits, drop the seeds around the board one by one, and plan where the last one lands.',
    pictures: [
      {
        src: '/games/mancala/phone.webp',
        alt: 'Mancala on a phone: a green glazed tray of seeds on rush matting.',
      },
      {
        src: '/games/mancala/desktop.webp',
        alt: 'Mancala on a laptop: a green glazed tray of seeds on rush matting, with every pit counted.',
        desktop: true,
      },
    ],
    steps: [
      'Pick one of your six pits. Its seeds drop one at a time into the next pits and your own store.',
      'If the last seed lands in your store, go again.',
      'If it lands in an empty pit of yours, take it and everything in the pit across.',
      'When one side runs out, the other keeps what is left. Most seeds wins.',
    ],
    credit: 'Traditional. This is the two-row game often called Kalah.',
  },
};
