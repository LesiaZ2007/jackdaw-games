'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { clockMs, useMoment, type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import { finished, pointsOf, ranking, tookOf } from '@jackdaw/race';
import { LastCall, Lanes, LaterVerdict, place, useTick } from '@jackdaw/race/ui';
import { letterMarks } from '../marks';
import type { InklingAction, InklingPlayerView } from '../rules';
import { Pattern, Proof } from './proof';
import { TypeCase } from './keys';
import { Word } from './letter';
import './inkling.css';

/**
 * Inkling on a phone: the paper runs to every edge, with the type case set along the bottom. Letters are typed on
 * the phone and only a finished guess goes to the server, which marks it.
 */
export const PlayerScreen: GameUi['PlayerScreen'] = ({
  view,
  sendAction,
  now,
  reactions,
  ...props
}) => {
  const v = view as InklingPlayerView;
  const players = props.players as ScreenPlayer[];
  const solo = v.run.players.length === 1;
  const doneAll = finished(v.run, v.me);
  const at = `${v.board}:${v.guesses.length}`;
  const [draft, setDraft] = useState({ at, word: '' });
  const word = draft.at === at ? draft.word : '';
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState(0);
  const [shaking, setShaking] = useState(false);
  const [short, setShort] = useState(false);
  useTick();

  // A line printed since this screen opened is inked with the roller; a refresh inks nothing.
  const printed = v.finished.reduce((n, f) => n + f.guesses.length, 0) + v.guesses.length;
  const [inked] = useMoment(printed);
  const [freshBoard, dismiss] = useMoment(v.board);

  // The finished sheet stays up under the verdict, then the next one slides in.
  const last = v.finished.at(-1);
  const showLast = (freshBoard !== null && freshBoard > 0) || doneAll;
  const sheet = showLast && last ? last.guesses : v.guesses;
  const won = last ? last.guesses.at(-1)?.word === last.answer : false;

  const live = !doneAll && !showLast;
  const type = useCallback(
    (c: string) => {
      if (!live || busy) return;
      setDraft((d) => {
        const w = d.at === at ? d.word : '';
        return w.length < v.letters ? { at, word: w + c } : { at, word: w };
      });
    },
    [at, busy, live, v.letters],
  );
  const back = useCallback(() => {
    if (!busy) setDraft((d) => ({ at, word: d.at === at ? d.word.slice(0, -1) : '' }));
  }, [at, busy]);
  const refuse = () => {
    setRefused((n) => n + 1);
    setShaking(true);
  };
  useEffect(() => {
    if (!shaking) return;
    const t = setTimeout(() => setShaking(false), 900);
    return () => clearTimeout(t);
  }, [shaking, refused]);
  const print = async () => {
    if (!live || busy) return;
    if (word.length !== v.letters) {
      setShort(true);
      return refuse();
    }
    setShort(false);
    setBusy(true);
    const ok = await sendAction({
      type: 'guess',
      board: v.board,
      row: v.guesses.length,
      word,
    } satisfies InklingAction);
    setBusy(false);
    if (!ok) refuse();
  };

  const keys = useRef({ type, back, print });
  useEffect(() => {
    keys.current = { type, back, print };
  });
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el?.closest('input, textarea, select, [contenteditable], dialog')) return;
      if (e.key === 'Enter') {
        // Enter on a focused key would press that key too.
        e.preventDefault();
        void keys.current.print();
      } else if (e.key === 'Backspace') keys.current.back();
      else if (/^[a-z]$/i.test(e.key)) keys.current.type(e.key.toLowerCase());
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);

  const order = ranking(v.run);
  const mine = order.indexOf(v.me);

  return (
    <div className="ikl ikl--phone">
      <div className={`ikl-main${solo ? ' is-solo' : ''}`}>
        <header className="ikl-head">
          <b>
            {doneAll
              ? solo
                ? 'All printed'
                : `${place(mine)} place`
              : v.run.count > 1
                ? `Word ${v.board + 1} of ${v.run.count}`
                : `Guess ${Math.min(v.guesses.length + 1, v.tries)} of ${v.tries}`}
          </b>
          {shaking && short ? (
            <p className="ikl-note" role="status">
              Too short
            </p>
          ) : (
            <LastCall run={v.run} me={v.me} now={now} />
          )}
          <time>{clockMs(doneAll ? tookOf(v.run, v.me) : now() - v.since)}</time>
        </header>
        <div className="ikl-stage">
          <Proof
            key={showLast ? v.board - 1 : v.board}
            letters={v.letters}
            tries={v.tries}
            guesses={sheet}
            typed={live ? word : undefined}
            shake={shaking}
            fresh={inked !== null ? sheet.length - 1 : null}
            over={showLast && won}
          />
        </div>
        <div className="ikl-bench">
          {doneAll ? (
            <ol className="ikl-words" aria-label="Your words">
              {v.finished.map((f, i) => (
                <li key={i}>
                  <Word word={f.answer} />
                  <span>
                    {v.run.done[v.me]![i]!.won ? `${f.guesses.length}/${v.tries}` : 'Missed'}
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <TypeCase
              marks={letterMarks(live ? v.guesses : [])}
              onLetter={type}
              onBack={back}
              onPrint={() => void print()}
              ready={word.length === v.letters}
              busy={busy}
            />
          )}
        </div>
        {!solo && (
          <aside className="ikl-side">
            <Lanes
              run={v.run}
              players={players}
              me={v.me}
              now={now}
              reactions={reactions}
              extra={(id) => (
                <Pattern
                  rows={finished(v.run, id) ? (v.past[id]!.at(-1) ?? []) : v.patterns[id]!}
                  letters={v.letters}
                  tries={v.tries}
                />
              )}
            />
          </aside>
        )}
      </div>

      {freshBoard !== null && freshBoard > 0 && last && (
        <LaterVerdict
          key={freshBoard}
          outcome={won ? 'win' : 'loss'}
          title={last.answer.toUpperCase()}
          detail={
            won
              ? `${last.guesses.length === 1 ? 'First try' : `Found in ${last.guesses.length}`}. ${pointsOf(v.run, v.me)} points so far.`
              : 'That was the word.'
          }
          after={won ? 2300 : 1900}
          ms={2600}
          onDone={dismiss}
        />
      )}
    </div>
  );
};
