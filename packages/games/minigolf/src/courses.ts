export const BALL_R = 14;
export const CUP_R = 24;
export const RAIL = 10;
export const PIPE_R = 36;
export const PLACES = ['Lawn', 'Pier', 'Snow'] as const;
export type Place = (typeof PLACES)[number];
export type Course = 'Mixed' | Place;
export interface Point {
  x: number;
  y: number;
}
export interface WallSeg {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  thick: number;
}
export interface Rect extends Point {
  w: number;
  h: number;
}
export interface Disc extends Point {
  r: number;
}
export interface Slope extends Rect {
  ax: number;
  ay: number;
  boost?: boolean;
}
export interface SlidingGate extends WallSeg {
  kind: 'slide';
  halfLen: number;
  axis: 'h' | 'v';
  periodTicks: number;
}
export interface PaddleWheel extends Point {
  kind: 'spin';
  arm: number;
  periodTicks: number;
  thick: number;
  reverse?: boolean;
  mill?: boolean;
}
export type Mover = SlidingGate | PaddleWheel;
export interface HoleDef {
  id: number;
  place: Place;
  name: string;
  par: 2 | 3 | 4 | 5;
  w: number;
  h: number;
  tee: Point;
  cup: Point;
  outline: Point[];
  island?: Point[];
  walls: WallSeg[];
  bumpers: Disc[];
  water: Rect[];
  waterCircles: Disc[];
  rough: Rect[];
  ice: Rect[];
  slopes: Slope[];
  movers: Mover[];
  scenery: Point[];
  bridge?: Rect;
  pipe?: { entry: Point; exit: Point };
  bowl?: number;
  terrace?: number;
}
const p = (x: number, y: number) => ({ x, y });
const box = (x: number, y: number, w: number, h: number) => ({ x, y, w, h });
const disc = (x: number, y: number, r = 38) => ({ x, y, r });
const rail = (x1: number, y1: number, x2: number, y2: number) => ({ x1, y1, x2, y2, thick: RAIL });
const slope = (area: Rect, ax: number, ay: number, boost = false) => ({ ...area, ax, ay, boost });
const gate = (x1: number, x2: number, y: number, periodTicks = 360): SlidingGate => ({
  ...rail(x1, y, x2, y),
  kind: 'slide',
  axis: 'h',
  halfLen: 56,
  periodTicks,
});
const spin = (x: number, y: number, arm: number, periodTicks = 480, mill = false): PaddleWheel => ({
  kind: 'spin',
  x,
  y,
  arm,
  periodTicks,
  thick: 12,
  mill,
});
const ring = (...points: [number, number][]) => points.map(([x, y]) => p(x, y));
export function perimeter(points: Point[]) {
  return points.map(({ x, y }, i) => {
    const q = points[(i + 1) % points.length]!;
    return rail(x, y, q.x, q.y);
  });
}
type Features = Partial<
  Pick<
    HoleDef,
    | 'island'
    | 'walls'
    | 'bumpers'
    | 'water'
    | 'waterCircles'
    | 'rough'
    | 'ice'
    | 'slopes'
    | 'movers'
    | 'bridge'
    | 'pipe'
    | 'bowl'
    | 'terrace'
  >
>;
function hole(
  id: number,
  name: string,
  par: HoleDef['par'],
  w: number,
  h: number,
  tee: Point,
  cup: Point,
  outline: Point[],
  scenery: Point[],
  features: Features,
): HoleDef {
  return {
    id,
    place: PLACES[Math.floor((id - 1) / 6)]!,
    name,
    par,
    w,
    h,
    tee,
    cup,
    outline,
    scenery,
    bumpers: [],
    water: [],
    waterCircles: [],
    rough: [],
    ice: [],
    slopes: [],
    movers: [],
    ...features,
    walls: [...perimeter(outline), ...perimeter(features.island ?? []), ...(features.walls ?? [])],
  };
}

