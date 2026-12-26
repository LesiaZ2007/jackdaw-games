'use client';

import { useMoment, VerdictMoment, type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import type { SlapstickTableView } from '../rules';
import {
  Book,
  cx,
  MOMENT_MS,
  Side,
  useBookLook,
  useBookSounds,
  usePassed,
  useWakeSound,
  VOTES_MS,
} from './scene';
import { FinalBoard, Head, MatchupStage, Question, Roll, Scores } from './stage';
import { castOf, names, resultLine, votes, worth } from './words';
import { winnersOf } from '../outcome';
import './slapstick.css';

/** "Up next: the final". */
export function nextUp(t: SlapstickTableView): string {
  const final = t.round >= t.rounds;
  const bonus = worth({ final, round: t.round + 1 });
  return `${final ? 'The final is next' : `Round ${t.round + 1} is next`}${bonus ? `. ${bonus}` : ''}`;
}

/** One line on what the table is doing, for whoever is only watching. */
function hintOf(t: SlapstickTableView, name: (id: string) => string, judged: boolean): string {
  if (t.phase === 'write')
    return `${t.done.length} of ${t.players.length} ${t.final ? 'lines are in' : 'are done'}`;
  if (t.phase === 'vote') return `Vote on your phone. ${t.voted} of ${t.voters} votes in`;
  if (t.phase === 'scores') return nextUp(t);
  if (t.reveal) return judged ? resultLine(t.reveal, name) : 'The votes are in';
  return 'That’s the show';
}

type Props = Parameters<Extract<GameUi['TvScreen'], (p: never) => unknown>>[0];

/**
 * The show for a room: the pop-up book fills the screen. The question hangs in the sky, two
 * animals hold up the two lines, and the one with fewer votes falls flat.
 */
function Show({ tableView, reactions, now, tv, ...props }: Props & { tv?: boolean }) {
  const t = tableView as SlapstickTableView;
  const players = new Map((props.players as ScreenPlayer[]).map((p) => [p.id, p]));
  const name = (id: string) => players.get(id)?.name ?? 'Someone';
  const quick = t.reveal !== null && t.reveal.how !== 'votes';
  const judged = usePassed(t.shownAt, t.final || quick ? 400 : VOTES_MS, now);
  const late = usePassed(t.shownAt, MOMENT_MS, now);
  const [fresh, dismiss] = useMoment(t.history.length);
  useBookSounds(t, judged);
  useWakeSound();
  const cls = useBookLook(cx('slp--stage', tv && 'slp--tv'));
  const cast = castOf(t.round, t.matchup || 1);
  const m = t.reveal;
  const best = m?.final ? winnersOf(m) : [];

  return (
    <div className={cls}>
      <div className={`slp-set slp-set--${t.phase}`}>
        {(t.phase === 'vote' || t.phase === 'reveal') && !t.final ? (
          <MatchupStage t={t} players={players} name={name} judged={judged} />
        ) : (
          <Book key={`${t.phase === 'reveal' ? 'vote' : t.phase}:${t.round}`}>
            {t.phase === 'write' && (
              <>
                <Side side="l" animal={cast[0]} />
                <Side side="r" animal={cast[1]} />
              </>
            )}
          </Book>
        )}
        <div className="slp-flat">
          <Head t={t} now={now} tv={tv} />
          {t.phase === 'write' && (
            <>
              <h2 className="slp-q">
                {t.final
                  ? 'Everyone is answering the same prompt'
                  : 'Funny lines are being written'}
              </h2>
              <div className="slp-middle">
                <Roll ids={t.players} done={t.done} players={players} reactions={reactions} />
              </div>
            </>
          )}
          {(m || t.stage) && <Question text={(m ?? t.stage)!.text} name={name} />}
          {t.final && (m || t.stage) && <FinalBoard t={t} players={players} name={name} />}
          {t.phase === 'scores' && (
            <>
              <h2 className="slp-q">Scores</h2>
              <Scores t={t} players={players} reactions={reactions} />
            </>
          )}
          <div className="slp-dock">
            <p className="slp-hint">{hintOf(t, name, judged)}</p>
          </div>
        </div>
      </div>
      {fresh !== null && late && best.length === 1 && (
        <VerdictMoment
          key={fresh}
          size={tv ? 'tv' : undefined}
          outcome="reveal"
          title={`${names(best[0]!.by, name)} took the final!`}
          detail={`“${best[0]!.text}”, ${votes(best[0]!.voters.length)}`}
          avatar={players.get(best[0]!.by[0]!)?.avatar}
          onDone={dismiss}
        />
      )}
    </div>
  );
}

export const TvScreen: GameUi['TvScreen'] = (props) => <Show {...props} tv />;
/** The same show in the hand of someone who joined mid-game. */
export const WatchScreen: NonNullable<GameUi['WatchScreen']> = (props) => <Show {...props} />;
