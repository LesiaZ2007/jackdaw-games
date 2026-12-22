'use client';

import type { GameUi, ScreenPlayer } from '@jackdaw/ui';
import { describeRound, roundOutcome, roundWinners } from '../outcome';
import type { RpsAction, RpsPlayerView } from '../rules';
import { flipped, revealing, useRevealBeat } from './beat';
import { Poster } from './poster';
import { THROW_NAME } from './word';

/** Rock Paper Scissors on a phone: the whole poster is the button. */
export const PlayerScreen: GameUi['PlayerScreen'] = ({
  view,
  me,
  players,
  sendAction,
  reactions,
}) => {
  const v = view as RpsPlayerView;
  const name = (id: string) => players.find((p) => p.id === id)?.name ?? 'Someone';
  const last = v.history.at(-1);
  const step = useRevealBeat(v.history.length);
  const out = last && flipped(step);
  const how = out && last.picks[me] ? roundOutcome(last, me).outcome : null;
  const left = v.players.length - v.picked.length;

  let title = v.round > v.rounds ? 'That was the last one' : `Round ${v.round} of ${v.rounds}`;
  let detail = v.myPick
    ? `${THROW_NAME[v.myPick]} it is. ${left ? `Waiting for ${left} more` : 'Everyone’s in'}`
    : 'Press a word to throw it';
  if (v.round > v.rounds) detail = 'Adding up the points';
  if (last && revealing(step) && !out) [title, detail] = [`Round ${last.round}`, 'Everyone’s in'];
  if (how) {
    title =
      how === 'win'
        ? roundWinners(last!).length > 1
          ? 'You share the round'
          : 'You win the round'
        : how === 'loss'
          ? 'You lose the round'
          : 'Stand-off';
    detail = describeRound(last!, me, name);
  }
  return (
    <Poster
      table={v}
      players={players as ScreenPlayer[]}
      me={me}
      step={step}
      mine={v.myPick}
      onPick={(pick) => void sendAction({ type: 'pick', pick } satisfies RpsAction)}
      reactions={reactions}
      title={title}
      detail={detail}
    />
  );
};
