'use client';
import { useState } from 'react';
import type { GameUi, ScreenPlayer } from '@jackdaw/ui';
import type { View, Table as Board, Action } from '../rules';
import './eights.css';
import { leaders, suits, short, marks, names, type Code } from '@jackdaw/cards';
import { Hand, Card, Pile, Table, playerName } from '@jackdaw/cards/ui';
import { Country, Train } from './scenery';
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
      theme={'octo8 octo8-' + t.called + (t.ids.length > 5 ? ' octo8-long' : '')}
      tv={!me}
      me={me}
      players={players}
      skin={{ back }}
      scene={<Country />}
      revision={JSON.stringify([t.completed, t.counts, t.top])}
      header={
        <>
          <strong>Crazy Eights</strong>
          <span>Hand {Math.max(1, t.completed + Number(!t.paused))}</span>
          {t.options.match !== 'Single hand' && <span>To 100</span>}
        </>
      }
      seats={
        <Train
          ids={t.ids}
          players={players}
          me={me}
          counts={t.counts}
          scores={t.options.match === 'Single hand' ? undefined : t.scores}
          turn={t.paused ? undefined : t.turn}
          step={t.step}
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
                data-red={'hd'.includes(s)}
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
      <div className="octo8-platform">
        <button aria-label="Draw from stock" onClick={draw} disabled={!v?.draw}>
          <Pile count={t.stock} />
          <b>{t.stock} left</b>
        </button>
        <div>
          <Card card={t.top} from={t.by ?? 'stock'} />
          <b data-red={'hd'.includes(t.called)}>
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
  edge: true,
  PlayerScreen: ({ view, tableView, me, players, sendAction }) => (
    <Screen t={tableView} me={me} players={players} v={view} send={sendAction} />
  ),
  TvScreen: ({ tableView, players }) => <Screen t={tableView} players={players} />,
  about: {
    description:
      'Shed your hand by matching rank or suit. An eight changes the suit for the next player.',
    pictures: [
      {
        src: '/games/eights/phone.webp',
        alt: 'Crazy Eights on a phone: the deck and the card to match over a desert railway, a carriage for each player, and your hand below.',
      },
      {
        src: '/games/eights/desktop.webp',
        alt: 'Crazy Eights on a laptop: the deck and the card to match over a desert railway, a carriage for each player, and your hand below.',
        desktop: true,
      },
    ],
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
    aces: 'Reverse play. With two players, go again.',
  },
};
