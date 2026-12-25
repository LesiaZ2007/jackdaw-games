'use client';

import { useCallback, useState } from 'react';
import { clockMs, Token, useMoment, type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import { plural } from '@jackdaw/race';
import { Lanes, LaterVerdict, useTick } from '@jackdaw/race/ui';
import type { ScarecrowAction, ScarecrowPlayerView } from '../rules';
import type { LastSwap } from '../swap';
import { Keys } from './keys';
import { Fence, Phrase, spoken } from './parts';
import { split, Writer } from './turns';

/** The round before this one: what everyone was given, by whom, and how it went. */
export function SwapBefore({
  last,
  players,
  tv,
}: {
  last: LastSwap;
  players: ScreenPlayer[];
  tv?: boolean;
}) {
  const who = (id: string) => players.find((p) => p.id === id);
  return (
    <ul className={`scw-swaps${tv ? ' scw-swaps--tv' : ''}`} aria-label="Last round">
      {Object.entries(last).map(([id, l]) => (
        <li key={id}>
          {who(id) && <Token avatar={who(id)!.avatar} size={tv ? 56 : 34} />}
          <span>
            <b>{l.text}</b>
            <small>
              {who(l.from)?.name ?? 'Someone'} to {who(id)?.name ?? 'someone'}
            </small>
          </span>
          <strong>{l.crows === null ? 'Lost' : plural(l.crows, 'crow')}</strong>
        </li>
      ))}
    </ul>
  );
}

/** Writing for each other on a phone: write one, then guess the one written for you. */
export const Swaps: GameUi['PlayerScreen'] = ({ view, sendAction, now, reactions, ...props }) => {
  const v = view as ScarecrowPlayerView;
  const s = v.swap!;
  const players = props.players as ScreenPlayer[];
  const name = (id?: string) => players.find((p) => p.id === id)?.name ?? 'Someone';
  const p = v.phrase;
  const out = s.out[v.me];
  const over = p?.answer !== undefined;
  const writing = s.stage === 'write' && !v.run.over;
  const ready = s.ready.includes(v.me);
  const [sent, setSent] = useState<string | null>(null);
  useTick();

  // Getting through my phrase is a moment, even when the round has already moved on.
  const [fresh, dismiss] = useMoment(v.board + (out ? 1 : 0));
  const mine = v.lastSwap?.[v.me];
  const drew = out ? (out.won ? out.crows : null) : mine?.crows;
  const answer = out ? p?.answer : mine?.text;

  const say = useCallback(
    async (letter: string) => {
      if (!p || over || sent || p.hits.includes(letter) || p.misses.includes(letter)) return;
      setSent(letter);
      await sendAction({ type: 'letter', board: v.board, letter } satisfies ScarecrowAction);
      setSent(null);
    },
    [p, over, sent, sendAction, v.board],
  );

  return (
    <div className="scw scw--phone">
      <div className="scw-main">
        <header className="scw-head">
          <b>
            {writing
              ? ready
                ? 'Yours is in'
                : `For ${name(v.pair?.to)}`
              : s.clues[v.me] || `From ${name(v.pair?.from)}`}
          </b>
          <span>
            {v.run.count > 1 ? `${Math.min(v.board + 1, v.run.count)} of ${v.run.count}` : ''}
          </span>
          <time aria-label="Time left">{clockMs(Math.max(0, s.limitAt - now()))}</time>
        </header>
        {writing && !ready && (
          <Writer
            key={s.n}
            title={`Write one for ${name(v.pair?.to)}`}
            hint="Up to 24 letters. You score a point for each crow it draws, if they find it."
            onSet={(text, clue) =>
              sendAction({
                type: 'set',
                board: v.board,
                ...(text ? { text, clue: clue ?? '' } : {}),
              } satisfies ScarecrowAction)
            }
          />
        )}
        {writing && ready && (
          <div className="scw-wait">
            <div className="scw-before">
              <p>You gave {name(v.pair?.to)}</p>
              <div className="scw-stage">
                <Phrase words={split(v.pair?.wrote ?? '')} label={v.pair?.wrote ?? ''} />
              </div>
              <p>
                {name(v.pair?.from)}{' '}
                {s.ready.includes(v.pair?.from ?? '') ? 'has yours ready.' : 'is writing yours.'}
              </p>
            </div>
          </div>
        )}
        {!writing && p && (
          <>
            <div className={`scw-stage${out?.won ? ' is-won' : ''}`} key={s.n}>
              <Phrase
                words={p.words}
                lost={out !== undefined && !out.won}
                label={out ? p.answer! : spoken(p)}
              />
            </div>
            <Fence
              key={`fence${s.n}`}
              crows={p.misses.length}
              gone={out ? (out.won ? 'won' : 'lost') : undefined}
            />
            {!over && <Keys phrase={p} sent={sent ?? undefined} say={(c) => void say(c)} />}
            {out && <p className="scw-note">Waiting for the others.</p>}
          </>
        )}
        {v.run.over && v.lastSwap && (
          <div className="scw-wait">
            <SwapBefore last={v.lastSwap} players={players} />
          </div>
        )}
        <aside className="scw-side">
          <Lanes
            run={v.run}
            players={players}
            me={v.me}
            now={now}
            reactions={reactions}
            extra={(id) =>
              writing ? (
                <span className="scw-count">{s.ready.includes(id) ? 'Ready' : 'Writing'}</span>
              ) : (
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
          outcome={drew != null ? 'win' : 'loss'}
          title={answer}
          detail={
            drew == null
              ? 'The crows got it.'
              : drew === 0
                ? 'Not a crow in sight.'
                : `Found with ${plural(drew, 'crow')}.`
          }
          after={out ? 1500 : 200}
          ms={2600}
          onDone={dismiss}
        />
      )}
    </div>
  );
};
