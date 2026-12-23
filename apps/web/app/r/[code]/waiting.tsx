'use client';

import Link from 'next/link';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import {
  BOT_LEVELS,
  BOT_LEVEL_NAMES,
  MAX_PLAYERS,
  canPlayForAway,
  startBlocker,
  type ClientMessage,
  type Lobby,
  type LobbySnapshot,
} from '@jackdaw/engine';
import {
  AvatarButton,
  Chits,
  Icon,
  Plaque,
  ReactionBar,
  SeatTrack,
  Sheet,
  Token,
  withNames,
  type LobbyChat,
  type ScreenPlayer,
} from '@jackdaw/ui';
import { catalogEntry } from '@/lib/catalog';
import { useStartLook } from '@/lib/game-ui';
import { games } from '@/lib/registry';
import { useOptionsDraft } from '@/lib/use-options-draft';
import type { Panel } from './bar';
import { CasinoDoor, CasinoFloor, CasinoHouse, CasinoTables, LeaveTable } from './casino';
import { NextUp } from './next-up';
import { GameShelves } from '../../shelves';
import '../lobby-table.css';

/** The ids that weren't here last time, so their tokens drop onto the track. */
function useArrivals(ids: string[]): Set<string> {
  const seen = useRef<Set<string> | null>(null);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const key = ids.join(',');
  useEffect(() => {
    const now = new Set(key ? key.split(',') : []);
    if (seen.current) {
      const arrived = [...now].filter((id) => !seen.current!.has(id));
      if (arrived.length) setFresh(new Set(arrived));
    }
    seen.current = now;
  }, [key]);
  return fresh;
}

/**
 * The seats as drawn ("track:15", "risk:6"): when they change (the host picks a game with its own
 * seats, or the track grows or shrinks), the old seats stay up one frame while a view transition
 * captures them, then each player's crest and name fly to their new seat. Without View
 * Transitions, or with reduced motion, it just switches.
 */
function useSeatStyle(want: string): string {
  const [shown, setShown] = useState(want);
  const running = useRef(false);
  // Bumped when a transition finishes, to catch up with anything that changed meanwhile.
  const [settled, setSettled] = useState(0);
  useEffect(() => {
    if (want === shown || running.current) return;
    const swap = () => flushSync(() => setShown(want));
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (still || flying || typeof document.startViewTransition !== 'function') {
      // Not in the effect itself: React can't flush while it's still committing.
      queueMicrotask(swap);
      return;
    }
    running.current = true;
    const t = document.startViewTransition(swap);
    void t.finished.finally(() => {
      running.current = false;
      setSettled((n) => n + 1);
    });
  }, [want, shown, settled]);
  return shown;
}

/** A game is being taken off the shelf or put back, so the seats just follow along. */
let flying = false;

/**
 * Changing games: the cover you tapped comes off its shelf and grows into the lobby's (and the
 * shelves come back the same way). Without View Transitions, or with reduced motion, it switches.
 */
function fly(cover: Element | null, change: () => void) {
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (still || typeof document.startViewTransition !== 'function') {
    change();
    window.scrollTo({ top: 0, behavior: 'instant' });
    return;
  }
  if (cover instanceof HTMLElement) cover.style.viewTransitionName = 'lob-cover';
  flying = true;
  const t = document.startViewTransition(() => {
    flushSync(change);
    window.scrollTo({ top: 0, behavior: 'instant' });
  });
  void t.finished.finally(() => {
    flying = false;
  });
}

/**
 * How well the bots play, one level for every bot at the table (2026-10-24: "game wide,
 * not bot specific"). The host picks Easy, Normal or Hard; everyone else sees which.
 */
function BotLevel({
  level,
  send,
}: {
  level: LobbySnapshot['botLevel'];
  /** Only the host's copy can change it. */
  send?: (m: ClientMessage) => Promise<LobbySnapshot | null>;
}) {
  const id = useId();
  return (
    <div className="bot-level">
      <span className="jd-label" id={id}>
        Bots play
      </span>
      {send ? (
        <span className="options__choices" role="radiogroup" aria-labelledby={id}>
          {BOT_LEVELS.map((l) => (
            <button
              key={l}
              type="button"
              role="radio"
              aria-checked={level === l}
              onClick={() => void send({ type: 'setBotLevel', level: l })}
            >
              {BOT_LEVEL_NAMES[l]}
            </button>
          ))}
        </span>
      ) : (
        <b>{BOT_LEVEL_NAMES[level]}</b>
      )}
    </div>
  );
}

