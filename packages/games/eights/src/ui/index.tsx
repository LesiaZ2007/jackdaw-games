'use client';
import { useState } from 'react';
import type { GameUi, ScreenPlayer } from '@jackdaw/ui';
import type { View, Table as Board, Action } from '../rules';
import './eights.css';
import { leaders, suits, short, marks, names, type Code } from '@jackdaw/cards';
import { Hand, Card, Pile, Scoresheet, Table, playerName } from '@jackdaw/cards/ui';
function Express() {
  return (
    <svg
      className="octo8-print"
      viewBox="0 0 600 180"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
    >
      <circle cx="465" cy="64" r="49" fill="var(--octo8-sun)" />
      <path
        fill="var(--octo8-hill)"
        d="M0 113L98 18L134 58L157 37L267 119L353 53L400 93L454 46L494 82L534 32L600 110V180H0"
      />
      <path
        fill="var(--jdck-paper)"
        d="M57 58L98 18L134 58L98 37L103 51L86 41ZM492 84L534 32L578 85L538 54L521 66L528 50Z"
      />
      <path fill="var(--octo8-rail)" d="M0 66Q75 72 118 109T291 128L437 114L600 58V180H0" />
      <g fill="var(--jdck-paper)">
        <path d="M0 114H113V145H0ZM117 114H233V145H117ZM237 114H349V145H237ZM353 114H435Q459 114 474 141L473 145H353Z" />
        <path d="M490 144H600V146H490ZM16 155H560V157H16Z" />
      </g>
      <g fill="var(--jdck-ink)">
        {Array.from({ length: 23 }, (_, i) => (
          <rect key={i} x={5 + i * 19.5} y="119" width="13" height="9" rx="2" />
        ))}
        <path d="M435 118Q455 118 463 132H441Z" />
      </g>
      <path d="M0 134H462L472 141H0Z" fill="var(--jdck-red)" />
      {[0, 117, 237, 353].map((x) => (
        <g key={x} transform={'translate(' + x + ' 145)'} fill="var(--jdck-ink)">
          <circle cx="16" r="7" />
          <circle cx="31" r="7" />
          <circle cx="87" r="7" />
          <circle cx="102" r="7" />
        </g>
      ))}
    </svg>
  );
}
const back = (
  <g fill="none" stroke="var(--jdck-paper)" strokeWidth="2.5">
    {[18, 23, 28, 33].map((r) => (
      <g key={r}>
        <circle cx="50" cy="40" r={r} />
        <circle cx="50" cy="100" r={r} />
      </g>
    ))}
    <path d="M16 70H84" stroke="var(--octo8-sun)" strokeWidth="7" />
  </g>
);
function Screen({
  t,
  v,
  me,
  players,
  send,
}: {
  t: Board;
  me?: string;
  players: ScreenPlayer[];
  v?: View;
  send?: (a: Action) => Promise<boolean>;
}) {
  const [pick, set] = useState<Code>();
  const [wild, call] = useState<Code>();
  const chosen = pick && v?.legal.includes(pick) ? pick : undefined;
  const eight = wild && v?.legal.includes(wild) ? wild : undefined;
  function play(card: Code) {
    if (card[0] === '8') {
      set(card);
      call(card);
    } else send?.({ type: 'play', card });
  }
  const name = (id: string) => playerName(players, id, me);
  const winners = t.last ? leaders(t.last) : [];
  const draw = () => send?.({ type: 'draw' });
  return (
    <Table
      theme="octo8"
      tv={!me}
      me={me}
      players={players}
      skin={{ back }}
      revision={JSON.stringify([t.completed, t.counts, t.top])}
      header={
        <>
          <strong>Crazy Eights</strong>
          <span>
            {t.step === 1 ? '→' : '←'} Hand {Math.max(1, t.completed + Number(!t.paused))}
          </span>
          {t.options.match !== 'Single hand' && <span>To 100</span>}
        </>
      }
      seats={
        <Scoresheet
          players={players}
          ids={t.ids}
          me={me}
          waiting={t.paused ? [] : [t.turn]}
          values={t.counts}
          detail={(id) => (t.options.match === 'Single hand' ? '' : ' / ' + t.scores[id])}
        />
      }
      event={t.event + (t.debt ? ' · Draw ' + t.debt : '')}
      moment={{
        count: t.completed,
        winners,
        title: t.event,
        detail: 'Hand ' + t.completed + ' · ' + (t.last?.[winners[0]!] ?? 0) + ' points',
      }}
      actions={
        eight ? (
          <>
            {suits.map((s) => (
              <button
                key={s}
                className="octo8-call"
                aria-label={'Call ' + names[s]}
                onClick={() => {
                  call(undefined);
                  send?.({ type: 'play', card: eight, call: s });
                }}
              >
                {marks[s]}
              </button>
            ))}
            <button onClick={() => call(undefined)}>Cancel</button>
          </>
        ) : v?.draw ? (
          <button onClick={draw}>
            {t.debt ? 'Draw ' + t.debt : t.stock ? 'Draw' : 'Draw or pass'}
          </button>
        ) : chosen ? (
          <button onClick={() => play(chosen)}>
            {chosen[0] === '8' ? 'Name a suit' : 'Play ' + short(chosen)}
          </button>
        ) : (
          <span>
            {t.paused ? 'Hand complete' : t.turn === me ? 'Your play' : name(t.turn) + ' to play'}
          </span>
        )
      }
      hand={
        v && (
          <Hand
            cards={v.hand}
            legal={v.legal}
            selected={chosen ? [chosen] : []}
            onSelect={(c) => {
              set(c);
              call(undefined);
            }}
            onPlay={play}
          />
        )
      }
    >
      <Express />
      <div className="octo8-platform">
        <button aria-label="Draw from stock" onClick={draw} disabled={!v?.draw}>
          <Pile count={t.stock} />
          <b>{t.stock} left</b>
        </button>
        <div>
          <Card card={t.top} from={t.by ?? 'stock'} />
          <b>
            {marks[t.called]} {names[t.called]}
          </b>
        </div>
      </div>
    </Table>
  );
}
export const eightsUi: GameUi = {
  art: { field: 'bendy', glyph: 'eights', band: 'azure' },
  fit: true,
  PlayerScreen: ({ view, tableView, me, players, sendAction }) => (
    <Screen t={tableView} me={me} players={players} v={view} send={sendAction} />
  ),
  TvScreen: ({ tableView, players }) => <Screen t={tableView} players={players} />,
  about: {
    description:
      'Shed your hand by matching rank or suit. An eight changes the suit for the next player.',
    steps: [
      'Deal seven each for two players or five each for more. Match the top card or play an eight and call a suit.',
      'With no match, draw as the table agreed. Play if possible. Stack twos if enabled or take the debt and lose your turn.',
      'First out wins the hand. Score the other hands at 50 per eight, 10 per face, one per ace and face value otherwise. Play a single hand or race to 100.',
    ],
  },
  optionHelp: {
    draw: 'Draw only when stuck.',
    twos: 'Stack twos or draw the total and miss a turn.',
    queens: 'Skip the next player.',
    aces: 'Reverse play.',
  },
};
