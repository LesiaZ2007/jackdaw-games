# Mini Golf

Simultaneous putting across nine Persian chahar-bagh garden carpets for one to eight players.

## Rules

- **Players & Options:** 1 to 8 players putting at the same time. Options choose 3, 6, or 9 holes in rising difficulty. Balls never collide; other players' balls glide faintly across the carpet.
- **Physics:** Deterministic fixed-step simulation (`120 Hz × 4` substeps, positions in thousandths of a unit). No `Math.random`, no `Date`. Server and client run the same `simulatePutt`. A steady drag plus one that grows with speed lets the ball ease out. Slopes really roll it. The cup takes a slow ball anywhere and a firm one through the middle; faster ones bend or lip out, and one dying on the lip tips in. Glancing knocks lose a little speed.
- **Single action per putt:** `{ type: 'putt', hole, stroke, angle, power, tick }` with bounded integers (`angle` in tenths of a degree `0..3599`, `power` in `1..100`). Stale or duplicate putts are refused. The client plays its local simulation immediately with zero wait, in real time and between ticks.
- **Moving obstacles:** Sliding gates and water-mill paddles run all the time on one shared clock (server time, coming round every five minutes), so everyone sees them in the same place. `tick` is that clock when the ball was struck, so a putt meets each obstacle where the player saw it. They push the ball with their own speed.
- **The last putt** of a hole is shown to its end, drop and all, before the next hole opens. A TV runs 1.8 seconds behind, so other players' balls and the obstacles they hit line up.
- **Hazards & Scoring:** Water channels and fountain pools add `+1` penalty stroke and return the ball to where it was putted from. Flower beds increase rolling friction. Sloped terraces roll the ball downhill. Max 7 strokes per hole. A hole ends when everyone finishes, or 60 seconds after the first person finishes while another person is still playing (bots never start the clock). Lowest total strokes wins.

## Art direction

Each hole borrows the four gardens and crossing paths of a 17th-century Persian chahar bagh carpet. The illustrations are original studies of knotted wool and plant dyes. Each has a separate night palette.

- **Field.** Mirrored cypresses, flowering almond branches, and birds leave a quiet lane through the center. A thin wash softens the sage or midnight indigo wool behind the ball and cup.
- **Border.** A palmette and rosette strip repeats with its reflection. Four mitered lengths frame the playable field.
- **Bed and tree.** The same carpet sampler supplies the madder tulip beds and two round motifs. The upper half of the tree sheet fills the cypress bumpers and the lower half fills the blossom bumpers.
- **Cover.** An original print-style close-up places a dimpled ball on the lip of the eight-pointed cup. Both sizes use the same unlettered crop.

The carpet and its SVG fallback rotate together for landscape play. Water, slopes, curbs, the gate, cup, ball, and aim line stay in the foreground at their course coordinates.

- **Depth.** The course is seen from above and slightly in front. Curbs, gates, paddles, trees and the flag are stacked copies of their own outline, each a step higher (`ui/solids.tsx`), sorted back to front with the ball among them. Water and the cup lie below the carpet. The carpet itself is drawn once per hole.
- **Aiming.** Drag back anywhere and let go; sliding back to where you started calls it off. A short straight row of dots shows the direction and grows with the power. It never shows bounces or where the ball will stop.

## Countdown

- Only a person finishing starts the hole's countdown. Bots mark their putts, so they never do.
- On a slow connection the ball rests where it landed until the server has the putt.