/** What happens on the turn of someone whose phone has been away for three minutes. */
function AwayTurns({
  on,
  send,
}: {
  on: boolean;
  /** Only the host's copy can change it. */
  send?: (m: ClientMessage) => Promise<LobbySnapshot | null>;
}) {
  const id = useId();
  return (
    <div className="bot-level">
      <span className="jd-label" id={id}>
        If someone’s away 3 minutes
      </span>
      {send ? (
        <span className="options__choices" role="radiogroup" aria-labelledby={id}>
          {[false, true].map((v) => (
            <button
              key={String(v)}
              type="button"
              role="radio"
              aria-checked={on === v}
              onClick={() => void send({ type: 'setPlayForAway', on: v })}
            >
              {v ? 'Play for them' : 'Wait'}
            </button>
          ))}
        </span>
      ) : (
        <b>{on ? 'The table plays for them' : 'The game waits'}</b>
      )}
    </div>
  );
}

/** Mirror the server's start check, so the button explains itself before anyone taps it. */
function blockerFor(s: LobbySnapshot): string | null {
  const lobbyish = {
    selectedGameId: s.selectedGameId,
    players: s.players,
    gameOptions: s.gameOptions,
    casino: s.casino,
  } as unknown as Lobby;
  return startBlocker(lobbyish, { games });
}

