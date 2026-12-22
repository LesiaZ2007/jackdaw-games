'use client';

import type { CSSProperties } from 'react';
import { PlayerReaction, Token, type ScreenPlayer } from '@jackdaw/ui';
import type { Reaction } from '@jackdaw/engine';
import { beats, PICKS, type Pick, type RpsTableView } from '../rules';
import { flipped, revealing } from './beat';
import { THROW_NAME, Word } from './word';
import './rps.css';

/**
 * The poster: three bands, three words. You throw by pressing a word. When everyone's in, the
 * chant inks one band at a time; then the bands take the room their throwers give them, and
 * each word does to the next what the hands would.
 */
export function Poster({
  table,
  players,
  me,
  step,
  mine,
  onPick,
  reactions,
  title,
  detail,
  tv,
}: {
  table: RpsTableView;
  players: ScreenPlayer[];
  me?: string;
  step: number;
  mine?: Pick | null;
  onPick?: (p: Pick) => void;
  reactions?: Reaction[];
  title: string;
  detail: string;
  tv?: boolean;
}) {
  const byId = new Map(players.map((p) => [p.id, p]));
  const name = (id: string) => (id === me ? 'You' : (byId.get(id)?.name ?? 'Someone'));
  const last = table.history.at(-1);
  const showing = last !== undefined && revealing(step);
  const out = showing && flipped(step);
  const chant = showing && !out;
  const size = tv ? 52 : 28;
  const thrown = (p: Pick) =>
    out ? table.players.filter((id) => last.picks[id] === p) : ([] as string[]);
  const scores = Object.fromEntries(
    table.players.map((id) => [id, (table.scores[id] ?? 0) - (chant ? (last.points[id] ?? 0) : 0)]),
  );
  const choosing = Boolean(onPick) && !showing && table.round <= table.rounds;

  return (
    <div className={`rps${tv ? ' rps--tv' : ''}`}>
      <header className="rps-head" role="status">
        <h2>{title}</h2>
        <p>{detail}</p>
      </header>

      <div
        className={`rps-bands${chant ? ' is-chant' : ''}${!showing && mine ? ' has-mine' : ''}`}
        role={choosing ? 'radiogroup' : undefined}
        aria-label={choosing ? 'Your throw' : undefined}
      >
        {PICKS.map((p, i) => {
          const who = thrown(p);
          const cls = [
            'rps-band',
            `rps-band--${p}`,
            chant && i >= step && 'is-blank',
            chant && i === step - 1 && 'is-said',
            !showing && mine === p && 'is-mine',
            out && !who.length && 'is-gone',
          ]
            .filter(Boolean)
            .join(' ');
          const beater = PICKS.find((q) => beats(q, p))!;
          const inside = (
            <>
              <Word word={p} beaten={out && who.length > 0 && thrown(beater).length > 0} />
              {who.length > 0 && (
                <span className="rps-who">
                  {who.map((id) => (
                    <span key={id} className={last!.points[id] ? 'is-up' : ''}>
                      {byId.has(id) && <Token avatar={byId.get(id)!.avatar} size={size} />}
                      <b>{name(id)}</b>
                      {last!.points[id]! > 0 && <strong>+{last!.points[id]}</strong>}
                    </span>
                  ))}
                </span>
              )}
            </>
          );
          const style = { '--n': Math.max(1, who.length) } as CSSProperties;
          return choosing ? (
            <button
              key={p}
              type="button"
              role="radio"
              aria-checked={mine === p}
              aria-label={THROW_NAME[p]}
              className={cls}
              style={style}
              onClick={() => {
                navigator.vibrate?.(12);
                onPick!(p);
              }}
            >
              {inside}
            </button>
          ) : (
            <div key={p} className={cls} style={style}>
              {inside}
            </div>
          );
        })}
      </div>

      <ol className="rps-scores" aria-label="Points">
        {[...table.players]
          .sort((a, b) => scores[b]! - scores[a]!)
          .map((id) => {
            const p = byId.get(id);
            const ready = !showing && table.picked.includes(id);
            return (
              <li key={id} className={ready || showing ? 'is-in' : ''}>
                <span className="rps-tok">
                  {p && <Token avatar={p.avatar} size={size} away={!p.online} title={p.name} />}
                  <PlayerReaction reactions={reactions} playerId={id} />
                </span>
                {tv && <span>{name(id)}</span>}
                <b>{scores[id]}</b>
                <span className="sr-only">{ready ? 'has thrown' : ''}</span>
              </li>
            );
          })}
      </ol>
    </div>
  );
}
