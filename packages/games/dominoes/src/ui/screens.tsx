'use client';

import { useState } from 'react';
import { useMoment, VerdictMoment, type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import { sideOf, type DominoAction, type DominoTable, type DominoView } from '../rules';
import { canPlay, endsOf, fits, same, type End, type Tile } from '../tiles';
import { Bone, Crew, Felt, listOf, nameOf, Slate } from './parts';
import './dominoes.css';

/** The last thing that happened, in a line. */
function tell(v: DominoTable, players: ScreenPlayer[], me?: string): string {
  const n = v.note;
  if (n.kind === 'deal') return '';
  const who = nameOf(players, n.by, me);
  const skipped = n.skipped.length
    ? ` ${listOf(n.skipped.map((id) => nameOf(players, id, me)))} can’t go.`
    : '';
  return n.kind === 'draw'
    ? `${who} drew ${n.n}.${skipped}`
    : `${who} played ${n.tile[0]}-${n.tile[1]}${n.points ? ` for ${n.points}` : ''}.${skipped}`;
}
function verdict(v: DominoTable, players: ScreenPlayer[], me?: string): string {
  const h = v.log.at(-1)!;
  if (!h.by) return 'Blocked, and level. Nobody scores.';
  const who = nameOf(players, h.by, me);
  return h.blocked
    ? `Blocked. ${who} held the least, for ${h.points}.`
    : `${who} went out for ${h.points}.`;
}

function HandMoment({
  v,
  players,
  me,
  tv,
}: {
  v: DominoTable;
  players: ScreenPlayer[];
  me?: string;
  tv?: boolean;
}) {
  const [fresh, dismiss] = useMoment(v.log.length);
  const h = fresh ? v.log[fresh - 1] : undefined;
  if (!h || v.done) return null;
  const mine = me === undefined ? null : sideOf(v, me);
  return (
    <VerdictMoment
      key={fresh}
      size={tv ? 'tv' : undefined}
      outcome={
        h.side === null ? 'draw' : mine === null ? 'reveal' : h.side === mine ? 'win' : 'loss'
      }
      title={h.blocked ? 'Blocked' : 'Domino!'}
      detail={verdict(v, players, me)}
      avatar={players.find((p) => p.id === h.by)?.avatar}
      ms={2400}
      onDone={dismiss}
    />
  );
}

export const PlayerScreen: GameUi['PlayerScreen'] = ({
  view,
  me,
  sendAction,
  reactions,
  ...props
}) => {
  const v = view as DominoView;
  const players = props.players as ScreenPlayer[];
  const [pick, setPick] = useState<{ ply: number; tile: Tile } | null>(null);
  const [busy, setBusy] = useState(false);
  const paused = v.pauseUntil !== null;
  const mine = v.turn === me && !paused && !v.done;
  const chosen = mine && pick?.ply === v.ply ? pick.tile : null;
  const all = chosen ? fits(v.line, chosen) : [];
  const open = endsOf(v.line);
  // With the same number at both ends there's still a choice of side.
  const able = canPlay(v.line, v.mine);

  const send = async (a: DominoAction) => {
    if (busy) return;
    setBusy(true);
    await sendAction(a);
    setBusy(false);
  };
  const play = (end: End) =>
    chosen && void send({ type: 'play', ply: v.ply, tile: [chosen[0], chosen[1]], end });
  const tap = (t: Tile) => {
    if (chosen && same(chosen, t)) {
      if (all.length === 1) play(all[0]!);
      else setPick(null);
    } else setPick({ ply: v.ply, tile: t });
  };
  const said = tell(v, players, me);
  const say = paused
    ? verdict(v, players, me)
    : mine
      ? `${said} ${able ? (v.line.length ? 'Your turn.' : 'You lead.') : 'Nothing fits.'}`
      : `${said} ${nameOf(players, v.turn)} to play.`;
  const rows = v.mine.length <= 8 ? 1 : v.mine.length <= 16 ? 2 : 3;

  return (
    <div className="dmcrt dmcrt--play">
      <Crew
        v={v}
        players={players}
        reactions={reactions}
        me={me}
        token={26}
        open={paused ? v.log.at(-1) : undefined}
      />
      <Felt v={v} ghost={chosen ? { tile: chosen, ends: all } : undefined} onEnd={play} />
      <div className="dmcrt-deck">
        <p role="status">{say.trim()}</p>
        {!paused && (
          <div
            className="dmcrt-rack"
            role="group"
            aria-label="Your tiles"
            data-rows={rows}
            style={{ '--per': Math.max(7, Math.ceil(v.mine.length / rows)) } as React.CSSProperties}
          >
            {v.mine.map((t) => (
              <button
                key={String(t)}
                type="button"
                className={chosen && same(chosen, t) ? 'is-pick' : ''}
                disabled={!mine || !fits(v.line, t).length}
                data-idle={!mine}
                aria-pressed={mine ? !!chosen && same(chosen, t) : undefined}
                aria-label={`${t[0]}-${t[1]}`}
                onClick={() => tap(t)}
              >
                <Bone a={t[0]} b={t[1]} />
              </button>
            ))}
          </div>
        )}
        <div className="dmcrt-acts">
          {paused ? (
            <button
              type="button"
              className="is-main"
              disabled={busy}
              onClick={() => void send({ type: 'next', hand: v.hand })}
            >
              Deal the next hand
            </button>
          ) : mine && !able ? (
            <button
              type="button"
              className="is-main"
              disabled={busy}
              onClick={() => void send({ type: 'draw', ply: v.ply })}
            >
              Draw until one fits
            </button>
          ) : all.length === 2 && open ? (
            <>
              {(['left', 'right'] as const).map((end, i) => (
                <button
                  key={end}
                  type="button"
                  className="is-main"
                  disabled={busy}
                  onClick={() => play(end)}
                >
                  {open[0] === open[1] ? (i ? 'Right end' : 'Left end') : `On the ${open[i]}`}
                </button>
              ))}
            </>
          ) : (
            <button
              type="button"
              className={chosen ? 'is-main' : ''}
              disabled={!chosen || busy}
              onClick={() => all[0] && play(all[0])}
            >
              {chosen
                ? `Play ${chosen[0]}-${chosen[1]}`
                : mine
                  ? 'Pick a tile'
                  : 'Wait for your turn'}
            </button>
          )}
        </div>
      </div>
      <HandMoment v={v} players={players} me={me} />
    </div>
  );
};

const RULES = { draw: 'Draw', block: 'Block', fives: 'All Fives' } as const;

export const TvScreen: GameUi['TvScreen'] = ({ tableView, reactions, ...props }) => {
  const v = tableView as DominoTable;
  const players = props.players as ScreenPlayer[];
  const paused = v.pauseUntil !== null;
  return (
    <div className="dmcrt dmcrt-tv">
      <Felt v={v} />
      <aside>
        <p className="dmcrt-tv__rule">
          {RULES[v.options.rules]}, first to {v.options.target}
        </p>
        <Crew
          v={v}
          players={players}
          reactions={reactions}
          token={52}
          open={paused ? v.log.at(-1) : undefined}
        />
        <p className="dmcrt-tv__say">{paused ? verdict(v, players) : tell(v, players)}</p>
      </aside>
      <HandMoment v={v} players={players} tv />
    </div>
  );
};

export const Reveal: NonNullable<GameUi['Reveal']> = ({ result, players, me }) => (
  <div className="dmcrt dmcrt-end">
    <Slate v={result.reveal as DominoTable} players={players} me={me ?? undefined} />
  </div>
);
export const TvReveal: NonNullable<GameUi['TvReveal']> = ({ result, players }) => (
  <div className="dmcrt dmcrt-end is-tv">
    <Felt v={{ ...(result.reveal as DominoTable), done: true }} />
    <Slate v={result.reveal as DominoTable} players={players} />
  </div>
);