export function Waiting({
  snapshot: s,
  players,
  isHost,
  send,
  onOpen,
  picking,
  themed: showOwnLobby,
  setPicking,
  chat,
}: {
  snapshot: LobbySnapshot;
  players: ScreenPlayer[];
  isHost: boolean;
  send: (m: ClientMessage) => Promise<LobbySnapshot | null>;
  onOpen: (p: Panel) => void;
  /** The host is looking at the list of games. */
  picking: boolean;
  /** Show the selected game's own lobby (the page decides, so it can animate the switch). */
  themed: boolean;
  /** The host wants the list of games (or is done with it). */
  setPicking: (picking: boolean) => void;
  /** The chat, for a game's own lobby to draw. */
  chat: LobbyChat;
}) {
  const arrivals = useArrivals(s.players.map((p) => p.id));
  const [managing, setManaging] = useState(false);
  const [tapped, setTapped] = useState<string | null>(null);
  const untap = useCallback(() => setTapped(null), []);
  const entry = catalogEntry(s.selectedGameId);
  const host = s.players.find((p) => p.id === s.hostId);
  const blocker = blockerFor(s);
  const count = s.players.length;
  const picked = s.selectedGameId ? games[s.selectedGameId] : undefined;
  const awayMatters =
    s.players.filter((p) => !p.bot).length > 1 && Boolean(picked && canPlayForAway(picked));
  const showPicker = picking || !entry;
  // At one of several casino tables `isHost` is whoever keeps it; the house is the lobby's host.
  const isHouse = (s.houseId ?? s.hostId) === s.me;
  const onFloor = Boolean(s.tables) && !s.tableId;
  // A game can seat everyone its own way in Jackdaw's lobby (poker: around the card table; Risk:
  // the war council's banners), drawn once that game is chosen. Otherwise the seat track, with as
  // many spaces as the chosen game seats (all 15 while choosing). A change of either flies.
  const seatStyle = useSeatStyle(
    `${(!showPicker && entry?.ui?.LobbySeats && entry.meta.id) || 'track'}:${
      entry && !showPicker ? Math.max(entry.meta.maxPlayers, count) : 15
    }`,
  );
  const [seatsOf, shownSpaces] = seatStyle.split(':') as [string, string];
  const spaces = Number(shownSpaces);
  const cols = spaces <= 4 ? spaces : spaces <= 6 ? 3 : spaces <= 8 ? 4 : 5;
  // Whole rows only, up to the next open seat: a big table doesn't need a page of empty rings.
  const drawn = Math.min(spaces, Math.ceil(Math.min(count + 1, spaces) / cols) * cols);
  const seatsEntry = seatsOf === 'track' ? undefined : catalogEntry(seatsOf);
  const GameSeats = seatsEntry?.ui?.LobbySeats;

  const seats = s.players.map((p) => ({
    id: p.id,
    name: p.name,
    avatar: p.avatar,
    host: p.id === s.hostId,
    away: !p.online && !p.bot,
    me: p.id === s.me,
    bot: p.bot,
    landing: arrivals.has(p.id),
    // Your own seat opens your look; the host can tap anyone else's to remove them.
    action:
      p.id === s.me
        ? `${p.name} (you): change your name, animal or color`
        : isHost
          ? p.bot
            ? `${p.name}: remove`
            : `${p.name}: remove or make host`
          : undefined,
  }));
  // The host can seat computer players in open seats, once the chosen game can play them (or
  // while no game is chosen yet).
  const selected = s.selectedGameId ? games[s.selectedGameId] : undefined;
  const addBot =
    isHost && (!selected || selected.bot) && count < Math.min(spaces, MAX_PLAYERS)
      ? () => void send({ type: 'addBot' })
      : undefined;
  const other = s.players.find((p) => p.id === tapped && p.id !== s.me);
  const mine = s.players.find((p) => p.id === s.me);
  const ThemedLobby = entry?.ui?.Lobby;
  // A game with its own lobby (Avalon's round table) draws the players and the options itself,
  // and fills the screen under Jackdaw's bar. The host can still go back to the list of games.
  const themed = Boolean(entry && ThemedLobby && showOwnLobby);
  const look = useStartLook(entry);
  const [lobbyOptions, setLobbyOptions] = useOptionsDraft(s.gameOptions, (o) =>
    send({ type: 'setOptions', options: o }),
  );
  // A second tap on Start while the first is in flight does nothing.
  const [starting, setStarting] = useState(false);
  const startGame = async () => {
    if (starting) return null;
    setStarting(true);
    try {
      return await send({ type: 'start', look });
    } finally {
      setStarting(false);
    }
  };
  const onSeat = (id: string) => (id === s.me ? onOpen('me') : isHost && setTapped(id));

  async function choose(id: string, cover: Element | null) {
    if (!isHost) return;
    const set = await send({ type: 'setGame', gameId: id });
    if (set) fly(cover, () => setPicking(false));
  }

  return (
    <div
      className={
        themed ? 'waiting waiting--themed' : showPicker ? 'waiting lob lob--picking' : 'waiting lob'
      }
    >
      {themed && entry && ThemedLobby && (
        <section className="waiting__themed" aria-label={`${entry.meta.name} lobby`}>
          <ThemedLobby
            code={s.code}
            players={players}
            me={s.me}
            hostId={s.hostId}
            isHost={isHost}
            options={lobbyOptions}
            setOptions={setLobbyOptions}
            blocker={blocker}
            start={startGame}
            onSeat={onSeat}
            changeGame={isHost ? () => setPicking(true) : undefined}
            reactions={s.reactions}
            react={(kind) => void send({ type: 'react', kind })}
            chat={chat}
            onAddBot={addBot}
            botLevel={s.players.some((p) => p.bot) ? s.botLevel : undefined}
            setBotLevel={isHost ? (level) => void send({ type: 'setBotLevel', level }) : undefined}
          />
        </section>
      )}

      {!themed && (
        <section className="lob-table" aria-labelledby="at-table">
          <div className="lob-invite">
            <button
              type="button"
              className="lob-invite__code"
              onClick={() => onOpen('share')}
              aria-label={`Invite people to lobby ${s.code}`}
            >
              <Chits code={s.code} size={54} />
            </button>
            <button type="button" className="lob-tool" onClick={() => onOpen('share')}>
              <Icon.share />
              Invite
            </button>
          </div>
          <div className="lob-head">
            <h2 id="at-table" className="jd-h2">
              {onFloor ? 'On the floor' : 'At the table'}
            </h2>
            <span>
              {onFloor ? `${count} here` : `${count} of ${spaces} seats`}
              {s.displays > 0 && `, ${s.displays} TV`}
            </span>
            {mine && showPicker && isHost && (
              <button
                type="button"
                className="lob-tool lob-mine"
                aria-label="Change your animal and color"
                onClick={() => onOpen('me')}
              >
                Your token
              </button>
            )}
          </div>
          {GameSeats && seatsEntry ? (
            <GameSeats
              seats={seats}
              max={seatsEntry.meta.maxPlayers}
              options={lobbyOptions}
              onSeat={onSeat}
              reactions={s.reactions}
              setOptions={isHost ? setLobbyOptions : undefined}
              onAddBot={addBot}
            />
          ) : (
            <SeatTrack
              className="lob-seats"
              seats={seats}
              spaces={drawn}
              cols={cols}
              onSeat={onSeat}
              reactions={s.reactions}
              transitions
              onAddBot={addBot}
            />
          )}
          {/* the shelves need the room on the host's screen; guests keep their look and reactions */}
          {mine && !(showPicker && isHost) && (
            <div className="lob-you">
              <AvatarButton avatar={mine.avatar} size={56} onClick={() => onOpen('me')} />
              <span className="lob-you__who">
                <b>{mine.name}</b>
                <button type="button" className="jd-link" onClick={() => onOpen('me')}>
                  Change your look
                </button>
              </span>
              <ReactionBar
                className="lob-you__react"
                onReact={(kind) => void send({ type: 'react', kind })}
              />
            </div>
          )}
          {(s.players.some((p) => p.bot) || awayMatters || (isHost && count > 1)) && (
            <div className="lob-tools">
              {s.players.some((p) => p.bot) && (
                <BotLevel level={s.botLevel} send={isHost ? send : undefined} />
              )}
              {awayMatters && (
                <AwayTurns on={Boolean(s.playForAway)} send={isHost ? send : undefined} />
              )}
              {isHost && count > 1 && (
                <button type="button" className="lob-tool" onClick={() => setManaging(true)}>
                  Manage players
                </button>
              )}
            </div>
          )}
          {s.tableId && (
            <div className="csn-leave">
              <LeaveTable snapshot={s} send={send} />
            </div>
          )}
          {s.casino && !showPicker && (
            <CasinoHouse snapshot={s} send={isHouse ? send : undefined} />
          )}
        </section>
      )}

      {!themed && s.casino && showPicker && (
        <div className="csn-room" data-host={isHost || onFloor || undefined}>
          <CasinoHouse snapshot={s} send={isHouse ? send : undefined} />
          {onFloor ? (
            <CasinoTables snapshot={s} send={send} />
          ) : (
            <CasinoFloor
              count={count}
              selected={s.selectedGameId}
              hostName={host?.name ?? 'The host'}
              onChoose={isHost ? (id, cover) => void choose(id, cover) : undefined}
            />
          )}
        </div>
      )}

      {!themed && showPicker && !s.casino && isHost && <CasinoDoor send={send} />}

      {!themed && showPicker && !s.casino && (
        <section className="lob-pick cab" aria-labelledby="home-shelves-title">
          <GameShelves
            title="Pick a game"
            group={count}
            selected={s.selectedGameId}
            onChoose={isHost ? choose : undefined}
            aside={
              isHost && entry ? (
                <button type="button" className="cab-surprise" onClick={() => setPicking(false)}>
                  Keep {entry.meta.name}
                </button>
              ) : (
                !isHost && (
                  <p className="lob-pick__who">
                    {host?.name ?? 'The host'} chooses. Tap a game to read about it.
                  </p>
                )
              )
            }
          />
        </section>
      )}

      {!themed && !showPicker && entry && (
        <NextUp
          key={entry.meta.id}
          entry={entry}
          count={count}
          isHost={isHost}
          hostName={host?.name ?? 'The host'}
          options={s.gameOptions}
          hide={s.casino && picked?.casino?.hides}
          casino={Boolean(s.casino)}
          onOptions={(o) => send({ type: 'setOptions', options: o })}
          onChange={() => fly(null, () => setPicking(true))}
        />
      )}

      {!themed && s.history.length > 0 && (
        <section className="waiting__history" aria-label="Recent games">
          <h2 className="jd-label">Recent games</h2>
          <ul>
            {s.history.slice(0, 3).map((h) => (
              <li key={h.endedAt}>
                <b>{catalogEntry(h.gameId)?.meta.name ?? h.gameId}</b>:{' '}
                {withNames(h.summary, h.names)}
                {h.winners.length > 0 && (
                  <> ({h.winners.map((w) => h.names[w] ?? 'someone').join(', ')})</>
                )}
              </li>
            ))}
          </ul>
          <button type="button" className="jd-link" onClick={() => onOpen('stats')}>
            All game stats
          </button>
        </section>
      )}

      {/* A game's own lobby has its own Start; the TV and stats stay in the bar. */}
      {!themed && !showPicker && (
        <div className="dock">
          {isHost ? (
            <>
              <Plaque
                go
                disabled={Boolean(blocker) || starting}
                aria-disabled={Boolean(blocker) || starting}
                onClick={() => void startGame()}
              >
                {entry ? `Start ${entry.meta.name}` : 'Start'}
              </Plaque>
              {blocker && <p className="dock__note">{blocker}</p>}
            </>
          ) : (
            <p className="dock__wait">
              Waiting for {host?.name ?? 'the host'} to{' '}
              {entry ? `start ${entry.meta.name}` : 'pick a game'}
            </p>
          )}
          <div className="dock__row">
            <Link className="jd-plaque jd-plaque--small" href={`/tv/${s.code}`} target="_blank">
              <Icon.tv />
              Show on TV
            </Link>
            <Plaque small onClick={() => onOpen('stats')}>
              <Icon.stats />
              Game stats
            </Plaque>
          </div>
        </div>
      )}

      <Sheet open={Boolean(other)} onClose={untap} title={other?.name ?? 'Player'}>
        {other && (
          <div className="seat-sheet">
            <div className="seat-sheet__who">
              <Token avatar={other.avatar} size={64} away={!other.online && !other.bot} />
              <span className="seat-sheet__note">
                {other.bot
                  ? `${other.name} is a computer player.`
                  : other.online
                    ? `${other.name} is at the table.`
                    : `${other.name} is away from their phone.`}
              </span>
            </div>
            {other.bot && <BotLevel level={s.botLevel} send={send} />}
            <Plaque
              className="seat-sheet__remove"
              onClick={() =>
                send({ type: 'kick', playerId: other.id }).then((r) => r && setTapped(null))
              }
            >
              {s.tableId
                ? `Send ${other.name} back to the floor`
                : `Remove ${other.name} from the lobby`}
            </Plaque>
            {!other.bot && (
              <Plaque
                small
                onClick={() =>
                  send({ type: 'transferHost', playerId: other.id }).then(
                    (r) => r && setTapped(null),
                  )
                }
              >
                {s.tableId ? `Let ${other.name} run this table` : `Make ${other.name} host`}
              </Plaque>
            )}
          </div>
        )}
      </Sheet>

      <Sheet open={managing} onClose={() => setManaging(false)} title="Manage players">
        {s.players.some((p) => p.bot) && <BotLevel level={s.botLevel} send={send} />}
        <ul className="manage">
          {s.players
            .filter((p) => p.id !== s.me)
            .map((p) => (
              <li key={p.id}>
                <Token avatar={p.avatar} size={36} away={!p.online && !p.bot} />
                <span className="manage__name">
                  {p.name}
                  {p.bot ? <small> bot</small> : !p.online && <small> away</small>}
                </span>
                {!p.bot && (
                  <Plaque
                    small
                    onClick={() =>
                      send({ type: 'transferHost', playerId: p.id }).then(() => setManaging(false))
                    }
                  >
                    {s.tableId ? 'Hand over' : 'Make host'}
                  </Plaque>
                )}
                <Plaque small onClick={() => send({ type: 'kick', playerId: p.id })}>
                  Remove
                </Plaque>
              </li>
            ))}
        </ul>
      </Sheet>
    </div>
  );
}
