'use client';

import { useEffect, useRef, useState } from 'react';
import {
  useCountdown,
  useMoment,
  VerdictMoment,
  type GameUi,
  type ScreenPlayer,
} from '@jackdaw/ui';
import { LINE_MAX } from '../constants';
import type { SlapstickAction, SlapstickPlayerView, Task } from '../rules';
import {
  artOf,
  Beast,
  Book,
  cx,
  MOMENT_MS,
  Side,
  useBookLook,
  useBookSounds,
  usePassed,
  useWakeSound,
  VOTES_MS,
} from './scene';
import { sound } from './sound';
import {
  FinalBoard,
  Head,
  MatchupStage,
  Question,
  Roll,
  Scores,
  type NameOf,
  type People,
  type Reactions,
} from './stage';
import { nextUp } from './tv';
import { CAST, castOf, myMoment, resultLine, withNames } from './words';
import './slapstick.css';

type Send = (a: SlapstickAction) => Promise<boolean>;

/**
 * Slapstick in the hand: the same pop-up book as the TV, upright. You fill in your signs, tap the
 * funnier one of two, and watch the other one fall.
 */
export const PlayerScreen: GameUi['PlayerScreen'] = ({
  view,
  sendAction,
  now,
  reactions,
  ...props
}) => {
  const v = view as SlapstickPlayerView;
  const players = new Map((props.players as ScreenPlayer[]).map((p) => [p.id, p]));
  const name = (id: string) => players.get(id)?.name ?? 'Someone';
  const [busy, setBusy] = useState(false);
  const send: Send = async (a) => {
    setBusy(true);
    try {
      return Boolean(await sendAction(a));
    } finally {
      setBusy(false);
    }
  };
  const quick = v.reveal !== null && v.reveal.how !== 'votes';
  const judged = usePassed(v.shownAt, v.final || quick ? 400 : VOTES_MS, now);
  const late = usePassed(v.shownAt, MOMENT_MS, now);
  const [fresh, dismiss] = useMoment(v.history.length);
  const moment = fresh !== null && late && v.reveal ? myMoment(v.reveal, v.me, name) : null;
  useBookSounds(v, judged);
  useWakeSound();
  // The whole cast is fetched while everyone writes, so no animal pops up late.
  useEffect(() => {
    CAST.forEach((a) => (new Image().src = artOf(a.id)));
  }, []);
  const cls = useBookLook('slp--stage');
  // A tap shows at once; the server's word replaces it.
  const [tapped, setTapped] = useState<{ step: number; ids: string[] } | null>(null);
  const own = tapped?.step === v.step ? tapped.ids : null;
  const picked = own ?? v.myVotes;

  // A change of mind while a vote is still on its way goes in right after it.
  const want = useRef<string | null>(null);
  const voting = useRef(false);
  const voteOne = async (id: string) => {
    if (picked.includes(id)) return;
    setTapped({ step: v.step, ids: [id] });
    sound('vote');
    want.current = id;
    if (voting.current) return;
    voting.current = true;
    let sent: string | null = null;
    let ok = true;
    while (want.current !== sent) {
      sent = want.current!;
      ok = await send({ type: 'vote', ids: [sent] });
    }
    voting.current = false;
    if (!ok) setTapped(null);
  };
  const toggle = (id: string) => {
    sound('vote');
    const ids = picked.includes(id)
      ? picked.filter((x) => x !== id)
      : [...picked, id].slice(-v.votesDue);
    setTapped({ step: v.step, ids });
  };

  const stage = !v.final && (v.phase === 'vote' || v.phase === 'reveal');
  const props2 = { v, players, name, send, busy, now, reactions };
  return (
    <div className={cls}>
      <div className={`slp-set slp-set--${v.phase}`}>
        {v.phase === 'write' ? (
          <Write key={v.round} {...props2} />
        ) : (
          <>
            {stage ? (
              <MatchupStage
                t={v}
                players={players}
                name={name}
                judged={judged}
                mine={v.mine}
                picked={picked}
                onVote={v.phase === 'vote' && v.votesDue > 0 ? voteOne : undefined}
              />
            ) : (
              <Book key={`${v.phase === 'scores' ? 'scores' : 'board'}:${v.round}`} />
            )}
            <div className="slp-flat">
              <Head t={v} now={now} />
              {(v.reveal || v.stage) && <Question text={(v.reveal ?? v.stage)!.text} name={name} />}
              {v.final && (v.reveal || v.stage) && (
                <FinalBoard
                  t={v}
                  players={players}
                  name={name}
                  mine={v.mine}
                  picked={picked}
                  onPick={v.phase === 'vote' && v.votesDue > 0 ? toggle : undefined}
                />
              )}
              {v.phase === 'scores' && (
                <>
                  <h2 className="slp-q">Scores</h2>
                  <Scores t={v} players={players} me={v.me} reactions={reactions} />
                </>
              )}
              <div className="slp-dock">
                {v.phase === 'vote' && (
                  <VoteDock
                    v={v}
                    picked={picked}
                    busy={busy}
                    now={now}
                    send={send}
                    sent={() => setTapped(null)}
                  />
                )}
                {v.reveal && (
                  <p className="slp-hint" role="status">
                    {judged ? resultLine(v.reveal, name) : 'The votes are in'}
                  </p>
                )}
                {v.phase === 'scores' && <p className="slp-hint">{nextUp(v)}</p>}
                {(v.phase === 'reveal' || v.phase === 'scores') && (
                  <Next v={v} now={now} send={send} busy={busy} />
                )}
              </div>
            </div>
          </>
        )}
      </div>
      {moment && (
        <VerdictMoment
          key={fresh}
          outcome={moment.outcome}
          title={moment.title}
          detail={moment.detail}
          avatar={players.get(v.me)?.avatar}
          onDone={dismiss}
        />
      )}
    </div>
  );
};

