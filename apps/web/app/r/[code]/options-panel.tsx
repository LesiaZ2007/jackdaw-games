'use client';

import { useState, type CSSProperties } from 'react';
import type { ZodType } from 'zod';
import { optionField } from '@/lib/option-field';
import { arrangeOptions, toggleKey, type OptionGroup } from '@jackdaw/ui';
import { useOptionsDraft } from '@/lib/use-options-draft';

interface FieldDef {
  type: string;
  minValue?: number | null;
  maxValue?: number | null;
  options?: readonly string[];
  description?: string;
}

/** The kinds of option the panel draws. */
const DRAWN = new Set(['number', 'boolean', 'enum']);

/** Turn "roundsToWin" into "Rounds to win". */
function label(key: string) {
  const words = key.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * A number with a wide range (Kings' 1 to 20 puzzles): a slider with − and + beside it for one
 * step at a time. Dragging moves the number at once; it's saved when the slider is let go.
 */
function SliderOption({
  label: name,
  value,
  min,
  max,
  onCommit,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onCommit: (v: number) => void;
}) {
  const [draft, setDraft] = useState(value);
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    setDraft(value);
  }
  const commit = (v: number) => v !== value && onCommit(v);
  return (
    <span className="options__slider">
      <button
        type="button"
        aria-label={`Fewer ${name.toLowerCase()}`}
        disabled={draft <= min}
        onClick={() => commit(draft - 1)}
      >
        −
      </button>
      <input
        type="range"
        min={min}
        max={max}
        step={1}
        value={draft}
        aria-label={name}
        style={{ '--fill': `${((draft - min) / (max - min)) * 100}%` } as CSSProperties}
        onChange={(e) => setDraft(Number(e.target.value))}
        onPointerUp={() => commit(draft)}
        onKeyUp={() => commit(draft)}
        onBlur={() => commit(draft)}
      />
      <button
        type="button"
        aria-label={`More ${name.toLowerCase()}`}
        disabled={draft >= max}
        onClick={() => commit(draft + 1)}
      >
        +
      </button>
      <b aria-live="polite">{draft}</b>
    </span>
  );
}

/**
 * A game's options, drawn from its Zod schema: numbers become steppers (sliders when the range
 * is wide), booleans toggles, enums a row of choices. Hosts change them; everyone else sees them
 * read-only.
 */
export function OptionsPanel({
  schema,
  options,
  editable,
  onChange,
  help,
  groups,
  hide,
}: {
  schema: ZodType;
  options: Record<string, unknown>;
  editable: boolean;
  /** A line under each option, by key: one for the option, or one per choice. */
  help?: Record<string, string | Record<string, string>>;
  /** Yes/no options to show together as a grid of toggle chips under one label. */
  groups?: OptionGroup[];
  /** Options to leave out. */
  hide?: string[];
  /** Sends the new options; may return the save's promise. */
  onChange: (next: Record<string, unknown>) => unknown;
}) {
  const [current, save] = useOptionsDraft(options, onChange);

  const shape = (schema as unknown as { shape?: Record<string, ZodType> }).shape;
  if (!shape || Object.keys(shape).length === 0) return null;
  // Only plain choices are drawn here; a game sets anything richer itself (Wavelength's teams).
  const fields = Object.entries(shape)
    .filter(([key]) => !hide?.includes(key))
    .map(([key, f]) => [key, optionField(f)] as const)
    .filter(([, f]) => DRAWN.has((f as unknown as { def: { type: string } }).def.type));

  const byKey = new Map(fields);
  const booleans = new Set(
    fields
      .filter(([, f]) => (f as unknown as { def: { type: string } }).def.type === 'boolean')
      .map(([k]) => k),
  );
  const items = arrangeOptions(
    fields.map(([k]) => k),
    booleans,
    groups,
  );

  return (
    <dl className="options">
      {items.map((item) => {
        if (item.type === 'group') {
          const g = item.group;
          if (g.hidden?.(current)) return null;
          return (
            <div key={`group:${g.label}`} className="options__row options__row--grid">
              <dt>{g.label}</dt>
              <dd className="options__grid" role="group" aria-label={g.label}>
                {item.keys.map((k) => {
                  const f = byKey.get(k) as unknown as FieldDef | undefined;
                  const name = g.short?.[k] ?? f?.description ?? label(k);
                  const on = Boolean(current[k]);
                  const off = g.disabled?.(k, current) ?? false;
                  return (
                    <button
                      key={k}
                      type="button"
                      role="switch"
                      aria-checked={on}
                      className="options__chip"
                      disabled={!editable || off}
                      onClick={() => save(toggleKey(current, k))}
                    >
                      {g.dots?.[k] && (
                        <i
                          className="options__dot"
                          style={{ background: g.dots[k] }}
                          aria-hidden="true"
                        />
                      )}
                      {name}
                    </button>
                  );
                })}
              </dd>
            </div>
          );
        }
        const key = item.key;
        const field = byKey.get(key)!;
        const f = field as unknown as FieldDef & { def: { type: string } };
        const type = f.def.type;
        const fallback = current[key] === undefined ? shape[key]?.safeParse(undefined) : undefined;
        const value = current[key] ?? (fallback?.success ? fallback.data : undefined);
        const set = (v: unknown) => save({ ...current, [key]: v });
        const h = help?.[key];
        const note = typeof h === 'string' ? h : h?.[String(value)];
        return (
          <div key={key} className="options__row">
            <dt>{f.description ?? label(key)}</dt>
            <dd>
              {type === 'number' && typeof value === 'number' ? (
                editable &&
                f.minValue != null &&
                f.maxValue != null &&
                f.maxValue - f.minValue >= 10 ? (
                  <SliderOption
                    label={f.description ?? label(key)}
                    value={value}
                    min={f.minValue}
                    max={f.maxValue}
                    onCommit={set}
                  />
                ) : editable ? (
                  <span className="options__stepper">
                    <button
                      type="button"
                      aria-label={`Fewer ${label(key).toLowerCase()}`}
                      disabled={f.minValue != null && value <= f.minValue}
                      onClick={() => set(value - 1)}
                    >
                      −
                    </button>
                    <b aria-live="polite">{value}</b>
                    <button
                      type="button"
                      aria-label={`More ${label(key).toLowerCase()}`}
                      disabled={f.maxValue != null && value >= f.maxValue}
                      onClick={() => set(value + 1)}
                    >
                      +
                    </button>
                  </span>
                ) : (
                  <b>{value}</b>
                )
              ) : type === 'boolean' ? (
                editable ? (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={Boolean(value)}
                    className="options__toggle"
                    onClick={() => set(!value)}
                  >
                    <span>{value ? 'On' : 'Off'}</span>
                  </button>
                ) : (
                  <b>{value ? 'On' : 'Off'}</b>
                )
              ) : type === 'enum' && f.options ? (
                editable ? (
                  <span className="options__choices" role="radiogroup" aria-label={label(key)}>
                    {f.options.map((o) => (
                      <button
                        key={o}
                        type="button"
                        role="radio"
                        aria-checked={value === o}
                        onClick={() => set(o)}
                      >
                        {label(o)}
                      </button>
                    ))}
                  </span>
                ) : (
                  <b>{label(String(value))}</b>
                )
              ) : (
                <b>{String(value ?? '')}</b>
              )}
            </dd>
            {note && <dd className="options__help">{note}</dd>}
          </div>
        );
      })}
    </dl>
  );
}
