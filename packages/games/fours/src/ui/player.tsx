'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { clockMs, useMoment, type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import { finished, pointsOf, ranking, tookOf } from '@jackdaw/race';
import { LastCall, Lanes, LaterVerdict, place, useTick } from '@jackdaw/race/ui';
import { MISTAKES, type FoursAction, type FoursPlayerView } from '../rules';
import { Blocks, Spares } from './blocks';
import './fours.css';

const sixteen = () => Array.from({ length: 16 }, (_, i) => i);

/** Four of a Kind on a phone: the blocks fill the screen. Picking and shuffling stay here. */
export const PlayerScreen: GameUi['PlayerScreen'] = ({
  view,
  sendAction,
  now,
  reactions,
  ...props
}) => {
  const v = view as FoursPlayerView;
  const players = props.players as ScreenPlayer[];
  const solo = v.run.players.length === 1;
  const doneAll = finished(v.run, v.me);
  const [picks, setPicks] = useState<{ board: number; drawers: number[] }>({
    board: v.board,
    drawers: [],
  });
  const [layout, setLayout] = useState({ board: v.board, order: sixteen() });
  const [busy, setBusy] = useState(false);
  const [stuck, setStuck] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  useTick();

  const [doneNow, dismiss] = useMoment(v.board);
  const closing = doneNow !== null && doneNow > 0;
  const showing = (closing || doneAll) && v.previous ? v.previous : v.cabinet!;
  const shownBoard = showing === v.cabinet ? v.board : v.board - 1;
  const won = v.run.done[v.me]?.at(-1)?.won ?? false;

  const locked = useMemo(() => new Set(showing.groups.flatMap((g) => g.drawers)), [showing.groups]);
  const picked =
    picks.board === shownBoard && !closing && !doneAll
      ? picks.drawers.filter((d) => !locked.has(d))
      : [];
  const order = layout.board === shownBoard ? layout.order : sixteen();
  const left = MISTAKES - showing.mistakes;

  const pick = (d: number) => {
    if (busy || closing || doneAll) return;
    setNote(null);
    setPicks({
      board: v.board,
      drawers: picked.includes(d)
        ? picked.filter((x) => x !== d)
        : picked.length < 4
          ? [...picked, d]
          : picked,
    });
  };
  const shuffle = () => {
    const next = order.filter((d) => !locked.has(d));
    for (let i = next.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [next[i], next[j]] = [next[j]!, next[i]!];
    }
    setLayout({ board: v.board, order: next });
  };
  const clear = useCallback(() => setPicks({ board: v.board, drawers: [] }), [v.board]);
  const jam = (text: string | null) => {
    setNote(text);
    setStuck(true);
  };
  useEffect(() => {
    if (!stuck) return;
    const t = setTimeout(() => setStuck(false), 460);
    return () => clearTimeout(t);
  }, [stuck]);
  // A wrong four shakes where it is; it stays picked so one word can be swapped.
  const [turn] = useMoment(v.cabinet && v.cabinet.miss ? v.board * 10 + v.cabinet.turns : -1);
  useEffect(() => {
    if (turn === null || turn < 0) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the server's answer starts the shake
    setStuck(true);
    setNote(v.cabinet?.miss?.near ? 'One away' : 'Not a set');
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per new wrong try
  }, [turn]);

  const sort = async () => {
    if (busy || picked.length !== 4 || !v.cabinet) return;
    setBusy(true);
    setNote(null);
    const ok = await sendAction({
      type: 'group',
      board: v.board,
      turn: v.cabinet.turns,
      drawers: picked,
    } satisfies FoursAction);
    setBusy(false);
    if (!ok) jam(null);
  };

  return (
    <div className="fok fok--phone">
      <div className={`fok-main${solo ? ' is-solo' : ''}`}>
        <section className="fok-board">
          <header className="fok-head">
            <b>
              {v.run.count > 1
                ? `Puzzle ${shownBoard + 1} of ${v.run.count}`
                : 'Four groups of four'}
            </b>
            <LastCall run={v.run} me={v.me} now={now} />
            <time>{clockMs(doneAll ? tookOf(v.run, v.me) : now() - v.since)}</time>
          </header>
          <Blocks
            key={shownBoard}
            c={showing}
            order={order}
            picked={picked}
            onPick={closing || doneAll ? undefined : pick}
            shake={stuck}
          />
          <div className="fok-foot">
            <span className="fok-foot__note" role="status">
              {doneAll
                ? solo
                  ? 'All found'
                  : `${place(ranking(v.run).indexOf(v.me))} place`
                : (note ?? (picked.length === 4 ? 'Try these four' : 'Find four that go together'))}
            </span>
            <Spares left={left} of={MISTAKES} />
          </div>
        </section>
        {!doneAll && (
          <div className="fok-tools">
            <button type="button" className="fok-btn" onClick={shuffle}>
              Shuffle
            </button>
            <button
              type="button"
              className="fok-btn"
              onClick={clear}
              disabled={picked.length === 0}
            >
              Clear
            </button>
            <button
              type="button"
              className="fok-btn is-main"
              onClick={() => void sort()}
              disabled={picked.length !== 4 || busy}
            >
              Match
            </button>
          </div>
        )}
        {!solo && (
          <aside className="fok-side">
            <Lanes
              run={v.run}
              players={players}
              me={v.me}
              now={now}
              reactions={reactions}
              extra={(id) => (
                <span className="fok-tally">
                  {v.tally[id]!.found.map((k) => (
                    <i key={k} className={`fok-k${k}`} />
                  ))}
                </span>
              )}
            />
          </aside>
        )}
      </div>
      {closing && (
        <LaterVerdict
          key={doneNow}
          outcome={won ? 'win' : 'loss'}
          title={
            won ? (v.previous?.mistakes ? 'All four found' : 'Not one mistake') : 'Out of tries'
          }
          detail={
            won ? `${pointsOf(v.run, v.me)} points so far.` : 'Here is how they went together.'
          }
          after={won ? 2100 : 2600}
          ms={2600}
          onDone={dismiss}
        />
      )}
    </div>
  );
};