/** What to do with the vote, and how many are in (never whose). */
function VoteDock({
  v,
  picked,
  busy,
  now,
  send,
  sent,
}: {
  v: SlapstickPlayerView;
  picked: string[];
  busy: boolean;
  now: () => number;
  send: Send;
  sent: () => void;
}) {
  const inn = `${v.voted} of ${v.voters} votes in`;
  const same = picked.length === v.myVotes.length && picked.every((id) => v.myVotes.includes(id));
  if (v.votesDue === 0)
    return (
      <p className="slp-hint">
        {v.mine.length > 0 ? 'You’re on stage' : 'Your sign was empty'}. {inn}
      </p>
    );
  if (v.votesDue > 1 || v.final) {
    const left = v.votesDue - picked.length;
    if (same && v.myVotes.length > 0)
      return (
        <>
          <p className="slp-hint">{inn}</p>
          <Nudge v={v} now={now} send={send} busy={busy} />
        </>
      );
    return (
      <button
        type="button"
        className="slp-btn slp-btn--go"
        disabled={busy || left !== 0}
        onClick={async () => {
          if (await send({ type: 'vote', ids: picked })) sent();
        }}
      >
        {left > 0
          ? `Pick ${left} ${picked.length ? 'more' : left === 1 ? 'line' : 'lines'}`
          : `Send ${v.votesDue === 1 ? 'my vote' : `${v.votesDue} votes`}`}
      </button>
    );
  }
  return (
    <>
      <p className="slp-hint">{picked.length ? inn : 'Tap the funnier one'}</p>
      {v.myVotes.length > 0 && <Nudge v={v} now={now} send={send} busy={busy} />}
    </>
  );
}

/** Someone who's done can give the rest 20 seconds. */
function Nudge({
  v,
  now,
  send,
  busy,
}: {
  v: SlapstickPlayerView;
  now: () => number;
  send: Send;
  busy: boolean;
}) {
  const left = useCountdown(v.actBy, now);
  const waiting = v.phase === 'write' ? v.players.length - v.done.length : v.voters - v.voted;
  if (waiting <= 0 || (left !== null && left < 25)) return null;
  return (
    <button
      type="button"
      className="slp-btn"
      disabled={busy}
      onClick={() => void send({ type: 'nudge' })}
    >
      Hurry the rest
    </button>
  );
}

function Next({
  v,
  now,
  send,
  busy,
}: {
  v: SlapstickPlayerView;
  now: () => number;
  send: Send;
  busy: boolean;
}) {
  const left = useCountdown(v.nextAt, now);
  return (
    <button
      type="button"
      className="slp-btn"
      disabled={busy}
      onClick={() => void send({ type: 'next', after: v.step })}
    >
      Next{left !== null ? ` · ${left}` : ''}
    </button>
  );
}

