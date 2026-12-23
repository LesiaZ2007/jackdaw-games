'use client';

import { type CSSProperties, useState } from 'react';
import type { Avatar, ClientMessage, LobbySnapshot, Standing } from '@jackdaw/engine';
import {
  Lid,
  OutcomeChip,
  Plaque,
  RecapStatsTable,
  RecapTimeline,
  StoryView,
  Token,
  Verdict,
  type LobbyChat,
  type Outcome,
  withNames,
  type ScreenPlayer,
} from '@jackdaw/ui';
import { catalogEntry } from '@/lib/catalog';
import { useStartLook } from '@/lib/game-ui';
import { CasinoHouse, LeaveTable } from './casino';
import { Ornament, Ruled } from '../../parts';
import '../results.css';

const OUTCOME: Record<Standing['outcome'], string> = { win: 'Won', loss: 'Lost', draw: 'Draw' };

/** "Rook", "Rook and Magpie", "Rook, Magpie and Swift". */
const joinNames = (names: string[]) =>
  names.length <= 1
    ? (names[0] ?? '')
    : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

/**
 * The end of a game: this player's own verdict (won, lost, draw, or who won for someone who
 * watched), everyone on steps, the standings, then the host picks what's next.
 */
export function Results({
  snapshot: s,
  players,
  isHost,
  send,
  chat,
}: {
  snapshot: LobbySnapshot;
  players: ScreenPlayer[];
  isHost: boolean;
  send: (m: ClientMessage) => Promise<LobbySnapshot | null>;
  /** Table talk, for a game that draws its own end screen. */
  chat: LobbyChat;
}) {
  const look = useStartLook(catalogEntry(s.results?.gameId));
  // One choice at a time: a second tap while the first is in flight does nothing.
  const [busy, setBusy] = useState(false);
  const choose = async (m: ClientMessage) => {
    if (busy) return;
    setBusy(true);
    try {
      await send(m);
    } finally {
      setBusy(false);
    }
  };
  const result = s.results;
  if (!result) return null;
  const entry = catalogEntry(result.gameId);
  const latest = s.history[0]?.gameId === result.gameId ? s.history[0] : undefined;
  const names = Object.fromEntries(players.map((p) => [p.id, p.name]));
  // Fall back to the names recorded with the game, for anyone who has since left.
  for (const h of s.history) for (const [id, n] of Object.entries(h.names)) names[id] ??= n;
  const byId = new Map(players.map((p) => [p.id, p]));
  const host = players.find((p) => p.id === s.hostId);
  const Reveal = entry?.ui?.Reveal;
  const standings: Standing[] = result.standings ?? latest?.standings ?? [];
  const mine = standings.find((st) => st.playerId === s.me);
  const winnerNames = result.winners.map((id) => names[id] ?? 'Someone');
  const me = s.me ? byId.get(s.me) : undefined;
  const summary = withNames(result.summary, names);

  // A game with its own end screen draws all of it (Secret Hitler's victory popup).
  const OwnResults = entry?.ui?.Results;
  if (OwnResults) {
    return (
      <OwnResults
        result={result}
        players={players}
        me={s.me}
        hostId={s.hostId}
        isHost={isHost}
        playAgain={() => void choose({ type: 'playAgain', look })}
        backToLobby={() => void choose({ type: 'backToLobby' })}
        chat={chat}
      />
    );
  }

  // Seated players get their own result; anyone who watched is told who won.
  let outcome: Outcome;
  let title: string;
  if (mine) {
    outcome = mine.outcome;
    title =
      mine.outcome === 'win'
        ? result.winners.length > 1
          ? 'You share the win'
          : 'You won'
        : mine.outcome === 'loss'
          ? 'You lost'
          : 'A draw';
  } else {
    outcome = result.winners.length ? 'reveal' : 'draw';
    title =
      result.winners.length === 0
        ? 'No winner'
        : result.winners.length === 1
          ? `${winnerNames[0]} won`
          : 'A shared win';
  }
  const lostTo = mine?.outcome === 'loss' && winnerNames.length > 0;
  const sealAvatar = mine
    ? me?.avatar
    : result.winners.length === 1
      ? byId.get(result.winners[0]!)?.avatar
      : undefined;

  return (
    <div className="results">
      <Lid className="results__head" corners={false}>
        <Ornament />
        <Ornament />
        <span className="jd-label">{entry?.meta.name ?? 'Game'} is over</span>
        <Verdict
          outcome={outcome}
          title={title}
          avatar={sealAvatar}
          detail={
            lostTo ? `${joinNames(winnerNames)} won. ${summary.replace(/\.$/, '')}.` : summary
          }
        />
        {result.winners.length > 0 && (
          <ul className="sr-only" aria-label="Winners">
            {result.winners.map((id) => (
              <li key={id}>{names[id] ?? 'Someone'}</li>
            ))}
          </ul>
        )}
        <Steps standings={standings} byId={byId} names={names} me={s.me} />
      </Lid>

      <div className="results__read">
        <CasinoHouse snapshot={s} over />
        {Reveal ? (
          <Reveal result={result} players={players} me={s.me} />
        ) : (
          <>
            {standings.length > 0 && (
              <section className="results__standings" aria-label="How everyone finished">
                <Ruled>
                  <h2>Standings</h2>
                </Ruled>
                <ol>
                  {standings.map((st, i) => {
                    const p = byId.get(st.playerId);
                    return (
                      <li
                        key={st.playerId}
                        data-outcome={st.outcome}
                        data-me={st.playerId === s.me || undefined}
                        style={{ animationDelay: `${1100 + i * 70}ms` }}
                      >
                        {p ? (
                          <Token avatar={p.avatar} size={36} />
                        ) : (
                          <span className="results__gone" />
                        )}
                        <span className="results__who">
                          <span className="results__name">
                            {names[st.playerId] ?? 'Someone'}
                            {st.playerId === s.me && <small> (you)</small>}
                          </span>
                          {(st.team || st.role) && (
                            <span className="results__role">
                              {[st.team, st.role].filter(Boolean).join(', ')}
                            </span>
                          )}
                        </span>
                        <OutcomeChip outcome={st.outcome}>{OUTCOME[st.outcome]}</OutcomeChip>
                      </li>
                    );
                  })}
                </ol>
              </section>
            )}
          </>
        )}
        <StoryView
          story={result.story}
          ctx={{
            names,
            players,
            order: [
              ...new Set([
                ...result.winners,
                ...standings.map((st) => st.playerId),
                ...players.map((p) => p.id),
              ]),
            ],
            me: s.me,
            winners: result.winners,
          }}
        />
        {/* Every game gets the numbers and the timeline, under its own reveal if it has one. */}
        <RecapStatsTable stats={result.stats} names={names} me={s.me} />
        <RecapTimeline events={result.recap} names={names} roundName={result.roundName} />
      </div>

      <div className="dock">
        {isHost ? (
          <>
            <Plaque go disabled={busy} onClick={() => void choose({ type: 'playAgain', look })}>
              Play {entry?.meta.name ?? 'it'} again
            </Plaque>
            <Plaque disabled={busy} onClick={() => void choose({ type: 'backToLobby' })}>
              {s.tableId ? 'Back to the table' : 'Back to lobby'}
            </Plaque>
          </>
        ) : (
          <p className="dock__wait">
            Waiting for {host?.name ?? 'the host'} to choose what&rsquo;s next
          </p>
        )}
        <LeaveTable snapshot={s} send={send} />
      </div>
    </div>
  );
}

