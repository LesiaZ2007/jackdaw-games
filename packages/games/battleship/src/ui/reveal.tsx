'use client';

import { useTheme, type GameUi, type ScreenPlayer } from '@jackdaw/ui';
import type { BattleshipReveal, BoardView, Mark } from '../rules';
import { FleetPanel } from './fleets';
import { SeaBoard } from './table';
import './battleship.css';

/** After the battle both fleets are public: every ship, every shot, on the same table. */
export const Reveal: NonNullable<GameUi['Reveal']> = ({ result, players }) => (
  <Ended rv={result.reveal as BattleshipReveal} players={players} />
);

export const TvReveal: NonNullable<GameUi['TvReveal']> = ({ result, players }) => (
  <Ended rv={result.reveal as BattleshipReveal} players={players} tv />
);

function Ended({
  rv,
  players,
  tv = false,
}: {
  rv: BattleshipReveal;
  players: ScreenPlayer[];
  tv?: boolean;
}) {
  const look = useTheme();
  const ids: [string, string] = [rv.players[0] ?? '', rv.players[1] ?? ''];
  const player = (id: string) => players.find((p) => p.id === id);
  const name = (id: string) => player(id)?.name ?? 'Someone';
  const boards = Object.fromEntries(ids.map((id) => [id, boardOf(rv, id)]));
  return (
    <div className={tv ? 'bs bs-end bs-end--tv' : 'bs bs-end'} data-look={look}>
      <SeaBoard
        names={[`${name(ids[0])}’s sea`, `${name(ids[1])}’s sea`]}
        scene={{
          ids,
          boards,
          ships: rv.fleets,
          log: [],
          seq: 0,
          me: null,
          rest: 0,
          key: 'end',
          picked: [],
          held: null,
        }}
      />
      <div className="bs-fleets">
        {ids.map((id) => (
          <FleetPanel
            key={id}
            id={id}
            player={player(id)}
            title={name(id)}
            board={boards[id]}
            ships={rv.fleets[id]}
            reactions={[]}
            active={false}
            size={tv ? 56 : 36}
          />
        ))}
      </div>
    </div>
  );
}

function boardOf(rv: BattleshipReveal, id: string): BoardView {
  const cells: Mark[] = Array.from({ length: 100 }, () => 'blank');
  const wrecks = rv.wrecks[id] ?? [];
  for (const shot of rv.shots[id] ?? []) cells[shot.cell] = shot.result === 'miss' ? 'miss' : 'hit';
  for (const wreck of wrecks) for (const cell of wreck.cells) cells[cell] = 'sunk';
  return { cells, wrecks, afloat: (rv.fleets[id]?.length ?? 0) - wrecks.length, ready: true };
}
