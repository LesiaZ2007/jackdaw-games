'use client';

import type { CSSProperties } from 'react';
import { Icon, range } from '@jackdaw/ui';
import { unfitReason, type CatalogEntry } from '@/lib/catalog';
import { fitName } from '@/lib/fit-name';
import { optionsSummary } from '@/lib/lobby-view';
import { games } from '@/lib/registry';
import { Caption, Framed } from '../../shelves';
import { HelperSwitch } from './helper';
import { OptionsPanel } from './options-panel';

/**
 * The game on the table: its cover, what it's like, the options (always in reach) and how a
 * round goes. The host can swap it for another from here.
 */
export function NextUp({
  entry,
  count,
  isHost,
  hostName,
  options,
  hide,
  casino,
  onOptions,
  onChange,
}: {
  entry: CatalogEntry;
  count: number;
  isHost: boolean;
  hostName: string;
  options: Record<string, unknown>;
  /** Options that mean nothing here (casino mode: a starting stack). */
  hide?: string[];
  /** Casino mode: played for the chips everyone already has. */
  casino?: boolean;
  onOptions: (o: Record<string, unknown>) => unknown;
  onChange: () => void;
}) {
  const { meta, art, about } = entry;
  const schema = games[meta.id]?.optionsSchema;
  const unfit = unfitReason(meta, count);

  return (
    <section
      className="lob-game"
      aria-labelledby="next-game"
      style={{ '--band': `var(--${art.band})` } as CSSProperties}
    >
      <div className="lob-game__cover">
        <Framed box={{ meta, art }} eager />
      </div>
      <div className="lob-game__what">
        <h2 id="next-game" className="jd-display" style={fitName(meta.name)}>
          {meta.name}
        </h2>
        <p className="lob-game__like">
          <Caption id={meta.id} />
        </p>
        <p className="lob-game__facts">
          <span>
            <Icon.people />
            {range([meta.minPlayers, meta.maxPlayers])}
          </span>
          <span>
            <Icon.clock />
            {range(meta.minutes)} min
          </span>
        </p>
        {/* the options at a glance, said aloud when the host changes one */}
        {schema && (
          <p className="sr-only" role="status">
            {optionsSummary(schema, options)}
          </p>
        )}
        {unfit && <p className="lob-game__why">{unfit}</p>}
        {isHost ? (
          <button type="button" className="lob-tool lob-game__change" onClick={onChange}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 8h13l-4-4M20 16H7l4 4" />
            </svg>
            Change game
          </button>
        ) : (
          <p className="lob-game__host">{hostName} picks the game and the options.</p>
        )}
      </div>
      <p className="lob-game__blurb">
        {casino
          ? 'Everyone plays with their own casino chips and keeps what they win. Whoever wins the most here takes the table, and if nobody comes out ahead, the house does.'
          : about.description}
      </p>
      <div className="lob-game__more">
        {schema && (
          <OptionsPanel
            schema={schema}
            options={options}
            hide={hide}
            editable={isHost}
            onChange={onOptions}
            help={entry.ui?.optionHelp}
            groups={entry.ui?.optionGroups}
          />
        )}
        {!games[meta.id]?.linked && <HelperSwitch gameId={meta.id} />}
        <details className="lob-how">
          <summary>How a round goes</summary>
          <ol>
            {about.steps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
          <a href={`/games/${meta.id}`} target="_blank" rel="noreferrer" className="jd-link">
            Full rules and pictures
          </a>
        </details>
      </div>
    </section>
  );
}
