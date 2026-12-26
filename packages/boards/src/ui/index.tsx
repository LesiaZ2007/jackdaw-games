'use client';
import { useEffect, useState, type ComponentType, type ReactNode, type CSSProperties } from 'react';
import {
  Token,
  useTheme,
  type GameUi,
  type GameResultsProps,
  type ScreenPlayer,
} from '@jackdaw/ui';
import type { TvScreenProps } from '@jackdaw/engine';
import { seat, wins, type View, type Board, type Action } from '../index';
export { Grid } from './grid';
import './table.css';
export interface Screen<P extends Board> extends TvScreenProps<View<P>> {
  me?: string;
  sendAction?: (a: Action) => Promise<boolean>;
  tv?: boolean;
  result?: boolean;
}
export function screens<P extends Board>(Game: ComponentType<Screen<P>>) {
  function Final({
    result,
    players,
    me,
    tv,
  }: Pick<GameResultsProps, 'result' | 'players' | 'me'> & { tv?: boolean }) {
    const board = (result.reveal as { board?: View<P> } | null)?.board;
    if (!board) return <p>{result.summary}</p>;
    return (
      <Game
        tableView={board}
        players={players}
        me={me ?? undefined}
        tv={tv}
        reactions={[]}
        now={() => board.since}
        result
      />
    );
  }
  return {
    // The final position, inside Jackdaw's own results with the recap and the night's scores.
    Reveal: (props) => (
      <div className="jdduel-final">
        <Final {...props} me={null} />
      </div>
    ),
    TvReveal: (props) => <Final {...props} me={null} tv />,
    fit: true,
    edge: true,
    PlayerScreen: (props) => <Game {...props} />,
    WatchScreen: (props) => <Game {...props} />,
    TvScreen: (props) => <Game {...props} tv />,
  } satisfies Partial<GameUi>;
}
export function active<P extends Board>({ tableView: t, me }: Screen<P>) {
  return !t.pauseUntil && me === t.ids[seat(t.p.turn)];
}
function Clock({ ms, since, now }: { ms: number; since?: number; now: () => number }) {
  const [time, set] = useState(ms);
  useEffect(() => {
    if (since === undefined) return;
    let handle: number;
    function update() {
      const left = Math.max(0, ms + since! - now());
      set(left);
      if (left)
        handle = window.setTimeout(
          update,
          Math.min(left, left <= 20000 ? 100 : left % 1000 || 1000) + 2,
        );
    }
    update();
    return () => clearTimeout(handle);
  }, [ms, since, now]);
  const left = since === undefined ? ms : time,
    urgent = left < 20000;
  const secs = Math.ceil(left / 1000);
  return (
    <b data-urgent={urgent}>
      {urgent
        ? (Math.ceil(left / 100) / 10).toFixed(1) + 's'
        : Math.floor(secs / 60) + ':' + String(secs % 60).padStart(2, '0')}
    </b>
  );
}
/** What a side is called, the piece it plays, and what it has won so far. */
export interface Side {
  name: string;
  mark: ReactNode;
  score?: ReactNode;
  tray?: ReactNode;
}
/**
 * The scene every duel shares: the board as large as the screen allows, the two sides, and what
 * can be done now. Each game's stylesheet turns it into a place of its own.
 */
