'use client';
import { helper } from './helper';
import { useState } from 'react';
import type { GameUi, ScreenPlayer } from '@jackdaw/ui';
import type { RecapEvent } from '@jackdaw/engine';
import type { View, Table as Board, Action } from '../rules';
import './eights.css';
import { leaders, suits, short, marks, names, type Code, type Scores } from '@jackdaw/cards';
import { Hand, Card, Pile, Table, playerName } from '@jackdaw/cards/ui';
import { Country, Train } from './scenery';

const back = (
  <g fill="none" stroke="var(--o8-paper)" strokeWidth="2.5">
    {[18, 24, 30].map((r) => (
      <g key={r}>
        <circle cx="50" cy="40" r={r} />
        <circle cx="50" cy="100" r={r} />
      </g>
    ))}
    <path d="M16 70H84" stroke="var(--o8-accent)" strokeWidth="6" />
  </g>
);

function parseHeld(text: string): { id: string; held: number }[] {
  const out: { id: string; held: number }[] = [];
  for (const m of text.matchAll(/\{([^}]+)\} held (\d+)/g)) {
    out.push({ id: m[1]!, held: Number(m[2]) });
  }
  return out;
}

function Tickets({
  scores,
  history,
  recap,
  players,
  me,
  tv,
}: {
  scores: Scores;
  history: Scores[];
  recap: RecapEvent[];
  players: ScreenPlayer[];
  me?: string | null;
  tv?: boolean;
}) {
  const ids = Object.keys(scores).sort((a, b) => scores[b]! - scores[a]!);
  const name = (id: string) => playerName(players, id, me ?? undefined);
  return (
    <div className={`octo8 octo8-reveal${tv ? ' octo8-reveal--tv' : ''}`}>
      <ol className="octo8-ticket-list" aria-label="Hand tickets">
        {history.map((hand, i) => {
          const winners = leaders(hand);
          const gain = hand[winners[0]!] ?? 0;
          const held = parseHeld(recap[i]?.text ?? '');
          return (
            <li key={i} className="octo8-ticket is-winner">
              <div className="octo8-ticket-head">
                <span>
                  Hand {i + 1} · {winners.map(name).join(', ')}
                </span>
                <b>+{gain} pts</b>
              </div>
              {held.length > 0 && (
                <div className="octo8-ticket-items">
                  {held.map((item) => (
                    <span key={item.id}>
                      {name(item.id)}: {item.held}
                    </span>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      <div className="octo8-platform-totals" aria-label="Match totals">
        {ids.map((id) => (
          <span key={id}>
            {name(id)}: {scores[id]}
          </span>
        ))}
      </div>
    </div>
  );
}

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
  // One move at a time: a second tap on a slow phone would draw or play again.
  const [sending, setSending] = useState(false);
  async function move(a: Action): Promise<boolean> {
    if (sending || !send) return false;
    setSending(true);
    const ok = await send(a);
    setSending(false);
    return ok;
  }
  async function play(card: Code) {
    if (card[0] === '8') {
      set(card);
      call(card);
    } else await move({ type: 'play', card });
  }
  const name = (id: string) => playerName(players, id, me);
  const winners = t.last ? leaders(t.last) : [];
  const draw = () => void move({ type: 'draw' });
  const isMatch = t.options.match !== 'Single hand';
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
          {isMatch && <span>To 100</span>}
        </>
      }
      seats={
        <Train
          ids={t.ids}
          players={players}
          me={me}
          counts={t.counts}
          scores={isMatch ? t.scores : undefined}
          turn={t.paused ? undefined : t.turn}
          step={t.step}
        />
      }
      event={t.event + (t.debt ? ' · Draw ' + t.debt : '')}
      moment={{
        count: t.completed,
        winners,
        title: t.event,
        detail:
          'Hand ' + t.completed + ' · Ticket punched for +' + (t.last?.[winners[0]!] ?? 0) + ' pts',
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
                disabled={sending}
                onClick={async () => {
                  if (await move({ type: 'play', card: eight, call: s })) call(undefined);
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
      <div className="octo8-platform-wrap">
        <div className="octo8-platform">
          <button aria-label="Draw from stock" onClick={draw} disabled={!v?.draw}>
            <Pile count={t.stock} fresh={t.by || t.paused ? undefined : `${t.completed}`} />
            <b>{t.stock} left</b>
          </button>
          <div>
            <Card card={t.top} from={t.by ?? 'stock'} />
            <b className="octo8-plate" data-red={'hd'.includes(t.called)}>
              <span className="octo8-pip" aria-hidden="true">
                {marks[t.called]}
              </span>
              <span>{names[t.called]}</span>
            </b>
          </div>
        </div>
        {isMatch && (
          <div className="octo8-totals" aria-label="Match totals">
            {t.ids.map((id) => (
              <span key={id}>
                {name(id)} {t.scores[id]}
              </span>
            ))}
          </div>
        )}
      </div>
    </Table>
  );
}

export const eightsUi: GameUi = {
  helper,
  art: { field: 'bendy', glyph: 'eights', band: 'azure' },
  fit: true,
  edge: true,
  PlayerScreen: ({ view, tableView, me, players, sendAction }) => (
    <Screen t={tableView} me={me} players={players} v={view} send={sendAction} />
  ),
  TvScreen: ({ tableView, players }) => <Screen t={tableView} players={players} />,
  Reveal: ({ result, players, me }) => {
    const rv = result.reveal as { scores: Scores; history: Scores[] };
    return (
      <Tickets
        scores={rv.scores}
        history={rv.history}
        recap={result.recap ?? []}
        players={players}
        me={me}
      />
    );
  },
  TvReveal: ({ result, players }) => {
    const rv = result.reveal as { scores: Scores; history: Scores[] };
    return (
      <Tickets
        scores={rv.scores}
        history={rv.history}
        recap={result.recap ?? []}
        players={players}
        tv
      />
    );
  },
  about: {
    description:
      'Shed your hand by matching rank or suit. An eight changes the suit for the next player.',
    pictures: [
      {
        src: '/games/eights/phone.webp',
        alt: 'Crazy Eights on a phone: the deck and the card to match over a mountain railway, a carriage for each player, and your hand below.',
      },
      {
        src: '/games/eights/desktop.webp',
        alt: 'Crazy Eights on a laptop: the deck and the card to match over a mountain railway, a carriage for each player, and your hand below.',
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
