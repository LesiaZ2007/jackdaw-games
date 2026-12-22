'use client';
import { useMoment, useTheme, VerdictMoment, Tally, type ScreenPlayer } from '@jackdaw/ui';
import type { ReactNode } from 'react';
import { DeckSkin, type Skin } from './card';
import { useTravel } from './travel';
import type { Scores } from '..';

export function playerName(players: ScreenPlayer[], id: string, me?: string) {
  return me === id ? 'You' : (players.find((p) => p.id === id)?.name ?? 'Away');
}
export function Scoresheet({
  ids,
  players,
  me,
  values,
  detail,
  waiting,
}: {
  ids: string[];
  players: ScreenPlayer[];
  me?: string;
  values: Scores;
  detail?: (id: string) => ReactNode;
  waiting: string[];
}) {
  return (
    <div className="jdck-seats">
      {ids.map((id) => (
        <div
          key={id}
          data-piece={id}
          data-count={id === me ? undefined : values[id]}
          data-active={waiting.includes(id)}
        >
          <span>
            {waiting.includes(id) && '› '}
            {playerName(players, id, me)}
          </span>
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
  revision,
  collect,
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
  revision: string;
  collect?: string;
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
  const root = useTravel(revision, collect);
  const [fresh, dismiss] = useMoment(moment.count);
  const resolve = (text: string) =>
    text.replace(/\{([^}]+)\}/g, (_, id) => playerName(players, id));
  const draw = !moment.winners.length || moment.winners.length === players.length;
  return (
    <DeckSkin.Provider value={skin}>
      <div ref={root} className={'jdck ' + theme + (tv ? ' jdck-tv' : '')} data-look={useTheme()}>
        <header>{header}</header>
        {seats}
        <section className="jdck-field" data-drop="table">
          {children}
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
