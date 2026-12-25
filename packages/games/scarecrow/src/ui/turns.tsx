'use client';

import { useCallback, useState } from 'react';
import { clockMs, Plaque, useMoment, type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import { plural } from '@jackdaw/race';
import { Lanes, LaterVerdict, useTick } from '@jackdaw/race/ui';
import type { ScarecrowAction, ScarecrowPlayerView } from '../rules';
import { phraseProblem, tidy, type LastPhrase } from '../turns';
import { Keys } from './keys';
import { Fence, Phrase, spoken } from './parts';

export const split = (text: string) => text.split(' ').map((w) => [...w]);

/** The setter's card: a phrase, a clue if they like, or one from the list. */
export function Writer({
  onSet,
  title = 'Your turn to choose',
  hint = 'Up to 24 letters. A few crows each is the best score for you.',
}: {
  onSet: (text?: string, clue?: string) => Promise<unknown>;
  title?: string;
  hint?: string;
}) {
  const [text, setText] = useState('');
  const [clue, setClue] = useState('');
  const [busy, setBusy] = useState(false);
  const clean = tidy(text);
  const problem = clean ? phraseProblem(clean) : null;
  const send = async (t?: string, c?: string) => {
    setBusy(true);
    await onSet(t, c);
    setBusy(false);
  };
  return (
    <form
      className="scw-writer"
      onSubmit={(e) => {
        e.preventDefault();
        if (clean && !problem && !busy) void send(clean, clue.trim());
      }}
    >
      <h2>{title}</h2>
      <label>
        <span>A word or phrase</span>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={30}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          aria-describedby="scw-problem"
        />
      </label>
      <p id="scw-problem" className={problem ? 'is-bad' : ''} role="status">
        {problem ?? hint}
      </p>
      <label>
        <span>A clue, if you like</span>
        <input
          value={clue}
          onChange={(e) => setClue(e.target.value)}
          maxLength={28}
          autoComplete="off"
        />
      </label>
      <div className="scw-writer__go">
        <Plaque go type="submit" disabled={!clean || problem !== null || busy}>
          Set it
        </Plaque>
        <Plaque type="button" disabled={busy} onClick={() => void send()}>
          Pick one for me
        </Plaque>
      </div>
    </form>
  );
}

/** The phrase before this one, and how it went. */
export function Before({ last, players }: { last: LastPhrase; players: ScreenPlayer[] }) {
  const name = (id: string) => players.find((p) => p.id === id)?.name ?? 'Someone';
  const found = Object.values(last.crows).filter((c) => c !== null).length;
  return (
    <div className="scw-before">
      <p>{name(last.setter)}&rsquo;s phrase was</p>
      <div className="scw-stage">
        <Phrase words={split(last.text)} label={last.text} />
      </div>
      <p>
        {found
          ? `${found} of ${Object.keys(last.crows).length} found it. ${plural(last.points, 'point')} for ${name(last.setter)}.`
          : `Nobody found it, so nothing for ${name(last.setter)}.`}
      </p>
    </div>
  );
}

/** Taking turns on a phone: put a phrase in, guess somebody's, or watch them guess yours. */
export const Turns: GameUi['PlayerScreen'] = ({ view, sendAction, now, reactions, ...props }) => {
  const v = view as ScarecrowPlayerView;
  const s = v.setting!;
  const players = props.players as ScreenPlayer[];
  const name = players.find((p) => p.id === s.setter)?.name ?? 'Someone';
  const mine = s.setter === v.me;
  const p = v.phrase;
  const over = p?.answer !== undefined;
  const [sent, setSent] = useState<string | null>(null);
  useTick();

  // Each phrase I get through is a moment, even when the turn has already moved on.
  const through = v.board + (s.out[v.me] ? 1 : 0);
  const [fresh, dismiss] = useMoment(through);
  const out = s.out[v.me];
  const drew = out ? (out.won ? out.crows : null) : v.last?.crows[v.me];
  const answer = out ? p?.answer : v.last?.text;
  const paid = !out && v.last?.setter === v.me ? v.last : undefined;

  const say = useCallback(
    async (letter: string) => {
      if (!p || over || sent || p.hits.includes(letter) || p.misses.includes(letter)) return;
      setSent(letter);
      await sendAction({ type: 'letter', board: v.board, letter } satisfies ScarecrowAction);
      setSent(null);
    },
    [p, over, sent, sendAction, v.board],
  );

  const waiting = !v.run.over && s.stage === 'write';
  return (
    <div className="scw scw--phone">
      <div className="scw-main">
        <header className="scw-head">
          <b>{waiting ? (mine ? 'You choose' : `${name} is choosing`) : s.clue || 'No clue'}</b>
          <span>
            {Math.min(v.board + 1, v.run.count)} of {v.run.count}
          </span>
          <time aria-label="Time left">{clockMs(Math.max(0, s.limitAt - now()))}</time>
        </header>
        {waiting && mine && (
          <Writer
            key={s.n}
            onSet={(text, clue) =>
              sendAction({
                type: 'set',
                board: v.board,
                ...(text ? { text, clue: clue ?? '' } : {}),
              } satisfies ScarecrowAction)
            }
          />
        )}
        {waiting && !mine && (
          <div className="scw-wait">
            {v.last ? (
              <Before last={v.last} players={players} />
            ) : (
              <p>{name} is putting in the first phrase.</p>
            )}
          </div>
        )}
        {!waiting && p && (
          <>
            <div className={`scw-stage${out?.won ? ' is-won' : ''}`} key={s.n}>
              <Phrase
                words={mine ? split(p.answer!) : p.words}
                lost={out !== undefined && !out.won}
                label={mine ? p.answer! : spoken(p)}
              />
            </div>
            {mine ? (
              <p className="scw-note">Your phrase. Watch them guess.</p>
            ) : (
              <Fence
                key={`fence${s.n}`}
                crows={p.misses.length}
                gone={out ? (out.won ? 'won' : 'lost') : undefined}
              />
            )}
            {!over && <Keys phrase={p} sent={sent ?? undefined} say={(c) => void say(c)} />}
            {out && <p className="scw-note">Waiting for the others.</p>}
          </>
        )}
        <aside className="scw-side">
          <Lanes
            run={v.run}
            players={players}
            me={v.me}
            now={now}
            reactions={reactions}
            extra={(id) =>
              id === s.setter ? (
                <span className="scw-count">{waiting ? 'Choosing' : 'Chose it'}</span>
              ) : waiting ? null : (
                <span className="scw-count" aria-label={`${v.progress[id]!.crows} crows`}>
                  <i className="scw-crow" />
                  {v.progress[id]!.crows}
                  {s.out[id] && (s.out[id].won ? ', found it' : ', lost')}
                </span>
              )
            }
          />
        </aside>
      </div>
      {fresh !== null && fresh > 0 && answer && (
        <LaterVerdict
          key={fresh}
          outcome={paid ? (paid.points ? 'win' : 'loss') : drew != null ? 'win' : 'loss'}
          title={answer}
          detail={
            paid
              ? paid.points
                ? `Your phrase earned ${plural(paid.points, 'point')}.`
                : Object.values(paid.crows).some((c) => c !== null)
                  ? 'Too easy. No points for you.'
                  : 'Nobody found it. No points for you.'
              : drew != null
                ? drew === 0
                  ? 'Not a crow in sight.'
                  : `Found with ${plural(drew, 'crow')}.`
                : 'The crows got it.'
          }
          after={out ? 1500 : 200}
          ms={2600}
          onDone={dismiss}
        />
      )}
    </div>
  );
};
