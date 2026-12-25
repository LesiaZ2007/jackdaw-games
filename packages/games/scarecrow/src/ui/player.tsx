'use client';

import { useCallback, useState } from 'react';
import { clockMs, useMoment, type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import { finished, pointsOf, ranking, tookOf } from '@jackdaw/race';
import { LastCall, Lanes, LaterVerdict, place, useTick } from '@jackdaw/race/ui';
import type { ScarecrowAction, ScarecrowPlayerView } from '../rules';
import { Keys } from './keys';
import { Fence, Phrase, spoken } from './parts';
import { Swaps } from './swaps';
import { Turns } from './turns';
import './scarecrow.css';

export const PlayerScreen: GameUi['PlayerScreen'] = (props) => {
  const v = props.view as ScarecrowPlayerView;
  return v.swap ? <Swaps {...props} /> : v.setting ? <Turns {...props} /> : <Race {...props} />;
};

/** Hangman on a phone: the phrase on its rules, the fence below it, and the letters. */
const Race: GameUi['PlayerScreen'] = ({ view, sendAction, now, reactions, ...props }) => {
  const v = view as ScarecrowPlayerView;
  const players = props.players as ScreenPlayer[];
  const solo = v.run.players.length === 1;
  const doneAll = finished(v.run, v.me);
  const [sent, setSent] = useState<{ board: number; letter: string } | null>(null);
  useTick();

  // The finished phrase stays up under the verdict, then the next one takes its place.
  const [freshBoard, dismiss] = useMoment(v.board);
  const last = v.finished.at(-1);
  const closing = freshBoard !== null && freshBoard > 0;
  const showing = (closing || doneAll) && last ? last : v.phrase!;
  const over = showing.answer !== undefined;
  const shownBoard = over ? v.board - 1 : v.board;
  const live = !over;

  const say = useCallback(
    async (letter: string) => {
      if (!live || sent || v.phrase!.hits.includes(letter) || v.phrase!.misses.includes(letter))
        return;
      setSent({ board: v.board, letter });
      await sendAction({ type: 'letter', board: v.board, letter } satisfies ScarecrowAction);
      setSent(null);
    },
    [live, sent, sendAction, v.board, v.phrase],
  );
  return (
    <div className="scw scw--phone">
      <div className={`scw-main${solo ? ' is-solo' : ''}`}>
        <header className="scw-head">
          <b>{showing.kind}</b>
          <span>
            {doneAll && !solo
              ? `${place(ranking(v.run).indexOf(v.me))} place`
              : v.run.count > 1
                ? `${shownBoard + 1} of ${v.run.count}`
                : ''}
          </span>
          <LastCall run={v.run} me={v.me} now={now} />
          <time>{clockMs(doneAll ? tookOf(v.run, v.me) : now() - v.since)}</time>
        </header>
        <div className={`scw-stage${over && showing.won ? ' is-won' : ''}`} key={shownBoard}>
          <Phrase words={showing.words} lost={over && !showing.won} label={spoken(showing)} />
        </div>
        <Fence
          key={`fence${shownBoard}`}
          crows={showing.misses.length}
          gone={over ? (showing.won ? 'won' : 'lost') : undefined}
        />
        {live && <Keys phrase={showing} sent={sent?.letter} say={(c) => void say(c)} />}
        {doneAll && (
          <ol className="scw-said" aria-label="Your phrases">
            {v.finished.map((f, i) => (
              <li key={i}>
                <b>{f.answer}</b> <span>{v.run.done[v.me]![i]!.note}</span>
              </li>
            ))}
          </ol>
        )}
        {!solo && (
          <aside className="scw-side">
            <Lanes
              run={v.run}
              players={players}
              me={v.me}
              now={now}
              reactions={reactions}
              extra={(id) => (
                <span className="scw-count" aria-label={`${v.progress[id]!.crows} crows`}>
                  <i className="scw-crow" />
                  {v.progress[id]!.crows}
                </span>
              )}
            />
          </aside>
        )}
      </div>
      {closing && last && (
        <LaterVerdict
          key={freshBoard}
          outcome={last.won ? 'win' : 'loss'}
          title={last.answer!}
          detail={
            last.won
              ? `${last.misses.length === 0 ? 'Not a crow in sight' : last.misses.length === 1 ? 'One crow' : `${last.misses.length} crows`}. ${pointsOf(v.run, v.me)} points so far.`
              : 'The crows got it.'
          }
          after={last.won ? 1500 : 2300}
          ms={2600}
          onDone={dismiss}
        />
      )}
    </div>
  );
};