export function Table<P extends Board>({
  screen,
  world,
  sides,
  shape,
  art,
  children,
  extra,
  controls,
  status,
  latest,
  record,
  vars,
}: {
  screen: Screen<P>;
  world: string;
  sides: [Side, Side];
  /** Columns over rows. */
  shape: number;
  art?: ReactNode;
  children: ReactNode;
  extra?: ReactNode;
  controls?: ReactNode;
  status?: string;
  latest?: ReactNode;
  record?: ReactNode;
  vars?: Record<string, string | number>;
}) {
  const { tableView: t, me, players, sendAction: send, now, tv } = screen;
  const theme = useTheme();
  const [menu, setMenu] = useState<'options' | 'resign' | null>(null);
  const name = (i: number) => players.find((p) => p.id === t.ids[i])?.name ?? 'Away';
  // The players' own crests, where the screen knows them.
  const crest = (i: number) =>
    (players as Partial<ScreenPlayer>[]).find((p) => p.id === t.ids[i])?.avatar;
  const turn = seat(t.p.turn),
    mine = active(screen),
    offer = t.offer,
    asking = offer && t.ids[seat(offer.side)] === me;
  const last = t.rounds.at(-1);
  const series = screen.result && t.bestOf > 1;
  const winner = series ? Math.sign(wins(t.rounds, 1) - wins(t.rounds, -1)) : last?.winner;
  const win = winner ? t.ids[seat(winner)] : undefined;
  const playing = me && t.ids.includes(me);
  const outcome = !win
    ? 'Draw'
    : playing
      ? win === me
        ? 'You won'
        : 'You lost'
      : name(seat(winner!)) + ' wins';
  const title =
    outcome + (series ? ' · Series' : t.bestOf > 1 ? ' · Board ' + t.rounds.length : '');
  const action = (a: Action) => {
    setMenu(null);
    void send?.(a);
  };
  // Your own side sits nearest you, as it would across a real board.
  const near = me === t.ids[1] ? 1 : 0;
  return (
    <section
      className={'jdduel ' + world + (tv ? ' jdduel-tv' : '')}
      data-look={theme}
      style={{ '--shape': shape, ...vars } as CSSProperties}
    >
      <div className="jdduel-table">
        <div className="jdduel-stage">{children}</div>
        {art}
        {t.ids.map((id, i) => (
          <div
            key={id}
            className="jdduel-seat"
            data-place={i === near ? 'near' : 'far'}
            data-side={i}
            data-seal={!!t.pauseUntil && (!win || win === id)}
            data-turn={turn === i && !t.pauseUntil}
          >
            <span className="jdduel-mark" data-crest={!!crest(i)}>
              {crest(i) && <Token avatar={crest(i)!} />}
              <span className="jdduel-plays">{sides[i]!.mark}</span>
            </span>
            <span className="jdduel-who">
              <b>{id === me ? 'You' : name(i)}</b>
              <small>
                {sides[i]!.name}
                {t.bestOf > 1 ? ' · ' + wins(t.rounds, i ? -1 : 1) + ' won' : ''}
              </small>
            </span>
            {sides[i]!.score !== undefined && (
              <strong className="jdduel-score">{sides[i]!.score}</strong>
            )}
            {t.time.length > 0 && (
              <span className="jdduel-clock">
                <Clock
                  now={now}
                  ms={t.time[i]!}
                  since={turn === i && t.ply >= 2 && !t.pauseUntil ? t.since : undefined}
                />
              </span>
            )}
            {sides[i]!.tray}
          </div>
        ))}
        <div className="jdduel-mid" data-final={!!t.pauseUntil}>
          <p className="jdduel-note" role="status">
            {t.pauseUntil ? title : mine ? 'Your move' : name(turn) + ' to move'}
          </p>
          <p className="jdduel-latest">
            {t.pauseUntil
              ? [last?.reason, series ? wins(t.rounds, 1) + '–' + wins(t.rounds, -1) : undefined]
                  .filter(Boolean)
                  .join(' · ')
              : [status, latest ?? t.log.at(-1)].filter(Boolean).join(' · ') ||
                sides[turn]!.name + ' opens'}
          </p>
          {extra}
          {record}
          {send && !t.pauseUntil && (
            <div className="jdduel-tools">
              {offer ? (
                <>
                  <span>
                    {asking
                      ? offer.type === 'draw'
                        ? 'Draw offered'
                        : 'Undo requested'
                      : offer.type === 'draw'
                        ? 'Draw?'
                        : 'Undo?'}
                  </span>
                  {!asking && <button onClick={() => action({ type: 'accept' })}>Accept</button>}
                  <button onClick={() => action({ type: 'decline' })}>
                    {asking ? 'Cancel' : 'Decline'}
                  </button>
                </>
              ) : menu === 'resign' ? (
                <>
                  <button onClick={() => action({ type: 'resign' })}>Resign game</button>
                  <button onClick={() => setMenu(null)}>Cancel</button>
                </>
              ) : menu ? (
                <>
                  {!t.time.length && (
                    <button disabled={!t.canUndo} onClick={() => action({ type: 'undo' })}>
                      Undo
                    </button>
                  )}
                  <button onClick={() => action({ type: 'draw' })}>Offer draw</button>
                  <button onClick={() => setMenu(null)}>Back</button>
                  <button className="jdduel-danger" onClick={() => setMenu('resign')}>
                    Resign
                  </button>
                </>
              ) : (
                <>
                  {controls}
                  <button onClick={() => setMenu('options')}>Options</button>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
export const style = (vars: Record<string, string | number>) => vars as CSSProperties;
