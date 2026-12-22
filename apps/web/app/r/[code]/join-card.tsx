'use client';

import { type CSSProperties, useEffect, useRef, useState } from 'react';
import { nameClash, type Avatar, type ClientMessage, type LobbySnapshot } from '@jackdaw/engine';
import {
  AvatarPicker,
  Chits,
  CREST_CHOICES,
  Lid,
  Plaque,
  TINT_CHOICES,
  takenAvatars,
  Token,
} from '@jackdaw/ui';
import {
  getDeviceToken,
  rememberAvatar,
  rememberedAvatar,
  rememberedName,
  rememberName,
  rememberSeat,
} from '@/lib/identity';
import { catalogEntry } from '@/lib/catalog';
import { Ornament } from '../../parts';
import { Framed } from '../../shelves';

/** How many times a removed player's knock is repeated before it waits for a tap. */
const KNOCK_TRIES = 30;

/** Pick an avatar nobody else in the lobby has, preferring the one this device used before. */
function freeAvatar(taken: Avatar[], preferred: Avatar | null): Avatar {
  const crests = new Set(taken.map((a) => a.crest));
  const tints = new Set(taken.map((a) => a.tint));
  if (preferred && !crests.has(preferred.crest) && !tints.has(preferred.tint)) return preferred;
  return {
    crest: CREST_CHOICES.find((c) => !crests.has(c)) ?? CREST_CHOICES[0],
    tint: TINT_CHOICES.find((t) => !tints.has(t)) ?? TINT_CHOICES[0],
  };
}

