/**
 * Nine distinct Persian chahar-bagh garden carpet holes, defined as pure data.
 * Canonical frame is 600×1000 (portrait phone native). Landscape laptops and TVs rotate
 * the SVG -90° so the tee sits on the left and the cup sits on the right.
 *
 * The outer patterned carpet border (thickness BORDER) acts as the enclosing wall.
 */

export const COURSE_W = 600;
export const COURSE_H = 1000;
export const BORDER = 52;
export const BALL_R = 14;
export const CUP_R = 24;

export const PLAY_MIN_X = BORDER;
export const PLAY_MAX_X = COURSE_W - BORDER;
export const PLAY_MIN_Y = BORDER;
export const PLAY_MAX_Y = COURSE_H - BORDER;

export interface Point {
  x: number;
  y: number;
}

/** A thick wall segment (rendered as a patterned walnut/stone garden curb). */
export interface WallSeg {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** Half-thickness of the curb wall. Defaults to 8. */
  thick?: number;
}

/** A circular obstacle (cypress tree trunk or fountain stone). */
export interface Bumper {
  x: number;
  y: number;
  r: number;
  kind: 'cypress' | 'blossom' | 'stone';
}

/** A rectangular water channel hazard. Ball entering water gets +1 and resets. */
export interface WaterRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A circular fountain water hazard. */
export interface WaterCircle {
  x: number;
  y: number;
  r: number;
}

/** A rectangular flower bed (high-friction rough). */
export interface RoughRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A sloped terrace adding acceleration (ax, ay in u/s²) inside the rectangle. */
export interface SlopeRect {
  x: number;
  y: number;
  w: number;
  h: number;
  ax: number;
  ay: number;
}

/** A gate sliding back and forth between (x1, y1) and (x2, y2), easing at each end. */
export interface SlidingGate {
  kind: 'slide';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** Half-length of the gate bar. */
  halfLen: number;
  /** Orientation of the gate bar itself (horizontal = along X, vertical = along Y). */
  axis: 'h' | 'v';
  /** Full cycle in simulation ticks (120 = 1s). Must divide CLOCK_TICKS. */
  periodTicks: number;
  /** Half-thickness of the bar. */
  thick: number;
}

/** A water-mill paddle turning about (x, y): two crossed bars. */
export interface PaddleWheel {
  kind: 'spin';
  x: number;
  y: number;
  /** Length of each arm from the hub. */
  arm: number;
  periodTicks: number;
  thick: number;
  reverse?: boolean;
}

/**
 * Something that never stops moving. Where it is depends only on the shared clock, so every
 * screen shows it in the same place and a putt meets it where the player saw it.
 */
export type Mover = SlidingGate | PaddleWheel;

/** Decorative fish swimming quietly inside water channels (purely visual). */
export interface FishMark {
  x: number;
  y: number;
  angle: number;
  scale?: number;
}

export interface HoleDef {
  id: number;
  name: string;
  par: 2 | 3 | 4;
  tee: Point;
  cup: Point;
  walls: WallSeg[];
  bumpers: Bumper[];
  water: WaterRect[];
  waterCircles: WaterCircle[];
  rough: RoughRect[];
  slopes: SlopeRect[];
  movers?: Mover[];
  /** Decorative elements placed in the border or non-playing margins. */
  ornaments?: Point[];
  fish?: FishMark[];
}

