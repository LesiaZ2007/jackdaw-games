'use client';

import type { Reaction } from '@jackdaw/engine';
import type { GameUi, ScreenPlayer } from '@jackdaw/ui';
import { listNames, roundWinners } from '../outcome';
import { beats, type RoundResult, type RpsTableView } from '../rules';
import { flipped, revealing, useRevealBeat } from './beat';
import { Poster } from './poster';
import { THROW_NAME } from './word';

/** The poster for everyone to look at: on the TV, or for someone watching on a phone. */
function Public({
  t,
  players,
  reactions,
  tv,
}: {
  t: RpsTableView;
  players: ScreenPlayer[];
  reactions?: Reaction[];
  tv?: boolean;
}) {
  const name = (id: string) => players.find((p) => p.id === id)?.name ?? 'Someone';
  const last = t.history.at(-1);
  const step = useRevealBeat(t.history.length);
  const left = t.players.length - t.picked.length;
  let title = t.round > t.rounds ? 'That was the last one' : `Round ${t.round} of ${t.rounds}`;
  let detail =
    t.round > t.rounds
      ? 'Adding up the points'
      : left
        ? `${left} still to throw`
        : 'Everyone has thrown';
  if (last && revealing(step)) {
    title = `Round ${last.round}`;
    detail = 'Everyone has thrown';
    if (flipped(step)) {
      const won = roundWinners(last);
      title = roundTitle(last, won, name);
      detail = roundDetail(last, won, name);
    }
  }
  return (
    <Poster
      table={t}
      players={players}
      step={step}
      reactions={reactions}
      title={title}
      detail={detail}
      tv={tv}
    />
  );
}

export const TvScreen: GameUi['TvScreen'] = ({ tableView, players, reactions }) => (
  <Public
    t={tableView as RpsTableView}
    players={players as ScreenPlayer[]}
    reactions={reactions}
    tv
  />
);
export const WatchScreen: NonNullable<GameUi['WatchScreen']> = ({
  tableView,
  players,
  reactions,
}) => (
  <Public t={tableView as RpsTableView} players={players as ScreenPlayer[]} reactions={reactions} />
);

function roundTitle(last: RoundResult, winners: string[], name: (id: string) => string) {
  if (winners.length === 0) return 'Stand-off';
  if (winners.length === 1) return `${name(winners[0]!)} takes round ${last.round}`;
  return `${listNames(winners, name)} share round ${last.round}`;
}

/** "Rock beat Lark and Magpie", from the public throws only. */
function roundDetail(last: RoundResult, winners: string[], name: (id: string) => string) {
  if (winners.length === 0) return 'Nobody got ahead this round.';
  const pick = last.picks[winners[0]!]!;
  const beaten = Object.keys(last.picks).filter((id) => beats(pick, last.picks[id]!));
  if (!winners.every((id) => last.picks[id] === pick))
    return 'Everyone at the top scored the same.';
  return `${THROW_NAME[pick]} beat ${listNames(beaten, name, 3)}.`;
}
