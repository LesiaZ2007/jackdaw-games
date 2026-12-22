'use client';
import { useState } from 'react';
import type { GameUi, ScreenPlayer } from '@jackdaw/ui';
import type { View, Table as Board, Action } from '../rules';
import './durak.css';
import { marks, suit, short, type Code } from '@jackdaw/cards';
import { Hand, Card, Pile, Scoresheet, Table, playerName } from '@jackdaw/cards/ui';

function Blossom() {
  return (
    <g>
      {Array.from({ length: 14 }, (_, i) => (
        <g key={i} transform={'rotate(' + (i * 360) / 14 + ')'}>
          <path fill="var(--jdck-red)" d="M0 0C-4-13-13-29-2-32C7-35 8-22 0 0" />
          <path fill="var(--dpet-fire)" d="M0 0Q-10-20 0-28Q6-19 0 0" />
          <path fill="var(--jdck-paper)" d="M0-3Q-4-16 0-20L1-6" />
        </g>
      ))}
      <circle r="10" fill="var(--jdck-ink)" />
      {Array.from({ length: 9 }, (_, i) => (
        <circle
          key={i}
          transform={'rotate(' + i * 40 + ')'}
          cy="-7"
          r="1.45"
          fill="var(--jdck-paper)"
        />
      ))}
      <circle r="4" fill="var(--dpet-fire)" />
    </g>
  );
}
function Spray() {
  return (
    <g>
      <path
        d="M9 185Q109 128 45 52M58 141Q6 115 21 80M59 139Q102 96 104 46M69 120Q63 66 82 24"
        stroke="var(--dpet-leaf)"
        strokeWidth="2"
        fill="none"
      />
      {[
        [20, 177, -65],
        [39, 162, -48],
        [51, 150, -37],
        [61, 132, 42],
        [70, 106, 28],
        [73, 81, 14],
        [73, 62, -12],
        [28, 120, -28],
        [31, 111, 18],
        [92, 90, 25],
      ].map(([x, y, a], i) => (
        <g key={i} transform={`translate(${x} ${y}) rotate(${a}) scale(${1 - i * 0.047})`}>
          <path fill="var(--dpet-leaf)" d="M0 0C-20-31 7-27 2-54C18-33 13-19 0 0" />
          <path fill="var(--dpet-sage)" d="M0-1Q-5-27 4-40Q8-31 0-1M2-6Q13-23 14-32Q17-19 2-6" />
        </g>
      ))}
      {[
        [21, 83],
        [12, 71],
        [23, 64],
        [32, 75],
        [86, 30],
        [93, 19],
        [81, 14],
        [74, 23],
      ].map(([x, y], i) => (
        <g key={i} transform={`translate(${x} ${y})`}>
          <circle r="6" fill="var(--jdck-red)" />
          <path d="M-4 1Q-5-4 1-4" stroke="var(--jdck-paper)" fill="none" />
        </g>
      ))}
      <g transform="translate(43 40)">
        <Blossom />
      </g>
      <g transform="translate(80 148) scale(.72)">
        <Blossom />
      </g>
    </g>
  );
}
const back = (
  <>
    <rect x="9" y="9" width="82" height="122" rx="2" fill="var(--jdck-paper)" />
    <g transform="translate(13 10) scale(.64)">
      <Spray />
    </g>
  </>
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
            !t.active.includes(id)
              ? ' out'
              : id === t.defender
                ? ' DEF'
                : id === t.attacker
                  ? ' ATK'
                  : ''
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
      {[0, 1].map((i) => (
        <svg className="dpet-spray" key={i} viewBox="0 0 118 190" aria-hidden="true">
          <Spray />
        </svg>
      ))}
      <div className="dpet-stock" data-piece="spent">
        <div>
          {t.stock > 1 && (
            <div className="dpet-trump">
              <Card card={t.trump} travel={false} />
            </div>
          )}
          {t.stock !== 1 ? <Pile count={t.stock} /> : <Card card={t.trump} travel={false} />}
        </div>
        <b>{t.stock} left</b>
      </div>
      <div className="dpet-pairs" data-many={t.pairs.length > 3}>
        {!t.pairs.length ? (
          <div className="dpet-center">
            <svg viewBox="-35 -35 70 70" aria-hidden="true">
              <Blossom />
            </svg>
            <b>
              {name(t.attacker)} → {name(t.defender)}
            </b>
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
  art: { field: 'fretty', glyph: 'durak', band: 'azure' },
  fit: true,
  PlayerScreen: ({ view, tableView, me, players, sendAction }) => (
    <Screen t={tableView} me={me} players={players} v={view} send={sendAction} />
  ),
  TvScreen: ({ tableView, players }) => <Screen t={tableView} players={players} />,
  about: {
    description:
      'Attack your neighbor and defend your own hand. The last person holding cards is the durak, the fool.',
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
