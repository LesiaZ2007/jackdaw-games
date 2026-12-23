# Mini Golf

Simultaneous putting across nine Persian chahar-bagh garden carpets for one to eight players.

## Rules

- **Players & Options:** 1 to 8 players putting at the same time. Options choose 3, 6, or 9 holes in rising difficulty. Balls never collide; other players' balls glide faintly across the carpet.
- **Physics:** Deterministic fixed-step simulation (`120 Hz × 4` substeps) using integer-scaled micro-units (`1 u = 1000`). No `Math.random`, no `Date`. Both server and client run the exact same `simulatePutt` function.
- **Single action per putt:** `{ type: 'putt', hole, stroke, angle, power }` with bounded integers (`angle` in tenths of a degree `0..3599`, `power` in `1..100`). Stale or duplicate putts are refused. The client plays its local simulation immediately with zero wait.
- **Moving gate:** At most one carved sluice gate per hole. Its phase depends solely on the player's `stroke` number and simulation tick, never wall-clock time.
- **Hazards & Scoring:** Water channels and fountain pools add `+1` penalty stroke and return the ball to where it was putted from. Flower beds increase rolling friction. Sloped terraces add gentle directional acceleration. Max 7 strokes per hole. A hole ends when everyone finishes, or 60 seconds after the first person finishes while another person is still playing (bots never start the clock). Lowest total strokes wins.

## Art direction

Each hole is a 17th-century Persian garden carpet seen from above: wide patterned border walls, woven sage/ivory field (deep indigo in dark mode), flower-bed roughs, rippling water channels with quiet carp silhouettes, scalloped cypress and blossom tree bumpers, directional slope chevrons, and an eight-pointed star medallion cup. Portrait phones show the hole upright; laptops and TVs rotate the same hole sideways (`-90°`).
