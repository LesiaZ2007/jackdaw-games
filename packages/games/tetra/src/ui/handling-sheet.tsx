'use client';

import { Sheet } from '@jackdaw/ui';
import { SLIDES, type Handling } from './handling';

const MOVES: [string, string][] = [
  ['Drag sideways', 'Slide the glass'],
  ['Tap left or right', 'Turn it that way'],
  ['Pull down', 'Bring it down'],
  ['Flick down', 'Drop it'],
  ['Flick up', 'Hold it for later'],
];

/** The same on a keyboard. */
export const KEY_MOVES: [string, string][] = [
  ['Left, right', 'Slide'],
  ['Up or X', 'Turn right'],
  ['Z', 'Turn left'],
  ['A', 'Half turn'],
  ['Down', 'Fall faster'],
  ['Space', 'Drop'],
  ['C', 'Hold'],
];

/** How the controls feel, the sound, and what each swipe does. */
export function HandlingSheet({
  open,
  onClose,
  value,
  onChange,
}: {
  open: boolean;
  onClose: () => void;
  value: Handling;
  onChange: (h: Handling) => void;
}) {
  return (
    <Sheet open={open} onClose={onClose} title="Controls">
      <div className="ttr-sheet">
        <Choice
          label="Holding left or right slides"
          options={Object.keys(SLIDES) as Handling['slide'][]}
          value={value.slide}
          onPick={(slide) => onChange({ ...value, slide })}
        />
        <Choice
          label="Sound"
          options={['On', 'Off']}
          value={value.sound ? 'On' : 'Off'}
          onPick={(s) => onChange({ ...value, sound: s === 'On' })}
        />
        <Moves list={MOVES} kind="touch" />
        <Moves list={KEY_MOVES} kind="keys" />
      </div>
    </Sheet>
  );
}

function Moves({ list, kind }: { list: [string, string][]; kind: 'touch' | 'keys' }) {
  return (
    <dl className={`ttr-sheet__moves ttr-sheet__moves--${kind}`}>
      {list.map(([how, what]) => (
        <div key={how}>
          <dt>{how}</dt>
          <dd>{what}</dd>
        </div>
      ))}
    </dl>
  );
}

function Choice<T extends string>({
  label,
  options,
  value,
  onPick,
}: {
  label: string;
  options: T[];
  value: T;
  onPick: (v: T) => void;
}) {
  return (
    <div className="ttr-choice" role="radiogroup" aria-label={label}>
      <span className="ttr-choice__label">{label}</span>
      <div className="ttr-choice__row">
        {options.map((o) => (
          <button
            key={o}
            type="button"
            role="radio"
            aria-checked={o === value}
            onClick={() => onPick(o)}
          >
            {o}
          </button>
        ))}
      </div>
    </div>
  );
}