/**
 * Everyone standing on blocks, the winners on the tall ones. The verdict and the standings say
 * the same in words, so this is only a picture. Left out for a crowd and for solo games.
 */
export function Steps({
  standings,
  byId,
  names,
  me,
}: {
  standings: Standing[];
  byId: Map<string, { id: string; avatar: Avatar }>;
  names: Record<string, string>;
  me?: string | null;
}) {
  if (standings.length < 2 || standings.length > 8) return null;
  // The winners stand in the middle, the way a podium does.
  const won = standings.filter((st) => st.outcome === 'win');
  const rest = standings.filter((st) => st.outcome !== 'win');
  const half = Math.floor(rest.length / 2);
  return (
    <ol className="steps" aria-hidden="true">
      {[...rest.slice(0, half), ...won, ...rest.slice(half)].map((st, i) => {
        const p = byId.get(st.playerId);
        return (
          <li key={st.playerId} data-outcome={st.outcome} style={{ '--i': i } as CSSProperties}>
            {p ? <Token avatar={p.avatar} size={44} /> : <span className="results__gone" />}
            <span className="steps__name">
              {st.playerId === me ? 'You' : (names[st.playerId] ?? 'Someone')}
            </span>
            <span className="steps__block" />
          </li>
        );
      })}
    </ol>
  );
}
