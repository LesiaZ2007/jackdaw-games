# Mini Golf

Simultaneous putting across nine Persian chahar-bagh garden carpets for one to eight players.

## Rules

- **Players & Options:** 1 to 8 players putting at the same time. Options choose 3, 6, or 9 holes in rising difficulty. Balls never collide; other players' balls glide faintly across the carpet.
- **Physics:** Deterministic fixed-step simulation (`120 Hz × 4` substeps) using integer-scaled micro-units (`1 u = 1000`). No `Math.random`, no `Date`. Both server and client run the exact same `simulatePutt` function.
- **Single action per putt:** `{ type: 'putt', hole, stroke, angle, power }` with bounded integers (`angle` in tenths of a degree `0..3599`, `power` in `1..100`). Stale or duplicate putts are refused. The client plays its local simulation immediately with zero wait.
- **Moving gate:** At most one carved sluice gate per hole. Its phase depends solely on the player's `stroke` number and simulation tick, never wall-clock time.
- **Hazards & Scoring:** Water channels and fountain pools add `+1` penalty stroke and return the ball to where it was putted from. Flower beds increase rolling friction. Sloped terraces add gentle directional acceleration. Max 7 strokes per hole. A hole ends when everyone finishes, or 60 seconds after the first person finishes while another person is still playing (bots never start the clock). Lowest total strokes wins.

## Art direction

Each hole borrows the four gardens and crossing paths of a 17th-century Persian chahar bagh carpet. The illustrations are original studies of knotted wool and plant dyes. Each has a separate night palette.

- **Field.** Mirrored cypresses, flowering almond branches, and birds leave a quiet lane through the center. A thin wash softens the sage or midnight indigo wool behind the ball and cup.
- **Border.** A palmette and rosette strip repeats with its reflection. Four mitered lengths frame the playable field.
- **Bed and tree.** The same carpet sampler supplies the madder tulip beds and two round motifs. The upper half of the tree sheet fills the cypress bumpers and the lower half fills the blossom bumpers.
- **Cover.** An original print-style close-up places a dimpled ball on the lip of the eight-pointed cup. Both sizes use the same unlettered crop.

The carpet and its SVG fallback rotate together for landscape play. Water, slopes, curbs, the gate, cup, ball, and aim line stay in the foreground at their course coordinates.

## Countdown

- Only a person finishing starts the hole's countdown. Bots mark their putts, so they never do.
- On a slow connection the ball rests where it landed until the server has the putt.