/** Taking a seat: name, animal and color. Also handles moving a seat over from another phone. */
export function JoinCard({
  code,
  snapshot,
  removed,
  onJoined,
  onForget,
  refusal,
  onStopAsking,
  send,
}: {
  code: string;
  snapshot: LobbySnapshot;
  removed: boolean;
  onJoined: () => void;
  onForget: () => void;
  /** The code of the server's last refusal, e.g. ASK_HOST while the host decides. */
  refusal?: string;
  onStopAsking: () => void;
  send: (m: ClientMessage) => Promise<LobbySnapshot | null>;
}) {
  const taken = snapshot.players.map((p) => p.avatar);
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState<Avatar>(() => freeAvatar(taken, null));
  const [busy, setBusy] = useState(false);
  const [moving, setMoving] = useState(false);
  const [rejoin, setRejoin] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- device storage is only readable after hydration
    setName(rememberedName() ?? '');
    setAvatar(
      freeAvatar(
        snapshot.players.map((p) => p.avatar),
        rememberedAvatar(),
      ),
    );
    // Only on first render: later polls must not overwrite what the player picked.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const full = snapshot.players.length >= 15;
  const game = catalogEntry(snapshot.selectedGameId);
  // Seats drawn round the table: always a few free ones.
  const places = Math.min(15, Math.max(8, snapshot.players.length + 2));
  const playing = snapshot.status === 'in_game';
  // The host removed this device earlier and is being asked whether to let it back in.
  const asking = refusal === 'ASK_HOST';
  // Locked to new players. Someone the host removed may still ask to come back.
  const locked = Boolean(snapshot.locked) && !removed;

  async function join() {
    const trimmed = name.trim();
    if (!trimmed) return setError('Type your name, so the table knows who you are.');
    const clash = nameClash(snapshot.players, trimmed);
    if (clash) return setError(`${clash} Add an initial or pick another.`);
    setBusy(true);
    setError(null);
    rememberName(trimmed);
    rememberAvatar(avatar);
    const s = await send({ type: 'join', name: trimmed, avatar });
    setBusy(false);
    if (s?.me) {
      rememberSeat(code, s.me);
      onJoined();
    }
  }

  // While the host decides, keep asking quietly: the seat opens the moment they say yes.
  const retry = useRef(join);
  useEffect(() => {
    retry.current = join;
  });
  // It slows from every 4s to every 12s and stops after a while ("Ask again" starts it over).
  const [gaveUp, setGaveUp] = useState(false);
  useEffect(() => {
    if (!asking || gaveUp) return;
    let tries = 0;
    let t: ReturnType<typeof setTimeout>;
    const next = () => {
      t = setTimeout(
        () => {
          tries++;
          if (tries >= KNOCK_TRIES) return setGaveUp(true);
          void retry.current();
          next();
        },
        Math.min(12_000, 4000 + 4000 * Math.floor(tries / 5)),
      );
    };
    next();
    return () => clearTimeout(t);
  }, [asking, gaveUp]);

  async function redeem() {
    if (rejoin.trim().length !== 6) return setError('Rejoin codes are 6 letters.');
    setBusy(true);
    setError(null);
    let res: Response;
    let body: (LobbySnapshot & { error?: { message: string } }) | null;
    try {
      res = await fetch(`/api/lobby/${code}/rejoin`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-player-token': getDeviceToken() },
        body: JSON.stringify({ rejoinCode: rejoin.trim().toUpperCase() }),
      });
      body = (await res.json().catch(() => null)) as typeof body;
    } catch {
      return setError('Could not reach the lobby. Check your connection.');
    } finally {
      setBusy(false);
    }
    if (!res.ok || !body?.me)
      return setError(body?.error?.message ?? 'That rejoin code is wrong or has expired.');
    rememberSeat(code, body.me);
    onJoined();
    // The next poll picks up the moved seat; reload so every panel starts fresh.
    window.location.reload();
  }

  return (
    <Lid className="join-card" corners={false}>
      <Ornament />
      <Ornament />
      <div className="join-card__head">
        <div className="join-table" style={{ '--of': places } as CSSProperties}>
          <div className="join-table__mid">
            <span className="jd-label">Joining lobby</span>
            <Chits code={code} size={40} flip />
          </div>
          <ul aria-label="Who’s here">
            {snapshot.players.map((p, i) => (
              <li key={p.id} style={{ '--i': i } as CSSProperties}>
                <Token avatar={p.avatar} size={48} />
                <span>{p.name}</span>
              </li>
            ))}
            {!full && (
              <li
                key={`${avatar.crest}${avatar.tint}`}
                className="join-table__you"
                style={{ '--i': snapshot.players.length } as CSSProperties}
              >
                <Token avatar={avatar} size={48} />
                <span>{name.trim() || 'You'}</span>
              </li>
            )}
            {Array.from({ length: Math.max(0, places - snapshot.players.length - 1) }, (_, i) => (
              <li
                key={`open${i}`}
                className="join-table__open"
                aria-hidden="true"
                style={{ '--i': snapshot.players.length + 1 + i } as CSSProperties}
              />
            ))}
          </ul>
        </div>
        {removed ? (
          <p className="join-card__note" role="alert">
            You were removed from this lobby, or your seat moved to another phone. You can take a
            new seat.
          </p>
        ) : (
          <p className="join-card__note">
            {snapshot.players.length} {snapshot.players.length === 1 ? 'person is' : 'people are'}{' '}
            here
            {game ? `, getting ready for ${game.meta.name}` : ''}.
            {playing ? ' A game is on; you’ll be seated for the next one.' : ''}
          </p>
        )}
        {game && (
          <div className="join-card__game" aria-hidden="true">
            <Framed box={game} eager />
            <span className="jd-display">{game.meta.name}</span>
          </div>
        )}
      </div>

      {asking ? (
        <div className="join-card__asking" role="status">
          <Token avatar={avatar} size={64} />
          <h2 className="jd-h3">Waiting for the host</h2>
          <p>
            The host removed you from this lobby. They&rsquo;ve been asked whether to let you back
            in; you&rsquo;ll be seated as soon as they say yes.
          </p>
          {gaveUp && (
            <button
              type="button"
              className="jd-link"
              onClick={() => {
                setGaveUp(false);
                void retry.current();
              }}
            >
              Ask again
            </button>
          )}
          <button type="button" className="jd-link" onClick={onStopAsking}>
            Stop asking
          </button>
        </div>
      ) : moving ? (
        <div className="grid gap-3">
          <label className="grid gap-1.5">
            <span className="jd-label">Rejoin code from your other phone</span>
            <input
              className="jd-input join-card__rejoin"
              value={rejoin}
              onChange={(e) =>
                setRejoin(
                  e.target.value
                    .replace(/[^a-z]/gi, '')
                    .toUpperCase()
                    .slice(0, 6),
                )
              }
              placeholder="ABCDEF"
              autoCapitalize="characters"
              autoComplete="off"
              onKeyDown={(e) => e.key === 'Enter' && redeem()}
            />
          </label>
          <Plaque go onClick={redeem} disabled={busy}>
            Move my seat here
          </Plaque>
          <button type="button" className="jd-link" onClick={() => setMoving(false)}>
            Take a new seat instead
          </button>
        </div>
      ) : (
        <div className="grid gap-4">
          <label className="join-card__name">
            <span className="jd-label">Your name</span>
            <span className="join-card__row">
              <Token avatar={avatar} size={52} />
              <input
                className="jd-input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={20}
                placeholder="e.g. Jackdaw"
                autoComplete="nickname"
                onKeyDown={(e) => e.key === 'Enter' && join()}
              />
            </span>
          </label>
          <AvatarPicker
            value={avatar}
            onChange={setAvatar}
            takenBy={takenAvatars(snapshot.players)}
          />
          <Plaque go onClick={join} disabled={busy || full || locked}>
            {locked
              ? 'The host has locked this lobby'
              : full
                ? 'This lobby is full'
                : busy
                  ? 'Taking a seat…'
                  : playing
                    ? 'Watch, and play next game'
                    : 'Take a seat'}
          </Plaque>
          {removed && (
            <button type="button" className="jd-link" onClick={onForget}>
              Dismiss this message
            </button>
          )}
          <button type="button" className="jd-link" onClick={() => setMoving(true)}>
            Moving from another phone? Enter your rejoin code
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="join-card__error">
          {error}
        </p>
      )}
    </Lid>
  );
}
