'use client';
import { Shuffle, useMoment, useTheme, VerdictMoment, Tally, type ScreenPlayer } from '@jackdaw/ui';
import type { CSSProperties, ReactNode } from 'react';
import { Card, DeckSkin, type Skin } from './card';
import { useTravel, type Lively } from './travel';
import type { Scores } from '..';

export function playerName(players: ScreenPlayer[], id: string, me?: string) {
  return me === id ? 'You' : (players.find((p) => p.id === id)?.name ?? 'Away');
}
/**
 * A seat's name. Bots drop their title, since a phone has room for one word a seat, unless a
 * person at the table goes by the same name.
 */
export const seatName = (players: ScreenPlayer[], id: string, me?: string) => {
  const full = playerName(players, id, me);
  const short = full.replace(/^Bot /, '');
  return players.some((p) => p.id !== id && p.name === short) ? full : short;
};
export function Scoresheet({
  ids,
  players,
  me,
  values,
  detail,
  mark,
  waiting,
}: {
  ids: string[];
  players: ScreenPlayer[];
  me?: string;
  values: Scores;
  detail?: (id: string) => ReactNode;
  /** A picture above the name, such as Hearts' moon. */
  mark?: (id: string) => ReactNode;
  waiting: string[];
}) {
  return (
    <div className="jdck-seats">
      {ids.map((id, i) => (
        <div
          key={id}
          data-piece={id}
          data-count={id === me ? undefined : values[id]}
          data-active={waiting.includes(id)}
          style={{ '--at': ids.length > 1 ? (2 * i) / (ids.length - 1) - 1 : 0 } as CSSProperties}
        >
          {mark?.(id)}
          <span>{seatName(players, id, me)}</span>
          <b>
            <Tally value={values[id]!} />
            {detail?.(id)}
          </b>
        </div>
      ))}
    </div>
  );
}
export function Table({
  theme,
  tv,
  skin,
  scene,
  revision,
  collect,
  lively,
  fresh: deal,
  header,
  seats,
  event,
  players,
  children,
  actions,
  hand,
  moment,
  me,
}: {
  theme: string;
  tv?: boolean;
  skin: Skin;
  /** The picture behind everything, drawn to the edges. */
  scene: ReactNode;
  revision: string;
  collect?: string;
  /** Deal, throw and gather cards with more show. */
  lively?: Lively;
  /** Names the deal while nobody has played to it yet: a pack shuffles mid-table once. */
  fresh?: string;
  header: ReactNode;
  seats: ReactNode;
  event: string;
  players: ScreenPlayer[];
  children: ReactNode;
  actions?: ReactNode;
  hand?: ReactNode;
  me?: string;
  moment: { count: number; winners: string[]; title: string; detail: string };
}) {
  const root = useTravel(revision, collect, lively);
  const [fresh, dismiss] = useMoment(moment.count);
  const resolve = (text: string) =>
    text.replace(/\{([^}]+)\}/g, (_, id) => playerName(players, id));
  const draw = !moment.winners.length || moment.winners.length === players.length;
  return (
    <DeckSkin.Provider value={skin}>
      <div ref={root} className={'jdck ' + theme + (tv ? ' jdck-tv' : '')} data-look={useTheme()}>
        <div className="jdck-scene" aria-hidden="true">
          {scene}
        </div>
        <header>{header}</header>
        {seats}
        <section className="jdck-field" data-drop="table">
          {children}
          {deal && <Shuffle key={deal} on middle card={<Card travel={false} />} />}
        </section>
        <div className="jdck-event" role="status">
          {resolve(event)}
        </div>
        {!tv && (
          <>
            <div className="jdck-actions">{actions}</div>
            {hand}
          </>
        )}
        {lively && (
          <span className="jdck-blank" aria-hidden="true">
            <Card />
          </span>
        )}
        {fresh !== null && (
          <VerdictMoment
            key={fresh}
            outcome={!me ? 'reveal' : draw ? 'draw' : moment.winners.includes(me) ? 'win' : 'loss'}
            size={tv ? 'tv' : undefined}
            title={resolve(moment.title)}
            detail={resolve(moment.detail)}
            onDone={dismiss}
          />
        )}
      </div>
    </DeckSkin.Provider>
  );
}
