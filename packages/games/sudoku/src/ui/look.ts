/** Squares that weren't printed: filled in or still empty. */
export const countOpen = (squares: string): number => [...squares].filter((s) => s !== 'c').length;

/** The heavier rules around each box. */
export function edges(size: number, cell: number): string {
  const r = Math.floor(cell / size);
  const c = cell % size;
  const h = size === 6 ? 2 : 3;
  return `${r % h === 0 && r ? ' is-top' : ''}${c % 3 === 0 && c ? ' is-left' : ''}`;
}
