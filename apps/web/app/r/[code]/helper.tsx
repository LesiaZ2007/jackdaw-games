'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Icon, type GameUi } from '@jackdaw/ui';
import { setHelper, useHelper } from '@/lib/helper';
import '../helper.css';

/** The switch in the lobby and the menu. */
export function HelperSwitch({ gameId, note }: { gameId: string; note?: string }) {
  const { on } = useHelper(gameId);
  return (
    <label className="helper-switch">
      <input
        type="checkbox"
        role="switch"
        checked={on}
        onChange={(e) => setHelper(gameId, { on: e.target.checked, toured: false })}
      />
      <span className="helper-switch__box" aria-hidden="true" />
      <span>
        <b>First time playing?</b>
        <small>{note ?? 'A quick tour, then hints as you play.'}</small>
      </span>
    </label>
  );
}

/** The part of the screen a step is about, if it's there and visible. */
function find(at: string | undefined): DOMRect | null {
  if (!at) return null;
  for (const el of document.querySelectorAll(`.game-shell ${at}`)) {
    const box = el.getBoundingClientRect();
    if (box.width > 0 && box.height > 0) return box;
  }
  return null;
}

/** The tour: one step at a time, with the part it's about left clear. */
function Tour({
  name,
  goal,
  steps,
  onDone,
}: {
  name: string;
  goal?: string;
  steps: { text: string; at?: string }[];
  onDone: () => void;
}) {
  const all = goal ? [{ text: goal }, ...steps] : steps;
  const [i, setI] = useState(0);
  const [box, setBox] = useState<DOMRect | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const step = all[i]!;
  const last = i === all.length - 1;

  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
  }, []);
  useEffect(() => {
    const measure = () => setBox(find(step.at));
    // Screens settle after a deal, so it's measured again shortly after.
    const first = requestAnimationFrame(measure);
    const again = setTimeout(measure, 350);
    window.addEventListener('resize', measure);
    return () => {
      cancelAnimationFrame(first);
      clearTimeout(again);
      window.removeEventListener('resize', measure);
    };
  }, [step.at]);

  // The card goes wherever there's more room, above or below what it's about.
  const low = box ? box.top + box.height / 2 < window.innerHeight / 2 : true;
  const ring: CSSProperties | undefined = box
    ? { left: box.left - 4, top: box.top - 4, width: box.width + 8, height: box.height + 8 }
    : undefined;

  return (
    <dialog
      ref={dialog}
      className={`helper-tour${box ? ' has-ring' : ''}`}
      aria-label={`How to play ${name}`}
      onClose={onDone}
    >
      {ring && <span className="helper-tour__ring" style={ring} aria-hidden="true" />}
      <div className={`helper-tour__card${low ? '' : ' is-high'}`}>
        <p className="helper-tour__count">
          {name}, {i + 1} of {all.length}
        </p>
        <p className="helper-tour__text" aria-live="polite">
          {step.text}
        </p>
        <div className="helper-tour__go">
          {i > 0 ? (
            <button type="button" onClick={() => setI(i - 1)}>
              Back
            </button>
          ) : (
            <button type="button" onClick={onDone}>
              Skip
            </button>
          )}
          <button
            type="button"
            className="is-next"
            autoFocus
            onClick={() => (last ? onDone() : setI(i + 1))}
          >
            {last ? 'Play' : 'Next'}
          </button>
        </div>
      </div>
    </dialog>
  );
}

/**
 * The helper over a running game: the tour the first time, then one line about what this player
 * can do now. A real-time game waits for the tour to be asked for, since the clock is running.
 */
export function Helper({
  gameId,
  name,
  ui,
  view,
  tableView,
  me,
  waitingOn,
  nameOf,
}: {
  gameId: string;
  name: string;
  ui: GameUi;
  view: unknown;
  tableView: unknown;
  me: string;
  waitingOn: string[];
  nameOf: (id: string) => string;
}) {
  const { on, toured } = useHelper(gameId);
  const [again, setAgain] = useState(false);
  if (!on) return null;

  const live = Boolean(ui.livePollMs || ui.livePoll);
  const steps = ui.helper?.steps ?? ui.about.steps.map((text) => ({ text }));
  const touring = again || (!toured && !live);

  let line: string | null = null;
  try {
    line = ui.helper?.now?.(view, me, tableView) ?? null;
  } catch {
    // A hint is never worth breaking a game over.
  }
  line ??= waitingOn.includes(me)
    ? 'Your turn.'
    : waitingOn.length === 1
      ? `Waiting for ${nameOf(waitingOn[0]!)}.`
      : waitingOn.length > 1
        ? 'Waiting for the others.'
        : (ui.helper?.goal ?? 'Open the tour for how to play.');

  return (
    <>
      <div className="helper-line">
        <p role="status">{line}</p>
        <button type="button" onClick={() => setAgain(true)}>
          Tour
        </button>
        <button
          type="button"
          className="helper-line__off"
          aria-label="Turn the helper off"
          onClick={() => setHelper(gameId, { on: false })}
        >
          <Icon.close />
        </button>
      </div>
      {touring && (
        <Tour
          name={name}
          goal={ui.helper?.goal}
          steps={steps}
          onDone={() => {
            setAgain(false);
            setHelper(gameId, { toured: true });
          }}
        />
      )}
    </>
  );
}