// The same closed rings cut out the turf and carry the painted rails.
export const HOLES: readonly HoleDef[] = [
  hole(
    1,
    'Sweet Pea',
    2,
    600,
    960,
    p(300, 814),
    p(300, 164),
    ring(
      [180, 38],
      [420, 38],
      [538, 156],
      [538, 322],
      [448, 460],
      [448, 570],
      [548, 670],
      [548, 806],
      [444, 910],
      [156, 910],
      [52, 806],
      [52, 670],
      [152, 570],
      [152, 460],
      [62, 322],
      [62, 156],
    ),
    ring([79, 480], [519, 510], [64, 65], [530, 893]),
    {
      bumpers: [disc(197, 366), disc(403, 366)],
      rough: [box(88, 692, 112, 90), box(400, 692, 112, 90)],
    },
  ),
  hole(
    2,
    'Croquet',
    2,
    640,
    1040,
    p(186, 890),
    p(467, 166),
    ring(
      [308, 42],
      [502, 42],
      [600, 140],
      [600, 380],
      [336, 680],
      [336, 920],
      [260, 996],
      [110, 996],
      [40, 926],
      [40, 624],
      [258, 375],
      [258, 92],
    ),
    ring([123, 230], [175, 326], [475, 758], [548, 853]),
    {
      bumpers: [disc(382, 351, 45), disc(259, 624, 45)],
      rough: [box(472, 236, 107, 112), box(67, 705, 92, 140)],
    },
  ),
  hole(
    3,
    'High Tea',
    3,
    660,
    1080,
    p(174, 930),
    p(500, 184),
    ring(
      [148, 42],
      [524, 42],
      [614, 132],
      [614, 334],
      [524, 424],
      [326, 424],
      [326, 936],
      [234, 1028],
      [126, 1028],
      [40, 942],
      [40, 150],
    ),
    ring([482, 629], [552, 683], [429, 855], [545, 920]),
    {
      terrace: 448,
      slopes: [slope(box(40, 448, 286, 185), 0, 240)],
      bumpers: [disc(337, 245, 48)],
      rough: [box(54, 635, 104, 130)],
    },
  ),
  hole(
    4,
    'Rose Loop',
    3,
    710,
    1130,
    p(347, 976),
    p(368, 166),
    ring(
      [203, 42],
      [507, 42],
      [664, 199],
      [664, 926],
      [506, 1084],
      [204, 1084],
      [46, 926],
      [46, 199],
    ),
    ring([348, 490], [375, 615], [65, 78], [635, 1055]),
    {
      island: ring([353, 318], [455, 420], [455, 692], [353, 794], [253, 692], [253, 420]),
      rough: [box(55, 523, 189, 113)],
      bumpers: [disc(548, 685), disc(472, 336)],
    },
  ),
  hole(
    5,
    'Garden Gate',
    4,
    700,
    1210,
    p(492, 1040),
    p(193, 180),
    ring(
      [132, 44],
      [372, 44],
      [516, 188],
      [516, 418],
      [650, 552],
      [650, 1068],
      [555, 1163],
      [316, 1163],
      [170, 1017],
      [170, 789],
      [48, 667],
      [48, 128],
    ),
    ring([603, 316], [610, 212], [75, 882], [93, 1045]),
    {
      movers: [gate(210, 444, 579)],
      waterCircles: [disc(273, 834, 91), disc(409, 343, 83)],
      walls: [rail(48, 486, 178, 486), rail(523, 684, 650, 684)],
      rough: [box(491, 751, 142, 107)],
    },
  ),
  hole(
    6,
    'Windmill',
    4,
    740,
    1260,
    p(240, 1104),
    p(490, 161),
    ring(
      [339, 40],
      [568, 40],
      [691, 163],
      [691, 425],
      [587, 529],
      [587, 707],
      [693, 813],
      [693, 1085],
      [562, 1216],
      [175, 1216],
      [45, 1086],
      [45, 805],
      [155, 695],
      [155, 475],
      [286, 344],
      [286, 93],
    ),
    ring([114, 251], [180, 164], [662, 610], [73, 569]),
    {
      movers: [spin(369, 607, 140, 600, true)],
      slopes: [slope(box(461, 854, 127, 174), 0, -370, true)],
      water: [box(46, 839, 255, 116)],
      rough: [box(319, 218, 113, 118)],
      bumpers: [disc(536, 355, 46)],
    },
  ),
  hole(
    7,
    'Buoy Bay',
    2,
    620,
    1010,
    p(310, 870),
    p(310, 156),
    ring(
      [177, 42],
      [443, 42],
      [578, 177],
      [578, 418],
      [506, 490],
      [578, 562],
      [578, 790],
      [400, 968],
      [220, 968],
      [42, 790],
      [42, 562],
      [114, 490],
      [42, 418],
      [42, 177],
    ),
    ring([72, 84], [529, 912], [62, 879]),
    {
      bumpers: [disc(196, 392, 46), disc(418, 578, 46), disc(159, 698, 32)],
      waterCircles: [disc(465, 262, 79)],
    },
  ),
  hole(
    8,
    'Boardwalk',
    3,
    662,
    1100,
    p(216, 952),
    p(463, 158),
    ring(
      [195, 40],
      [522, 40],
      [618, 136],
      [618, 938],
      [502, 1054],
      [145, 1054],
      [42, 951],
      [42, 336],
      [195, 183],
    ),
    ring([98, 151], [63, 49], [600, 1024]),
    {
      water: [box(42, 459, 208, 198), box(412, 459, 206, 198)],
      bridge: box(250, 459, 162, 198),
      walls: [rail(250, 444, 250, 672), rail(412, 444, 412, 672)],
      bumpers: [disc(262, 304), disc(468, 808)],
    },
  ),
  hole(
    9,
    'Tide Pool',
    3,
    702,
    1110,
    p(511, 949),
    p(213, 176),
    ring(
      [154, 40],
      [405, 40],
      [654, 289],
      [654, 971],
      [560, 1065],
      [312, 1065],
      [47, 800],
      [47, 147],
    ),
    ring([604, 119], [92, 987], [164, 1022]),
    {
      waterCircles: [disc(349, 551, 188)],
      bumpers: [disc(154, 399), disc(510, 778)],
      bowl: 117,
    },
  ),
  hole(
    10,
    'Drainpipe',
    4,
    724,
    1180,
    p(541, 1023),
    p(182, 169),
    ring(
      [144, 42],
      [578, 42],
      [678, 142],
      [678, 365],
      [317, 365],
      [317, 538],
      [679, 538],
      [679, 1048],
      [592, 1135],
      [413, 1135],
      [46, 768],
      [46, 140],
    ),
    ring([491, 463], [150, 1009], [242, 1090]),
    {
      pipe: { entry: p(522, 684), exit: p(197, 333) },
      water: [box(306, 565, 108, 235)],
      bumpers: [disc(156, 614), disc(548, 237), disc(417, 872)],
    },
  ),
  hole(
    11,
    'Paddle Boat',
    4,
    732,
    1250,
    p(195, 1092),
    p(546, 166),
    ring(
      [329, 43],
      [586, 43],
      [689, 146],
      [689, 502],
      [495, 696],
      [495, 1036],
      [328, 1203],
      [144, 1203],
      [44, 1103],
      [44, 669],
      [251, 462],
      [251, 121],
    ),
    ring([131, 294], [104, 406], [626, 909], [610, 1042]),
    {
      movers: [spin(357, 628, 119, 360)],
      water: [box(251, 285, 168, 123), box(315, 838, 180, 137)],
      bumpers: [disc(561, 406), disc(179, 865)],
      slopes: [slope(box(232, 732, 96, 90), 210, -210)],
    },
  ),
  hole(
    12,
    'Breakwater',
    5,
    754,
    1310,
    p(520, 1141),
    p(207, 177),
    ring(
      [148, 41],
      [460, 41],
      [705, 286],
      [705, 855],
      [599, 961],
      [704, 1066],
      [704, 1174],
      [615, 1263],
      [320, 1263],
      [47, 990],
      [47, 620],
      [160, 507],
      [47, 394],
      [47, 142],
    ),
    ring([362, 640], [633, 117], [78, 1202], [139, 1149]),
    {
      island: ring([364, 422], [475, 533], [475, 744], [364, 855], [260, 751], [260, 526]),
      movers: [gate(173, 435, 330, 300), spin(573, 655, 54, 360)],
      bumpers: [disc(278, 986), disc(566, 900)],
      water: [box(47, 748, 138, 168)],
      slopes: [slope(box(98, 593, 118, 143), 0, -340, true)],
    },
  ),
  hole(
    13,
    'First Frost',
    2,
    610,
    1000,
    p(314, 854),
    p(277, 166),
    ring(
      [169, 44],
      [442, 44],
      [554, 156],
      [554, 312],
      [457, 409],
      [558, 739],
      [558, 858],
      [463, 953],
      [146, 953],
      [51, 858],
      [51, 739],
      [152, 409],
      [55, 312],
      [55, 158],
    ),
    ring([74, 503], [535, 503], [51, 72], [541, 940]),
    {
      ice: [box(164, 409, 280, 248)],
      bumpers: [disc(159, 286, 46), disc(431, 330), disc(165, 740)],
    },
  ),
  hole(
    14,
    'Half Pipe',
    3,
    664,
    1086,
    p(168, 934),
    p(482, 192),
    ring(
      [266, 42],
      [508, 42],
      [619, 153],
      [619, 520],
      [334, 805],
      [334, 958],
      [251, 1041],
      [133, 1041],
      [44, 952],
      [44, 547],
      [217, 374],
      [217, 91],
    ),
    ring([104, 245], [47, 146], [499, 815], [551, 935]),
    {
      bowl: 124,
      slopes: [slope(box(245, 417, 278, 164), 250, 0)],
      ice: [box(71, 611, 155, 182)],
      bumpers: [disc(324, 304, 49)],
    },
  ),
  hole(
    15,
    'Ski Lift',
    3,
    680,
    1160,
    p(430, 1009),
    p(242, 161),
    ring(
      [150, 41],
      [440, 41],
      [636, 237],
      [636, 896],
      [416, 1116],
      [269, 1116],
      [44, 891],
      [44, 147],
    ),
    ring([574, 94], [92, 1052], [614, 1072]),
    {
      terrace: 480,
      walls: [rail(341, 407, 341, 766)],
      slopes: [
        slope(box(86, 480, 213, 206), 0, -510, true),
        slope(box(382, 480, 212, 206), 0, 245),
      ],
      ice: [box(341, 251, 282, 124)],
      bumpers: [disc(220, 799, 47), disc(450, 852, 38)],
    },
  ),
  hole(
    16,
    'Slalom',
    4,
    718,
    1200,
    p(540, 1039),
    p(182, 152),
    ring(
      [148, 39],
      [330, 39],
      [435, 144],
      [435, 378],
      [673, 378],
      [673, 1055],
      [575, 1153],
      [395, 1153],
      [290, 1048],
      [290, 820],
      [44, 820],
      [44, 143],
    ),
    ring([562, 203], [628, 286], [173, 966], [100, 1069]),
    {
      ice: [box(44, 481, 334, 221), box(454, 675, 219, 186)],
      movers: [gate(207, 491, 427, 300)],
      bumpers: [disc(328, 290), disc(439, 752, 49), disc(221, 596, 38)],
    },
  ),
  hole(
    17,
    'Glacier',
    4,
    746,
    1260,
    p(192, 1090),
    p(554, 171),
    ring(
      [406, 44],
      [599, 44],
      [699, 144],
      [699, 595],
      [408, 886],
      [408, 1135],
      [326, 1217],
      [134, 1217],
      [45, 1128],
      [45, 628],
      [337, 336],
      [337, 113],
    ),
    ring([164, 295], [99, 164], [572, 977], [645, 1105]),
    {
      pipe: { entry: p(159, 734), exit: p(521, 364) },
      ice: [box(69, 843, 308, 150), box(366, 217, 132, 176)],
      movers: [spin(391, 596, 88, 400)],
      bumpers: [disc(252, 827), disc(587, 470, 48)],
    },
  ),
  hole(
    18,
    'Summit',
    5,
    760,
    1320,
    p(520, 1166),
    p(237, 179),
    ring(
      [164, 42],
      [498, 42],
      [712, 256],
      [712, 491],
      [585, 618],
      [712, 745],
      [712, 1158],
      [596, 1274],
      [265, 1274],
      [45, 1054],
      [45, 832],
      [169, 708],
      [45, 584],
      [45, 161],
    ),
    ring([612, 108], [114, 1224], [63, 705], [686, 616]),
    {
      bowl: 125,
      ice: [box(55, 398, 210, 186), box(434, 880, 256, 162)],
      movers: [gate(204, 498, 323, 300), spin(378, 674, 132, 480)],
      slopes: [
        slope(box(64, 882, 220, 164), 0, -460, true),
        slope(box(439, 398, 227, 145), 0, 245),
      ],
      bumpers: [disc(340, 879, 52), disc(347, 481, 43), disc(239, 1102)],
    },
  ),
];

export function courseIndices(count: number, course: Course = 'Mixed'): number[] {
  if (course !== 'Mixed')
    return Array.from({ length: count }, (_, i) => (6 * PLACES.indexOf(course) + i) % 18);
  // Visit all three places even on a short round.
  const mix: Record<number, number[]> = {
    3: [0, 7, 14],
    6: [0, 4, 7, 10, 14, 17],
    9: [0, 2, 5, 6, 8, 11, 12, 15, 17],
  };
  return mix[count] ?? HOLES.map((_, i) => i);
}

export function inside(hole: HoleDef, x: number, y: number) {
  let odd = false;
  for (const loop of [hole.outline, hole.island ?? []]) {
    for (let i = 0; i < loop.length; i++) {
      const a = loop[i]!,
        b = loop[(i + 1) % loop.length]!;
      if (a.y > y !== b.y > y && x < a.x + ((y - a.y) * (b.x - a.x)) / (b.y - a.y)) odd = !odd;
    }
  }
  return odd;
}
export const strokeLimit = (hole: HoleDef) => (hole.par === 5 ? 8 : 7);
