'use client';
import { helper } from './helper';
import { useState } from 'react';
import type { GameUi, ScreenPlayer } from '@jackdaw/ui';
import type { View, Table as Board, Action } from '../rules';
import './durak.css';
import { marks, suit, short, type Code } from '@jackdaw/cards';
import { Hand, Card, Pile, Scoresheet, Table, playerName, seatName } from '@jackdaw/cards/ui';

const back = (
  <image
    href="/games/durak/back.webp"
    x="5"
    y="5"
    width="90"
    height="130"
    preserveAspectRatio="xMidYMid slice"
  />
);
function Screen({
  t,
  v,
  me,
  send,
  players,
}: {
  t: Board;
  me?: string;
  players: ScreenPlayer[];
  v?: View;
  send?: (a: Action) => Promise<boolean>;
}) {
  const [pick, set] = useState<Code>();
  const [target, aim] = useState<Code>();
  const moves = v?.moves ?? [];
  const legal = moves.flatMap((a) => ('card' in a ? [a.card] : []));
  const chosen = pick && legal.includes(pick) ? pick : undefined;
  const selectedTarget = t.pairs.some((x) => x.attack === target && !x.cover) ? target : undefined;
  const find = (c: Code, under?: string) =>
    moves.find(
      (a) =>
        'card' in a &&
        a.card === c &&
        a.type !== 'transfer' &&
        (a.type !== 'cover' || !under || a.under === under),
    );
  const play = (c: Code, drop?: string) => {
    const under = drop && drop !== 'table' ? drop : selectedTarget;
    const action = find(c, under);
    if (action) send?.(action);
    else set(c);
  };
  const transfer = moves.find((a) => a.type === 'transfer' && a.card === chosen);
  const other = moves.find((a) => a.type === 'pass' || a.type === 'take');
  const name = (id: string) => playerName(players, id, me);
  const last = t.last;
  const done = t.active.length < 2;
  const winners = done
    ? t.ids.filter((id) => !t.active.includes(id))
    : last
      ? t.ids.filter((id) => (last.took ? id !== last.defender : id === last.defender))
      : [];
  const title = done
    ? t.event
    : last
      ? '{' + last.defender + '} ' + (last.took ? 'picked up' : 'held firm')
      : '';
  return (
    <Table
      theme="dpet"
      tv={!me}
      me={me}
      players={players}
      skin={{ back }}
      scene={
        <>
          <div className="dpet-flowers" />
          <div className="dpet-ledge" />
        </>
      }
      revision={t.revision + ':' + t.rounds}
      collect={last?.took ? last.defender : 'spent'}
      header={
        <>
          <strong>Durak</strong>
          <span>Bout {t.rounds + Number(!done)}</span>
          <span>Trump {marks[suit(t.trump)]}</span>
        </>
      }
      seats={
        <Scoresheet
          ids={t.ids}
          players={players}
          me={me}
          waiting={t.waiting}
          values={t.counts}
          detail={(id) =>
            !t.active.includes(id) ? (
              <small> out</small>
            ) : id === t.defender ? (
              <small> defends</small>
            ) : id === t.attacker ? (
              <small> attacks</small>
            ) : (
              ''
            )
          }
        />
      }
      event={t.event}
      moment={{
        count: t.rounds,
        winners,
        title,
        detail: last ? last.size + ' cards on the tray' : '',
      }}
      actions={
        <>
          {!moves.length ? (
            <span>
              {done
                ? 'Game over'
                : t.defending
                  ? name(t.defender) + ' defending'
                  : t.pairs.length
                    ? 'Waiting for throws'
                    : name(t.attacker) + ' to attack'}
            </span>
          ) : (
            <>
              {transfer ? (
                <button onClick={() => send?.(transfer)}>Transfer {short(chosen!)}</button>
              ) : (
                <span>
                  {t.defending
                    ? selectedTarget
                      ? 'Beat ' + short(selectedTarget)
                      : 'Defend'
                    : t.pairs.length
                      ? 'Throw in'
                      : 'Attack'}
                </span>
              )}
              {chosen && find(chosen, selectedTarget) && (
                <button onClick={() => play(chosen)}>
                  {t.defending ? 'Cover' : 'Play'} {short(chosen)}
                </button>
              )}
              {other && (
                <button onClick={() => send?.(other)}>
                  {other.type === 'pass' ? 'Pass' : 'Take'}
                </button>
              )}
            </>
          )}
        </>
      }
      hand={
        v && (
          <Hand
            cards={v.hand}
            legal={legal}
            selected={chosen ? [chosen] : []}
            onSelect={set}
            onPlay={play}
          />
        )
      }
    >
      <div className="dpet-stock" data-piece="spent">
        {t.stock ? (
          <>
            <div>
              {t.stock > 1 && (
                <div className="dpet-trump">
                  <Card card={t.trump} travel={false} />
                </div>
              )}
              {t.stock > 1 ? (
                <Pile count={t.stock} fresh={t.rounds || t.pairs.length ? undefined : 'first'} />
              ) : (
                <Card card={t.trump} travel={false} />
              )}
            </div>
            <b>{t.stock} left</b>
          </>
        ) : (
          <>
            <i className="dpet-suit" data-red={/[hd]/i.test(suit(t.trump))}>
              {marks[suit(t.trump)]}
            </i>
            <b>is trump. No more cards to draw.</b>
          </>
        )}
      </div>
      <div className="dpet-pairs" data-many={t.pairs.length > 3} data-empty={!t.pairs.length}>
        {!t.pairs.length ? (
          <div className="dpet-center">
            <b>{seatName(players, t.attacker, me)}</b>
            <i>{t.attacker === me ? 'attack' : 'attacks'}</i>
            <b>{t.defender === me ? 'you' : seatName(players, t.defender)}</b>
          </div>
        ) : (
          t.pairs.map(({ attack, by, cover }) => (
            <button
              key={attack}
              data-drop={attack}
              aria-label={'Beat ' + short(attack)}
              aria-pressed={attack === selectedTarget}
              disabled={!!cover || !t.defending || me !== t.defender}
              onClick={() => {
                if (chosen && find(chosen, attack)) play(chosen, attack);
                else aim(attack === selectedTarget ? undefined : attack);
              }}
            >
              <Card card={attack} from={by} />
              {cover && <Card card={cover} from={t.defender} />}
            </button>
          ))
        )}
      </div>
    </Table>
  );
}
export const durakUi: GameUi = {
  helper,
  art: { field: 'fretty', glyph: 'durak', band: 'azure' },
  fit: true,
  upright: true,
  edge: true,
  PlayerScreen: ({ view, tableView, me, players, sendAction }) => (
    <Screen t={tableView} me={me} players={players} v={view} send={sendAction} />
  ),
  TvScreen: ({ tableView, players }) => <Screen t={tableView} players={players} />,
  about: {
    description:
      'Attack your neighbor and defend your own hand. The last person holding cards is the durak, the fool.',
    pictures: [
      {
        src: '/games/durak/phone.webp',
        alt: 'Durak on a phone: attacking and beating cards in front of a dark still life of flowers, the trump beside them, and your hand below.',
      },
      {
        src: '/games/durak/desktop.webp',
        alt: 'Durak on a laptop: attacking and beating cards in front of a dark still life of flowers, the trump beside them, and your hand below.',
        desktop: true,
      },
    ],
    steps: [
      'Deal six each. The face-up bottom card sets trump. Lowest trump attacks first.',
      'Beat each card with a higher one of the same suit or trump a plain suit. Tap an attack to target it. Before covering, transfer with a matching rank if enabled.',
      'After a defense or a decision to take, throw in any rank on the table or pass. Stop at six attacks or the defender’s starting hand size.',
      'Refill to six, attacker first and defender last. A successful defender attacks next. Taking skips that turn. Empty your hand once the stock runs out.',
    ],
  },
  optionHelp: {
    throwers: 'Both neighbors of the defender or everyone else can throw in.',
    transfer: 'Pass an uncovered attack clockwise by adding the same rank.',
    deck: 'The short deck starts at six.',
  },
};
