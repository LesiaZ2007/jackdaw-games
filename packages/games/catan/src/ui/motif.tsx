import type { Terrain } from '../types';

/** The engraved motif on a 20-unit tile of pattern, in the terrain's own ink. */
export function Motif({ t }: { t: Terrain }) {
  switch (t) {
    case 'forest':
      return (
        <>
          <g className="ctn-ink-fill">
            <path d="M5 2l3.6 7H6.6l3 5H.4l3-5H1.4z" />
            <path d="M15 11l3.2 6h-1.8l2.6 4H10l2.6-4h-1.8z" />
          </g>
          <path d="M5 2l1.6 3.2" className="ctn-hi" strokeWidth=".7" />
        </>
      );
    case 'pasture':
      return (
        <>
          <g className="ctn-ink-line" strokeWidth=".9" strokeLinecap="round">
            <path d="M2 8q1-3 2 0M3.2 8q.6-3.4 1.6-.4M12 17q1-3 2 0M13.2 17q.6-3.4 1.6-.4" />
          </g>
          <g className="ctn-sheep">
            <ellipse cx="14" cy="6" rx="2.3" ry="1.5" />
            <ellipse cx="4.5" cy="15.5" rx="2" ry="1.3" />
          </g>
          <g className="ctn-ink-fill">
            <circle cx="16.4" cy="5.6" r=".7" />
            <circle cx="6.6" cy="15.2" r=".6" />
          </g>
        </>
      );
    case 'fields':
      return (
        <g className="ctn-ink-line" strokeWidth=".9" strokeLinecap="round">
          <path d="M1 6l3-4M4 6l3-4M7 6l3-4M11 16l3-4M14 16l3-4M17 16l3-4" />
          <path d="M0 7h11M10 17h10" strokeWidth=".6" />
        </g>
      );
    case 'hills':
      return (
        <path
          className="ctn-ink-line"
          strokeWidth=".8"
          d="M0 4h20M0 10h20M0 16h20M5 4v6M15 4v6M10 10v6M0 10v6M20 10v6M5 16v4M15 16v4M10 0v4"
        />
      );
    case 'mountains':
      return (
        <>
          <path
            className="ctn-ink-line"
            strokeWidth="1"
            strokeLinejoin="round"
            d="M1 9l4-6 3 4 2-2 3 4M10 19l4-6 3 4 3-3"
          />
          <path d="M5 3l1.4 4" className="ctn-hi" strokeWidth=".8" />
        </>
      );
    case 'gold':
      return (
        <>
          <g className="ctn-ink-fill">
            <path d="M3 6l2.4-1.6 2.6 1 .4 2.2-2.6 1.2-2.6-.8z" />
            <path d="M12 15l2-1.4 2.4.8.2 2-2.2 1-2.4-.6z" />
            <path d="M14 4l1.2-.8 1.4.6.1 1.2-1.3.5-1.3-.4z" />
          </g>
          <path d="M3.6 5.6l1.6-1" className="ctn-hi" strokeWidth=".6" />
        </>
      );
    case 'sea':
      return null;
    case 'desert':
      return (
        <>
          <path
            className="ctn-ink-line"
            strokeWidth=".8"
            d="M0 8q5-4 10 0t10 0M-2 17q5-4 10 0t10 0"
          />
          <g className="ctn-ink-fill">
            <circle cx="4" cy="12" r=".5" />
            <circle cx="14" cy="3" r=".5" />
            <circle cx="16" cy="12" r=".4" />
          </g>
        </>
      );
  }
}
