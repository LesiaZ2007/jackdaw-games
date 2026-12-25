'use client';

import { useEffect, useLayoutEffect, useState } from 'react';
import { Icon, setSimpleView } from '@jackdaw/ui';
import { paceKeeper, setSimple, useSimple } from '@/lib/simple';
import '../helper.css';

/** The switch in the menu, for games that have a simplified view. */
export function SimpleSwitch() {
  const { on } = useSimple();
  return (
    <label className="helper-switch">
      <input
        type="checkbox"
        role="switch"
        checked={on}
        onChange={(e) => setSimple(e.target.checked)}
      />
      <span className="helper-switch__box" aria-hidden="true" />
      <span>
        <b>Simplified view</b>
        <small>Feeling slow? Fewer pictures, and nothing moves.</small>
      </span>
    </label>
  );
}

/**
 * Keeps the page in the view this device picked while a game that has a simplified one is on, and
 * offers it, once, to a device that is dropping frames.
 */
export function SimpleOffer() {
  const { on, offered } = useSimple();
  const [slow, setSlow] = useState(false);
  useLayoutEffect(() => setSimpleView(on), [on]);
  useLayoutEffect(() => () => setSimpleView(false), []);

  const watching = !offered && !slow;
  useEffect(() => {
    if (!watching) return;
    const pace = paceKeeper(performance.now());
    let id = requestAnimationFrame(function step(t) {
      if (pace.frame(t)) setSlow(true);
      else id = requestAnimationFrame(step);
    });
    const back = () => pace.rest(performance.now());
    document.addEventListener('visibilitychange', back);
    window.addEventListener('focus', back);
    return () => {
      cancelAnimationFrame(id);
      document.removeEventListener('visibilitychange', back);
      window.removeEventListener('focus', back);
    };
  }, [watching]);

  if (offered || !slow) return null;
  return (
    <div className="helper-line simple-offer" role="status">
      <p>Feeling slow?</p>
      <button type="button" onClick={() => setSimple(true)}>
        Switch to simplified view
      </button>
      <button
        type="button"
        className="helper-line__off"
        aria-label="Keep the full view"
        onClick={() => setSimple(false)}
      >
        <Icon.close />
      </button>
    </div>
  );
}