export const HOLES: readonly HoleDef[] = [
  /* 1. The Straight Walk (Par 2) — gentle opening carpet */
  {
    id: 1,
    name: 'Straight Walk',
    par: 2,
    tee: { x: 300, y: 865 },
    cup: { x: 300, y: 165 },
    walls: [
      // Gentle angled corner deflectors flanking the cup
      { x1: 52, y1: 160, x2: 155, y2: 52, thick: 10 },
      { x1: 548, y1: 160, x2: 445, y2: 52, thick: 10 },
    ],
    bumpers: [
      { x: 145, y: 490, r: 26, kind: 'cypress' },
      { x: 455, y: 490, r: 26, kind: 'cypress' },
    ],
    water: [],
    waterCircles: [],
    rough: [
      { x: 74, y: 615, w: 120, h: 120 },
      { x: 406, y: 615, w: 120, h: 120 },
    ],
    slopes: [],
    ornaments: [
      { x: 134, y: 675 },
      { x: 466, y: 675 },
    ],
  },

  /* 2. Twin Cypress (Par 2) — bank or thread the needle */
  {
    id: 2,
    name: 'Twin Cypress',
    par: 2,
    tee: { x: 300, y: 870 },
    cup: { x: 300, y: 155 },
    walls: [
      { x1: 52, y1: 500, x2: 170, y2: 390, thick: 9 },
      { x1: 548, y1: 500, x2: 430, y2: 390, thick: 9 },
      { x1: 52, y1: 145, x2: 145, y2: 52, thick: 10 },
      { x1: 548, y1: 145, x2: 455, y2: 52, thick: 10 },
    ],
    bumpers: [
      { x: 245, y: 555, r: 24, kind: 'cypress' },
      { x: 355, y: 315, r: 24, kind: 'blossom' },
    ],
    water: [],
    waterCircles: [],
    rough: [
      { x: 74, y: 195, w: 95, h: 135 },
      { x: 431, y: 565, w: 95, h: 140 },
    ],
    slopes: [],
  },

  /* 3. Canal Bridge (Par 3) — straight bridge across the water channel */
  {
    id: 3,
    name: 'Canal Bridge',
    par: 3,
    movers: [
      {
        kind: 'slide',
        x1: 245,
        y1: 345,
        x2: 355,
        y2: 345,
        halfLen: 38,
        axis: 'h',
        periodTicks: 300,
        thick: 9,
      },
    ],
    tee: { x: 195, y: 865 },
    cup: { x: 410, y: 165 },
    walls: [
      // Bridge side parapets guiding the crossing
      { x1: 230, y1: 420, x2: 230, y2: 590, thick: 9 },
      { x1: 370, y1: 420, x2: 370, y2: 590, thick: 9 },
      { x1: 548, y1: 170, x2: 440, y2: 52, thick: 10 },
    ],
    bumpers: [
      { x: 155, y: 230, r: 26, kind: 'blossom' },
      { x: 465, y: 740, r: 26, kind: 'cypress' },
    ],
    water: [
      { x: 52, y: 455, w: 170, h: 95 },
      { x: 378, y: 455, w: 170, h: 95 },
    ],
    waterCircles: [],
    rough: [{ x: 74, y: 585, w: 110, h: 100 }],
    slopes: [],
    fish: [
      { x: 120, y: 495, angle: 12 },
      { x: 465, y: 510, angle: 195 },
    ],
  },

  /* 4. Medallion Pool (Par 3) — central circular fountain */
  {
    id: 4,
    name: 'Medallion Pool',
    par: 3,
    tee: { x: 300, y: 875 },
    cup: { x: 300, y: 145 },
    walls: [
      { x1: 52, y1: 185, x2: 180, y2: 52, thick: 10 },
      { x1: 548, y1: 185, x2: 420, y2: 52, thick: 10 },
      { x1: 165, y1: 710, x2: 240, y2: 675, thick: 8 },
      { x1: 435, y1: 710, x2: 360, y2: 675, thick: 8 },
    ],
    bumpers: [
      { x: 170, y: 465, r: 23, kind: 'cypress' },
      { x: 430, y: 465, r: 23, kind: 'cypress' },
      { x: 300, y: 295, r: 22, kind: 'stone' },
    ],
    water: [],
    waterCircles: [{ x: 300, y: 490, r: 68 }],
    rough: [
      { x: 74, y: 265, w: 80, h: 115 },
      { x: 446, y: 265, w: 80, h: 115 },
    ],
    slopes: [],
    fish: [{ x: 278, y: 482, angle: 38, scale: 0.9 }],
  },

  /* 5. Terraced Slope (Par 3) — angled bank + woven slope */
  {
    id: 5,
    name: 'Terraced Slope',
    par: 3,
    movers: [{ kind: 'spin', x: 255, y: 470, arm: 54, periodTicks: 480, thick: 7 }],
    tee: { x: 155, y: 865 },
    cup: { x: 440, y: 175 },
    walls: [
      { x1: 52, y1: 600, x2: 280, y2: 600, thick: 9 },
      { x1: 548, y1: 360, x2: 330, y2: 360, thick: 9 },
      { x1: 52, y1: 170, x2: 185, y2: 52, thick: 10 },
      { x1: 548, y1: 170, x2: 430, y2: 52, thick: 10 },
    ],
    bumpers: [
      { x: 455, y: 695, r: 26, kind: 'blossom' },
      { x: 165, y: 245, r: 26, kind: 'cypress' },
    ],
    water: [{ x: 52, y: 390, w: 120, h: 150 }],
    waterCircles: [],
    rough: [{ x: 350, y: 405, w: 170, h: 100 }],
    slopes: [
      // Gentle terrace nudging toward the upper right
      { x: 215, y: 115, w: 290, h: 210, ax: 204, ay: -119 },
    ],
    fish: [{ x: 108, y: 465, angle: 82 }],
  },

  /* 6. Sluice Gate (Par 3) — first moving carved gate */
  {
    id: 6,
    name: 'Sluice Gate',
    par: 3,
    tee: { x: 300, y: 870 },
    cup: { x: 300, y: 155 },
    walls: [
      // Gate wing walls leaving a 220-unit arch in the middle
      { x1: 52, y1: 480, x2: 190, y2: 480, thick: 10 },
      { x1: 410, y1: 480, x2: 548, y2: 480, thick: 10 },
      { x1: 52, y1: 170, x2: 170, y2: 52, thick: 10 },
      { x1: 548, y1: 170, x2: 430, y2: 52, thick: 10 },
    ],
    bumpers: [
      { x: 160, y: 280, r: 24, kind: 'blossom' },
      { x: 440, y: 280, r: 24, kind: 'blossom' },
    ],
    water: [
      { x: 52, y: 610, w: 105, h: 130 },
      { x: 443, y: 610, w: 105, h: 130 },
    ],
    waterCircles: [],
    rough: [{ x: 225, y: 615, w: 150, h: 90 }],
    slopes: [],
    movers: [
      {
        kind: 'slide',
        x1: 225,
        y1: 480,
        x2: 375,
        y2: 480,
        halfLen: 46,
        axis: 'h',
        periodTicks: 240,
        thick: 10,
      },
    ],
    fish: [
      { x: 102, y: 675, angle: -85, scale: 0.85 },
      { x: 495, y: 660, angle: 95, scale: 0.85 },
    ],
  },

  /* 7. The Switchback (Par 4) — winding S-bend carpet */
  {
    id: 7,
    name: 'Switchback',
    par: 4,
    movers: [{ kind: 'spin', x: 455, y: 398, arm: 54, periodTicks: 480, thick: 7, reverse: true }],
    tee: { x: 145, y: 865 },
    cup: { x: 455, y: 155 },
    walls: [
      { x1: 260, y1: 948, x2: 260, y2: 670, thick: 10 },
      { x1: 52, y1: 480, x2: 365, y2: 480, thick: 10 },
      { x1: 310, y1: 285, x2: 548, y2: 285, thick: 10 },
      { x1: 52, y1: 150, x2: 155, y2: 52, thick: 10 },
      { x1: 548, y1: 135, x2: 465, y2: 52, thick: 10 },
    ],
    bumpers: [
      { x: 435, y: 605, r: 24, kind: 'cypress' },
      { x: 165, y: 315, r: 23, kind: 'stone' },
    ],
    water: [{ x: 380, y: 800, w: 168, h: 148 }],
    waterCircles: [],
    rough: [
      { x: 270, y: 310, w: 120, h: 90 },
      { x: 74, y: 520, w: 120, h: 95 },
    ],
    slopes: [{ x: 275, y: 500, w: 255, h: 175, ax: -136, ay: -187 }],
    fish: [{ x: 465, y: 868, angle: 165 }],
  },

  /* 8. Cross Channels (Par 4) — classic chahar bagh four-quarter garden */
  {
    id: 8,
    name: 'Cross Channels',
    par: 4,
    movers: [{ kind: 'spin', x: 212, y: 398, arm: 40, periodTicks: 360, thick: 7 }],
    tee: { x: 155, y: 860 },
    cup: { x: 445, y: 155 },
    walls: [
      { x1: 52, y1: 155, x2: 155, y2: 52, thick: 10 },
      { x1: 548, y1: 155, x2: 445, y2: 52, thick: 10 },
      // Small bridge curbing
      { x1: 238, y1: 680, x2: 238, y2: 790, thick: 7 },
      { x1: 362, y1: 210, x2: 362, y2: 320, thick: 7 },
    ],
    bumpers: [
      { x: 445, y: 740, r: 24, kind: 'blossom' },
      { x: 160, y: 265, r: 24, kind: 'cypress' },
    ],
    water: [
      // Vertical central canal split into upper and lower runs with bridges
      { x: 268, y: 52, w: 64, h: 155 },
      { x: 268, y: 318, w: 64, h: 350 },
      { x: 268, y: 790, w: 64, h: 158 },
      // Horizontal central canal split with central & side bridges
      { x: 52, y: 468, w: 120, h: 64 },
      { x: 428, y: 468, w: 120, h: 64 },
    ],
    waterCircles: [{ x: 300, y: 500, r: 44 }],
    rough: [
      { x: 74, y: 560, w: 110, h: 115 },
      { x: 416, y: 325, w: 110, h: 110 },
    ],
    slopes: [{ x: 345, y: 550, w: 185, h: 145, ax: 0, ay: -204 }],
    fish: [
      { x: 298, y: 385, angle: 90, scale: 0.8 },
      { x: 112, y: 500, angle: 0, scale: 0.8 },
      { x: 486, y: 500, angle: 180, scale: 0.8 },
    ],
  },

  /* 9. Grand Chahar Bagh (Par 4) — crown finale with canals, gate, and terrace */
  {
    id: 9,
    name: 'Grand Garden',
    par: 4,
    tee: { x: 300, y: 880 },
    cup: { x: 300, y: 135 },
    walls: [
      { x1: 52, y1: 685, x2: 195, y2: 685, thick: 9 },
      { x1: 405, y1: 685, x2: 548, y2: 685, thick: 9 },
      { x1: 52, y1: 355, x2: 185, y2: 355, thick: 10 },
      { x1: 415, y1: 355, x2: 548, y2: 355, thick: 10 },
      { x1: 52, y1: 165, x2: 180, y2: 52, thick: 10 },
      { x1: 548, y1: 165, x2: 420, y2: 52, thick: 10 },
    ],
    bumpers: [
      { x: 170, y: 520, r: 23, kind: 'cypress' },
      { x: 430, y: 520, r: 23, kind: 'cypress' },
      { x: 185, y: 215, r: 20, kind: 'blossom' },
      { x: 415, y: 215, r: 20, kind: 'blossom' },
    ],
    water: [
      { x: 52, y: 740, w: 120, h: 125 },
      { x: 428, y: 740, w: 120, h: 125 },
      { x: 52, y: 390, w: 80, h: 255 },
      { x: 468, y: 390, w: 80, h: 255 },
    ],
    waterCircles: [],
    rough: [
      { x: 220, y: 615, w: 160, h: 72 },
      { x: 74, y: 215, w: 72, h: 115 },
      { x: 454, y: 215, w: 72, h: 115 },
    ],
    slopes: [{ x: 200, y: 185, w: 200, h: 145, ax: 0, ay: -230 }],
    movers: [
      {
        kind: 'slide',
        x1: 220,
        y1: 355,
        x2: 380,
        y2: 355,
        halfLen: 44,
        axis: 'h',
        periodTicks: 240,
        thick: 10,
      },
      { kind: 'spin', x: 300, y: 520, arm: 58, periodTicks: 480, thick: 8 },
    ],
    fish: [
      { x: 108, y: 802, angle: -20, scale: 0.85 },
      { x: 492, y: 802, angle: 200, scale: 0.85 },
      { x: 92, y: 520, angle: 90, scale: 0.85 },
      { x: 508, y: 520, angle: -90, scale: 0.85 },
    ],
  },
];

/** Select hole indices (0-based) for a 3, 6, or 9 hole game. */
export function courseIndices(count: 3 | 6 | 9): number[] {
  if (count === 3) return [0, 3, 5]; // Straight, Medallion Pool, Sluice Gate
  if (count === 6) return [0, 2, 3, 5, 6, 8]; // Escalating mix ending on Grand Garden
  return [0, 1, 2, 3, 4, 5, 6, 7, 8];
}
