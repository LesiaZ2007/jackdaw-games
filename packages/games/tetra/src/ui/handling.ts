/** How the controls feel and whether the glass makes a sound, kept on this device. */
export interface Handling {
  slide: 'Calm' | 'Quick' | 'Instant';
  sound: boolean;
}

/** A held left or right waits `das` ms, then moves a column every `arr` ms (0: to the wall). */
export const SLIDES: Record<Handling['slide'], { das: number; arr: number }> = {
  Calm: { das: 190, arr: 50 },
  Quick: { das: 140, arr: 28 },
  Instant: { das: 105, arr: 0 },
};

const KEY = 'jackdaw:tetra:handling';

export function loadHandling(): Handling {
  try {
    const h = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Handling>;
    return { slide: h.slide && h.slide in SLIDES ? h.slide : 'Quick', sound: h.sound !== false };
  } catch {
    return { slide: 'Quick', sound: true };
  }
}

export function saveHandling(h: Handling) {
  try {
    localStorage.setItem(KEY, JSON.stringify(h));
  } catch {
    // Private windows may refuse; the choice just lasts for this visit.
  }
}
