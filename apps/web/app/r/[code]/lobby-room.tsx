'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { systemText, type ChatMessage, type LobbySnapshot } from '@jackdaw/engine';
import { Chits, ReconnectingStrip, Sheet, Toast, type GameUi, type LobbyChat } from '@jackdaw/ui';
import { Notice } from '../../parts';
import { catalogEntry } from '@/lib/catalog';
import { screenPlayers } from '@/lib/lobby-view';
import { forgetSeat, rememberedSeat, rememberSeat } from '@/lib/identity';
import { setTalk, useTalk } from '@/lib/talk';
import { readSeen, unreadCount, writeSeen } from '@/lib/unread';
import { useTurnAlert } from '@/lib/alerts';
import { useLobby } from '@/lib/use-lobby';
import { useWakeLock } from '@/lib/wake-lock';
import { LobbyBar, type Panel } from './bar';
import { Chat } from './chat';
import { GameShell } from './game-shell';
import { JoinCard } from './join-card';
import { EndGameSheet, KnockSheet, MenuSheet } from './menu-sheet';
import { SimpleOffer } from './simple';
import { MeSheet } from './me-sheet';
import { Results } from './results';
import { ShareSheet } from './share-sheet';
import { StatsSheet } from './stats-sheet';
import { Waiting } from './waiting';
import '../lobby.css';
import '../../scenes.css';

const TILES = ['gules', 'azure', 'vert', 'sable'];

/** Whether a game starts with table talk folded away. */
const wantsRoom = (ui: GameUi | undefined) => ui?.roomy ?? ui?.edge === true;

/** The engine's chat line when the host ends a game early (`endGame` in lobby.ts). */
const ENDED_EARLY = 'The host ended the game early.';

/** Jackdaw's chat docks beside the lobby from here; a game's own lobby docks its chat from 1240px. */
const WIDE = '(min-width: 1024px)';
const WIDE_OWN = '(min-width: 1240px)';
/** A latecomer watches the game's own phone screen here; a phone on its side or a laptop gets the
 *  TV screen, fitted, which suits a wide window better. */
const WATCH_PHONE = '(max-width: 1023px) and (min-height: 520px)';
function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const mq = window.matchMedia(query);
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/**
 * Switch between Jackdaw's lobby and a game's own lobby as a view transition: each player's crest
 * and name fly from their seat on the track to their seat in the game's lobby (and back), and the
 * rest cross-fades. Without View Transitions, or with reduced motion, it just switches.
 */
function useLobbySwitch(want: boolean, shown: boolean, setShown: (full: boolean) => void) {
  const running = useRef(false);
  useEffect(() => {
    if (want === shown || running.current) return;
    // Start from the top, where the seats are in both layouts (the game list sits lower down).
    const swap = () => {
      flushSync(() => setShown(want));
      window.scrollTo({ top: 0, behavior: 'instant' });
    };
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (still || typeof document.startViewTransition !== 'function') {
      swap();
      return;
    }
    running.current = true;
    const t = document.startViewTransition(swap);
    void t.finished.finally(() => {
      running.current = false;
    });
  }, [want, shown, setShown]);
}

/**
 * The snapshot to draw. When a game that draws its own seats (`fullBleed`) starts or ends, the
 * old screen stays up for one frame while a view transition captures it, then the new one comes
 * in: each player's crest and name fly from their lobby seat to their place at the table, and
 * back again. Without View Transitions, or with reduced motion, it just switches.
 */
function useStatusSwitch(snapshot: LobbySnapshot | null): LobbySnapshot | null {
  const [shown, setShown] = useState(snapshot);
  const running = useRef(false);
  // Bumped when a transition finishes, to catch up with anything that arrived meanwhile.
  const [settled, setSettled] = useState(0);
  const flies = (s: LobbySnapshot | null) =>
    Boolean(
      s &&
      catalogEntry(
        s.status === 'in_game'
          ? s.session?.gameId
          : s.status === 'results'
            ? s.results?.gameId
            : s.selectedGameId,
      )?.ui?.fullBleed,
    );
  const animate = Boolean(
    snapshot &&
    shown &&
    snapshot.status !== shown.status &&
    flies(snapshot) &&
    flies(shown) &&
    snapshot.me === shown.me,
  );
  // Same screen (or nothing to fly): keep up with every poll.
  if (!animate && shown !== snapshot) setShown(snapshot);
  useEffect(() => {
    if (!animate || running.current) return;
    const swap = () => {
      flushSync(() => setShown(snapshot));
      window.scrollTo({ top: 0, behavior: 'instant' });
    };
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (still || typeof document.startViewTransition !== 'function') {
      swap();
      return;
    }
    running.current = true;
    const t = document.startViewTransition(swap);
    void t.finished.finally(() => {
      running.current = false;
      setSettled((n) => n + 1);
    });
  }, [animate, snapshot, settled]);
  return animate ? shown : snapshot;
}

