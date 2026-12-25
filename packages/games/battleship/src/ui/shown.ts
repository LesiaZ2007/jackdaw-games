import type { BoardView, Mark, Volley } from '../rules';

/**
 * The boards as they stood just after volley `seq`. A view arrives with its shots already marked,
 * and the sea shows each one only when its shell comes down, so the marks, the wrecks and the
 * fleet lists are wound back to the last shell that landed.
 */
export function rewind(
  boards: Record<string, BoardView>,
  log: readonly Volley[],
  seq: number,
): Record<string, BoardView> {
  const late = log.filter((v) => v.seq > seq).sort((a, b) => b.seq - a.seq);
  if (!late.length) return boards;
  const out = { ...boards };
  for (const volley of late) {
    const board = out[volley.at];
    if (!board) continue;
    const cells: Mark[] = [...board.cells];
    for (const wreck of volley.sunk) for (const cell of wreck.cells) cells[cell] = 'hit';
    for (const shot of volley.shots) cells[shot.cell] = 'blank';
    const risen = new Set(volley.sunk.map((w) => w.id));
    out[volley.at] = {
      ...board,
      cells,
      wrecks: board.wrecks.filter((w) => !risen.has(w.id)),
      afloat: board.afloat + risen.size,
    };
  }
  return out;
}