/** Your prompts, one sign at a time; then your lines, and who is still writing. */
function Write({
  v,
  players,
  name,
  send,
  busy,
  now,
  reactions,
}: {
  v: SlapstickPlayerView;
  players: People;
  name: NameOf;
  send: Send;
  busy: boolean;
  now: () => number;
  reactions?: Reactions;
}) {
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  /** The task being written: chosen by hand, or the first one without a line. */
  const [chosen, setChosen] = useState<string | null>(null);
  const task = v.tasks.find((x) => x.id === chosen) ?? v.tasks.find((x) => x.line === null) ?? null;
  const at = task ? v.tasks.indexOf(task) : 0;
  const cast = castOf(v.round, at + 1);

  // Time's up: whatever is on a sign goes up as it is, better than an empty stage.
  const left = useCountdown(v.actBy, now);
  const saved = useRef(false);
  const closing = left !== null && left <= 1;
  useEffect(() => {
    if (!closing) {
      saved.current = false;
      return;
    }
    if (saved.current) return;
    saved.current = true;
    void (async () => {
      for (const x of v.tasks) {
        const text = drafts[x.id]?.trim();
        if (text && x.line === null) await send({ type: 'write', id: x.id, text });
      }
    })();
  });

  return (
    <>
      <Book>
        <Side side="l" animal={cast[0]} />
        <Side side="r" animal={cast[1]} />
      </Book>
      <div className="slp-flat">
        <Head t={v} now={now} />
        {task ? (
          <SignForm
            key={task.id}
            task={task}
            at={at}
            of={v.tasks.length}
            cast={cast}
            name={name}
            draft={drafts[task.id] ?? task.line ?? ''}
            setDraft={(s) => setDrafts((d) => ({ ...d, [task.id]: s }))}
            busy={busy}
            send={send}
            onDone={() => setChosen(null)}
          />
        ) : (
          <>
            <h2 className="slp-q">
              {v.tasks.length > 1 ? 'Your lines are up' : 'Your line is up'}
            </h2>
            <ul className="slp-mine">
              {v.tasks.map((x) => (
                <li key={x.id}>
                  <span className="slp-mine__q">{withNames(x.text, name)}</span>
                  <b>{x.line}</b>
                  <button type="button" className="slp-btn" onClick={() => setChosen(x.id)}>
                    Change
                  </button>
                </li>
              ))}
            </ul>
            <div className="slp-dock">
              <Roll ids={v.players} done={v.done} players={players} reactions={reactions} />
              <Nudge v={v} now={now} send={send} busy={busy} />
            </div>
          </>
        )}
      </div>
    </>
  );
}

function SignForm({
  task,
  at,
  of,
  cast,
  name,
  draft,
  setDraft,
  busy,
  send,
  onDone,
}: {
  task: Task;
  at: number;
  of: number;
  cast: ReturnType<typeof castOf>;
  name: NameOf;
  draft: string;
  setDraft: (s: string) => void;
  busy: boolean;
  send: Send;
  onDone: () => void;
}) {
  const text = draft.replace(/\s+/g, ' ').trim();
  const submit = async () => {
    if (!text || busy) return;
    if (await send({ type: 'write', id: task.id, text })) {
      sound('write');
      onDone();
    }
  };
  return (
    <form
      className="slp-write"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <Question text={task.text} name={name} />
      <div className="slp-write__sign">
        <span className="slp-peek" aria-hidden="true">
          <Beast animal={cast[at % 2]!} toward={at % 2 ? 'left' : 'right'} />
        </span>
        <label className={cx('slp-sign', 'slp-sign--write')}>
          <span className="slp-sr">Your line</span>
          <textarea
            value={draft}
            maxLength={LINE_MAX}
            rows={3}
            autoComplete="off"
            enterKeyHint="done"
            placeholder="Your funny line"
            onChange={(e) => setDraft(e.target.value.replace(/\n/g, ' '))}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
              e.preventDefault();
              void submit();
            }}
          />
          <span className="slp-write__left">
            {of > 1 && <span>{`Sign ${at + 1} of ${of}`}</span>}
            <span>{LINE_MAX - draft.length} left</span>
          </span>
        </label>
      </div>
      <div className="slp-write__row">
        {task.house.length === 0 && (
          <button
            type="button"
            className="slp-btn"
            disabled={busy}
            onClick={() => void send({ type: 'help', id: task.id })}
          >
            Hand me a line
          </button>
        )}
        <button type="submit" className="slp-btn slp-btn--go" disabled={busy || !text}>
          Put it up
        </button>
      </div>
      {task.house.length > 0 && (
        <div className="slp-house">
          <p>From the house. Change it for full points, or use it as it is for half.</p>
          <ul>
            {task.house.map((s) => (
              <li key={s}>
                <button type="button" onClick={() => setDraft(s)}>
                  {s}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </form>
  );
}