/**
 * The time of the last chat message this tab has seen. It starts at the newest message on the
 * first snapshot (or where this tab left off before a refresh) and catches up whenever the chat
 * is on screen.
 */
function useChatSeen(code: string, chat: ChatMessage[] | undefined, onScreen: boolean) {
  const latest = chat?.[chat.length - 1]?.at ?? 0;
  const [seen, setSeen] = useState<number | null>(null);
  if (seen === null && chat) setSeen(readSeen(code) ?? latest);
  if (onScreen && seen !== null && seen < latest) setSeen(latest);
  useEffect(() => {
    if (seen !== null) writeSeen(code, seen);
  }, [code, seen]);
  return seen ?? latest;
}

/** One lobby, from joining through games and results, on this device. */
export function LobbyRoom({ code }: { code: string }) {
  const {
    snapshot: live,
    error,
    reconnecting,
    missing,
    send,
    clearError,
  } = useLobby(code, 'player');
  const snapshot = useStatusSwitch(live);
  useTurnAlert(live);
  const [panel, setPanel] = useState<Panel>(null);
  const [hadSeat, setHadSeat] = useState<string | null>(null);
  // Leaving from the menu: the seat going away is expected, not a removal.
  const [leaving, setLeaving] = useState(false);

  // A seat remembered from an earlier visit means a missing seat now was a removal.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- device storage is only readable after hydration
    setHadSeat(rememberedSeat(code));
  }, [code]);
  // Remember this device's seat so a refresh drops straight back in.
  useEffect(() => {
    if (snapshot?.me) rememberSeat(code, snapshot.me);
  }, [code, snapshot?.me]);
  // Seated during this visit too (adjusting state while rendering, not in an effect).
  if (snapshot?.me && hadSeat !== snapshot.me) setHadSeat(snapshot.me);

  // Players learn when the host stops a game early; the chat also says so.
  const [info, setInfo] = useState<string | null>(null);
  const [lastStatus, setLastStatus] = useState(snapshot?.status ?? null);
  const status = snapshot?.status ?? null;
  const [picking, setPicking] = useState(false);
  // A game with its own lobby (Avalon's round table) takes the whole screen under the bar,
  // with chat behind the bar's button, until the host goes back to the list of games.
  const wantFull =
    status === 'waiting' && !picking && Boolean(catalogEntry(snapshot?.selectedGameId)?.ui?.Lobby);
  const [shownFull, setShownFull] = useState(wantFull);
  // Moving between casino tables changes the status too, but nobody ended anything.
  const [lastTable, setLastTable] = useState(snapshot?.tableId);
  const sameTable = lastTable === snapshot?.tableId;
  if (!sameTable) {
    setLastTable(snapshot?.tableId);
    setPicking(false);
  }
  if (status !== lastStatus) {
    setLastStatus(status);
    setPicking(false);
    // Arriving in the waiting room: show the right lobby at once, with nothing to animate from.
    setShownFull(
      status === 'waiting' && Boolean(catalogEntry(snapshot?.selectedGameId)?.ui?.Lobby),
    );
    // Only when the host pressed End game: a linked game abandoned elsewhere also comes back
    // to the lobby, but without the engine's line in chat.
    const endedEarly =
      lastStatus === 'in_game' &&
      status === 'waiting' &&
      [...(snapshot?.chat ?? [])].reverse().find((m) => m.system)?.text === ENDED_EARLY;
    if (endedEarly && sameTable && snapshot?.me && snapshot.hostId !== snapshot.me)
      setInfo('The host ended the game. It won’t be scored.');
  }

  const notice = error?.message ?? info;
  const dismiss = useCallback(() => {
    clearError();
    setInfo(null);
  }, [clearError]);
  const close = useCallback(() => setPanel(null), []);

  const players = useMemo(() => (snapshot ? screenPlayers(snapshot) : []), [snapshot]);
  useLobbySwitch(wantFull, shownFull, setShownFull);
  const full = status === 'waiting' && shownFull;
  // A game drawn edge to edge (Secret Hitler, as secret-hitler.online) fills the main column.
  const bleed =
    (status === 'in_game' && Boolean(catalogEntry(snapshot?.session?.gameId)?.ui?.fullBleed)) ||
    (status === 'results' && Boolean(catalogEntry(snapshot?.results?.gameId)?.ui?.Results));
  // A game that fits the screen (Letterhoard's board, rack and buttons) never scrolls, and nor
  // does a latecomer's view of any game: the TV screen, fitted under the bar.
  const watching =
    status === 'in_game' &&
    (snapshot?.view === undefined || !snapshot.players.find((p) => p.id === snapshot.me)?.seated);
  const fit =
    status === 'in_game' && (watching || Boolean(catalogEntry(snapshot?.session?.gameId)?.ui?.fit));
  // A phone mid-game stays awake, so a turn isn't missed behind a dimmed screen.
  useWakeLock(status === 'in_game');
  const wide = useMedia(WIDE);
  const wideOwn = useMedia(WIDE_OWN);
  const watchPhone = useMedia(WATCH_PHONE);
  // A game's own lobby, or a game drawn edge to edge, draws table talk in its own style.
  const ownChat = full || bleed;
  // True when the chat is on screen without opening it.
  const talk = useTalk();
  const foldable = wide && !ownChat && status === 'in_game';
  const folded =
    foldable && (talk ? talk === 'folded' : wantsRoom(catalogEntry(snapshot?.session?.gameId)?.ui));
  const docked = ownChat ? wideOwn : wide && !folded;
  const seenAt = useChatSeen(code, snapshot?.chat, docked || panel === 'chat');

  // The same chat, worded for a game's own lobby to draw in its own style.
  const lobbyChat = useMemo<LobbyChat>(() => {
    const names = Object.fromEntries(players.map((p) => [p.id, p.name]));
    return {
      lines: (snapshot?.chat ?? []).map((m) => ({
        id: m.id,
        system: Boolean(m.system),
        text: m.system ? systemText(m, names) : m.text,
        playerId: m.playerId,
        name: m.playerId ? names[m.playerId] : undefined,
        mine: Boolean(m.playerId && m.playerId === snapshot?.me),
      })),
      send: async (text) => (await send({ type: 'chat', text })) !== null,
      open: panel === 'chat',
      close,
    };
  }, [snapshot?.chat, snapshot?.me, players, send, panel, close]);

  if (missing) {
    return (
      <main className="sc papered">
        <div className="sc-shelf sc-tipped" aria-hidden="true">
          {code.split('').map((letter, i) => (
            <span
              key={i}
              className="jd-chit"
              style={{ '--fill': `var(--${TILES[i % 4]})` } as React.CSSProperties}
            >
              {letter}
            </span>
          ))}
        </div>
        <div className="sc__say">
          <h1 className="jd-display">That lobby has closed</h1>
          <p>Lobby {code} doesn&rsquo;t exist, or it sat empty for a day and was tidied away.</p>
          <Link className="jd-plaque jd-plaque--go" href="/">
            Back to the start
          </Link>
        </div>
      </main>
    );
  }

  if (!snapshot) {
    return (
      <Centered>
        {reconnecting ? (
          <Notice title={<>Can&rsquo;t reach Jackdaw</>}>
            <p role="status">Check your connection; trying again…</p>
          </Notice>
        ) : (
          <>
            <Chits code={code} size={64} flip />
            <p className="jd-label lobby-status" role="status">
              Finding lobby {code}…
            </p>
          </>
        )}
      </Centered>
    );
  }

  if (!snapshot.me && leaving) {
    return (
      <Centered>
        <p className="jd-label lobby-status" role="status">
          Leaving lobby {code}…
        </p>
      </Centered>
    );
  }

  if (!snapshot.me) {
    const removed = Boolean(hadSeat);
    return (
      <Centered>
        <JoinCard
          code={code}
          snapshot={snapshot}
          removed={removed}
          onJoined={() => setHadSeat(null)}
          send={send}
          refusal={error?.code}
          onStopAsking={clearError}
          onForget={() => {
            forgetSeat(code);
            setHadSeat(null);
          }}
        />
        {reconnecting && <ReconnectingStrip />}
        {/* while the host decides, the card itself says so */}
        <Toast
          message={error?.code === 'ASK_HOST' ? null : notice}
          onDone={dismiss}
          alert={Boolean(error)}
        />
      </Centered>
    );
  }

  const me = snapshot.me;
  const isHost = snapshot.hostId === me;
  const talkLag =
    status === 'in_game' ? catalogEntry(snapshot.session?.gameId)?.ui?.talkLag : undefined;
  const unread = unreadCount(snapshot.chat, me, seenAt);

  return (
    <div
      className={
        full
          ? 'lobby-page lobby-page--full'
          : bleed
            ? 'lobby-page lobby-page--bleed'
            : fit
              ? `lobby-page lobby-page--fit${folded ? ' lobby-page--folded' : ''}`
              : `lobby-page${folded ? ' lobby-page--folded' : ''}${status === 'waiting' ? ' lobby-page--invite' : ''}`
      }
    >
      <LobbyBar
        code={code}
        status={snapshot.status}
        onOpen={(p) => (p === 'chat' && folded ? setTalk('docked') : setPanel(p))}
        unread={unread}
        host={isHost}
      />
      <div className="lobby-layout">
        <main className="lobby-main">
          {snapshot.status === 'waiting' && (
            <Waiting
              snapshot={snapshot}
              players={players}
              isHost={isHost}
              send={send}
              onOpen={setPanel}
              picking={picking}
              themed={full}
              setPicking={setPicking}
              chat={lobbyChat}
            />
          )}
          {snapshot.status === 'in_game' && catalogEntry(snapshot.session?.gameId)?.ui?.simple && (
            <SimpleOffer />
          )}
          {snapshot.status === 'in_game' && (
            <GameShell
              snapshot={snapshot}
              players={players}
              send={send}
              chat={lobbyChat}
              phone={watchPhone}
            />
          )}
          {snapshot.status === 'results' && (
            <Results
              snapshot={snapshot}
              players={players}
              isHost={isHost}
              send={send}
              chat={lobbyChat}
            />
          )}
        </main>
        {!ownChat && (
          <aside className="lobby-dock" aria-label="Chat">
            <Chat
              snapshot={snapshot}
              players={players}
              send={send}
              onFold={foldable ? () => setTalk('folded') : undefined}
              lag={talkLag}
            />
          </aside>
        )}
      </div>

      <ShareSheet open={panel === 'share'} onClose={close} code={code} />
      <StatsSheet
        open={panel === 'stats'}
        onClose={close}
        code={code}
        snapshot={snapshot}
        send={send}
      />
      <MenuSheet
        open={panel === 'menu'}
        onClose={close}
        code={code}
        snapshot={snapshot}
        send={send}
        onEdit={() => setPanel('me')}
        onLeaving={setLeaving}
      />
      <EndGameSheet
        open={panel === 'end' && snapshot.status === 'in_game' && isHost}
        onClose={close}
        send={send}
        canSave={Boolean(snapshot.canSave)}
      />
      <MeSheet open={panel === 'me'} onClose={close} snapshot={snapshot} send={send} />
      {(snapshot.houseId ?? snapshot.hostId) === me && (
        <KnockSheet knocks={snapshot.knocks} send={send} />
      )}
      <Sheet
        open={panel === 'chat' && !ownChat}
        onClose={close}
        title="Table talk"
        className="chat-sheet"
      >
        <div className="chat-sheet__body">
          <Chat snapshot={snapshot} players={players} send={send} lag={talkLag} />
        </div>
      </Sheet>
      {reconnecting && <ReconnectingStrip />}
      <Toast message={notice} onDone={dismiss} alert={Boolean(error)} />
    </div>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return <main className="state-page papered">{children}</main>;
}
