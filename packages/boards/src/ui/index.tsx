'use client';
import { useEffect, useState, type ComponentType, type ReactNode, type CSSProperties } from 'react';
import { useTheme, useMoment, VerdictMoment, type GameUi } from '@jackdaw/ui';
import type { TvScreenProps } from '@jackdaw/engine';
import { seat, wins, type View, type Board, type Action } from '../index';
export { Grid } from './grid';
import './table.css';
export interface Screen<P extends Board> extends TvScreenProps<View<P>> {
  me?: string;
  sendAction?: (a: Action) => Promise<boolean>;
  tv?: boolean;
}
export function screens<P extends Board>(Game: ComponentType<Screen<P>>) {
  return {
    fit: true,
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
      if (left) handle = window.setTimeout(update, (left % 1000 || 1000) + 5);
    }
    update();
    return () => clearTimeout(handle);
  }, [ms, since, now]);
  const secs = Math.ceil((since === undefined ? ms : time) / 1000);
  return (
    <b>
      {Math.floor(secs / 60)}:{String(secs % 60).padStart(2, '0')}
    </b>
  );
}
function Moment({
  outcome,
  title,
  detail,
  tv,
  dismiss,
}: {
  outcome: 'win' | 'draw' | 'loss' | 'reveal';
  title: string;
  detail: string;
  tv?: boolean;
  dismiss: () => void;
}) {
  const [ready, set] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => set(true), 580);
    return () => clearTimeout(id);
  }, []);
  return ready ? (
    <VerdictMoment
      title={title}
      detail={detail}
      outcome={outcome}
      size={tv ? 'tv' : 'phone'}
      onDone={dismiss}
    />
  ) : null;
}
export function Table<P extends Board>({
  screen,
  world,
  labels,
  art,
  children,
  extra,
  controls,
  status,
  record,
}: {
  screen: Screen<P>;
  world: string;
  labels: string[];
  art: ReactNode;
  children: ReactNode;
  extra?: ReactNode;
  controls?: ReactNode;
  status?: string;
  record?: ReactNode;
}) {
  const { tableView: t, me, players, sendAction: send, now, tv } = screen;
  const theme = useTheme(),
    [fresh, dismiss] = useMoment(t.rounds.length);
  const [menu, setMenu] = useState<'options' | 'resign' | null>(null);
  const name = (i: number) => players.find((p) => p.id === t.ids[i])?.name ?? 'Away';
  const turn = seat(t.p.turn),
    mine = active(screen),
    offer = t.offer,
    asking = offer && t.ids[seat(offer.side)] === me;
  const last = t.rounds.at(-1),
    win = last && last.winner ? t.ids[seat(last.winner)] : undefined;
  const title = win ? name(seat(last!.winner)) + ' wins' : 'Draw';
  const action = (a: Action) => {
    setMenu(null);
    void send?.(a);
  };
  return (
    <section className={'jdduel ' + world + (tv ? ' jdduel-tv' : '')} data-look={theme}>
      <div className="jdduel-stage">{children}</div>
      <aside className="jdduel-rail">
        <div className="jdduel-print">{art}</div>
        <div className="jdduel-seats">
          {t.ids.map((id, i) => (
            <div key={id} data-turn={turn === i && !t.pauseUntil}>
              <span>{id === me ? 'You' : name(i)}</span>
              <strong>
                {labels[i]}
                {t.bestOf > 1 ? ' · ' + wins(t.rounds, i ? -1 : 1) : ''}
              </strong>
              {t.time.length > 0 && (
                <Clock
                  now={now}
                  ms={t.time[i]!}
                  since={turn === i && !t.pauseUntil ? t.since : undefined}
                />
              )}
            </div>
          ))}
        </div>
        <div className="jdduel-note" role="status">
          {t.pauseUntil ? title : mine ? 'Your move' : name(turn) + ' to move'}
          {status && !t.pauseUntil ? ' · ' + status : ''}
        </div>
        {extra}
        <div className="jdduel-latest">
          {t.pauseUntil ? last?.reason : (t.log.at(-1) ?? labels[turn] + ' opens')}
        </div>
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
                <button disabled={!t.canUndo} onClick={() => action({ type: 'undo' })}>
                  Undo
                </button>
                <button onClick={() => action({ type: 'draw' })}>Offer draw</button>
                <button onClick={() => setMenu('resign')}>Resign</button>
                <button onClick={() => setMenu(null)}>Back</button>
              </>
            ) : (
              <>
                {controls}
                <button onClick={() => setMenu('options')}>Options</button>
              </>
            )}
          </div>
        )}
      </aside>
      {fresh !== null && last && t.pauseUntil && (
        <Moment
          key={fresh}
          tv={tv}
          title={title}
          detail={last.reason}
          dismiss={dismiss}
          outcome={!me ? 'reveal' : !win ? 'draw' : win === me ? 'win' : 'loss'}
        />
      )}
    </section>
  );
}
export const style = (vars: Record<string, string | number>) => vars as CSSProperties;
